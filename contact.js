// Formulaire de contact -> Webhook n8n.
// Champs envoyés (lus par le nœud "Preparer") :
// nom, email, organisation, prestation, langue (si cours de langue), message, date_souhaitee (AAAA-MM-JJ), heure_souhaitee (09:00 | 12:30 | 17:00 | 18:00)
const form = document.querySelector("#demande");
const button = document.querySelector("#envoyer");
const status = document.querySelector("#retour");
const note = document.querySelector("#workflow-note");
const message = document.querySelector("#message");
const counter = document.querySelector("#compteur");
const dateInput = document.querySelector("#date_souhaitee");
const hourInput = document.querySelector("#heure_souhaitee");
const service = document.querySelector("#prestation");
const languageField = document.querySelector("#champ-langue");
const language = document.querySelector("#langue");

// Le champ "Langue" n'apparaît que pour un cours de langue.
function updateLanguageField() {
  const needsLanguage = service.value === "Cours de langue";
  languageField.hidden = !needsLanguage;
  language.disabled = !needsLanguage;
  language.required = needsLanguage;
}
service.addEventListener("change", updateLanguageField);
updateLanguageField();

// Les liens des cartes "Prestations" pré-remplissent le formulaire.
for (const link of document.querySelectorAll("[data-service]")) {
  link.addEventListener("click", () => {
    service.value = link.dataset.service;
    updateLanguageField();
  });
}

function safeEndpoint(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch { /* configuration vide ou invalide */ }
  return null;
}
const endpoint = safeEndpoint(window.PORTFOLIO_CONTACT?.endpointUrl);

if (!endpoint) {
  note.textContent = "Mode aperçu : l’envoi sera actif après configuration";
  note.classList.add("off");
}

// Pas de créneau dans le passé : la date minimale est demain.
const tomorrow = new Date();
tomorrow.setDate(tomorrow.getDate() + 1);
dateInput.min = tomorrow.toLocaleDateString("en-CA"); // format AAAA-MM-JJ

message.addEventListener("input", () => {
  counter.textContent = message.value.length + " / 1499";
});

function setStatus(text, kind = "") {
  status.textContent = text;
  status.className = kind;
}

function validate(data) {
  const errors = [];
  for (const el of form.querySelectorAll("input, textarea, select")) el.removeAttribute("aria-invalid");
  const flag = (id, text) => { document.getElementById(id).setAttribute("aria-invalid", "true"); errors.push(text); };

  if (data.nom.length < 3) flag("nom", "indiquez votre nom complet");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) flag("email", "vérifiez votre adresse e-mail");
  if (!data.prestation) flag("prestation", "choisissez une prestation");
  if (data.prestation === "Cours de langue" && !data.langue) flag("langue", "choisissez la langue du cours");
  if (data.message.length < 11) flag("message", "votre message doit faire au moins 11 caractères");
  if (Boolean(data.date_souhaitee) !== Boolean(data.heure_souhaitee)) {
    flag(data.date_souhaitee ? "heure_souhaitee" : "date_souhaitee", "choisissez à la fois une date et une heure, ou aucune des deux");
  } else if (data.date_souhaitee && data.date_souhaitee < dateInput.min) {
    flag("date_souhaitee", "choisissez une date à partir de demain");
  }
  return errors;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const raw = Object.fromEntries(new FormData(form));
  const data = {
    nom: (raw.nom || "").trim(),
    email: (raw.email || "").trim().toLowerCase(),
    organisation: (raw.organisation || "").trim(),
    prestation: raw.prestation || "",
    langue: raw.langue || "",
    message: (raw.message || "").trim(),
    date_souhaitee: raw.date_souhaitee || "",
    heure_souhaitee: raw.heure_souhaitee || "",
  };

  const errors = validate(data);
  if (errors.length) {
    setStatus("Presque : " + errors.join(", ") + ".", "err");
    form.querySelector('[aria-invalid="true"]')?.focus();
    return;
  }
  if (!endpoint) {
    setStatus("Le formulaire est en mode aperçu : aucune demande n’a été envoyée.", "err");
    return;
  }

  button.disabled = true;
  button.textContent = "Envoi en cours…";
  setStatus("");

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(30000), // l'agent IA peut prendre quelques secondes
    });
    let body = {};
    try { body = await response.json(); } catch { /* réponse sans JSON */ }

    if (!response.ok || body.ok === false) {
      setStatus(body.message || "La demande n’a pas été acceptée. Vérifiez les champs puis réessayez.", "err");
      return;
    }
    form.reset();
    updateLanguageField();
    counter.textContent = "0 / 1499";
    const ref = body.reference ? " (référence " + body.reference + ")" : "";
    setStatus((body.message || "Merci, votre demande a bien été transmise.") + ref, "ok");
  } catch {
    setStatus("L’envoi n’a pas pu être confirmé. Votre message est toujours dans le formulaire, vous pouvez réessayer.", "err");
  } finally {
    button.disabled = false;
    button.textContent = "Envoyer ma demande";
  }
});
