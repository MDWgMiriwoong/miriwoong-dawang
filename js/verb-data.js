export const GAME_VERBS = [
  { id: "be_stay", label: "BE/STAY", preposition: "at" },
  { id: "go_come", label: "GO/COME", preposition: "to" },
];

export const GAME_TENSES = [
  { id: "present", label: "Present" },
  { id: "past", label: "Past" },
  { id: "future", label: "Future" },
];

export const SHARED_VERBS_URL =
  "https://mdwgmiriwoong.github.io/miriwoong-dawang/data/verbs.json";

export function verbDatabaseUrl(baseUrl = import.meta.env?.BASE_URL || "./") {
  const prefix = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return `${prefix}data/verbs.json`;
}

export function verbDatabaseUrls(
  sharedUrl = SHARED_VERBS_URL,
  localUrl = verbDatabaseUrl(),
) {
  return [...new Set([sharedUrl, localUrl].filter(Boolean))];
}

export function validateVerbDatabase(data) {
  if (!data || typeof data !== "object") {
    throw new Error("The verb database is not a JSON object.");
  }
  if (!Array.isArray(data.forms)) {
    throw new Error("The verb database is missing forms.");
  }
  return data;
}

async function fetchVerbDatabase(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("The verb database could not be loaded. Keep verbs.json available from the Verb Builder.");
  }
  return validateVerbDatabase(await response.json());
}

export async function loadVerbDatabase(url) {
  if (url) {
    return fetchVerbDatabase(url);
  }
  const errors = [];
  for (const candidate of verbDatabaseUrls()) {
    try {
      return await fetchVerbDatabase(candidate);
    } catch (error) {
      errors.push(error);
    }
  }
  throw errors[0] || new Error("The verb database could not be loaded. Keep verbs.json available from the Verb Builder.");
}

export function englishLeadFromTranslation(value) {
  const english = String(value ?? "").trim();
  const slash = english.indexOf("/");
  return (slash === -1 ? english : english.slice(0, slash)).trim();
}

export function gameVerb(verbId = "be_stay") {
  return GAME_VERBS.find((verb) => verb.id === verbId) || GAME_VERBS[0];
}

export function verbAudioFile(record) {
  const file = String(record?.audio_file || "").trim();
  return file || "";
}

export function verbForms(database, verbId = "be_stay", tense = "present") {
  const forms = [];
  const seenSubjects = new Set();
  for (const record of database.forms || []) {
    if (
      record?.verb_id !== verbId ||
      record.tense !== tense ||
      record.form_type !== "free" ||
      record.object ||
      record.attestation_status !== "attested"
    ) {
      continue;
    }
    const subject = String(record.subject || "").trim();
    const form = String(record.miriwoong_form || "").trim();
    const englishLead = englishLeadFromTranslation(record.english_translation);
    if (!subject || !form || !englishLead || seenSubjects.has(subject)) {
      continue;
    }
    seenSubjects.add(subject);
    forms.push({
      subject,
      form,
      tense,
      verbId,
      englishLead,
      audioFile: verbAudioFile(record),
    });
  }
  return forms;
}

export function beStayForms(database, tense = "present") {
  return verbForms(database, "be_stay", tense);
}

export function beStayPresentForms(database) {
  return beStayForms(database, "present");
}
