export const ROUND_SIZE = 10;
export const PLACE_DISTRACTORS = 3;
export const VERB_DISTRACTORS = 2;

const UNSUITABLE_ENGLISH =
  /dream|spirit|women'?s business|ref map|\bDN\b|placed by|really belongs|community name|maphub/i;

export function normaliseSentence(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

export function acceptedSentences(placeName, verbForm) {
  const place = normaliseSentence(placeName);
  const verb = normaliseSentence(verbForm);
  return [`${place} ${verb}`, `${verb} ${place}`];
}

export function sentenceIsCorrect(answer, placeName, verbForm) {
  const given = normaliseSentence(answer).toLowerCase();
  return acceptedSentences(placeName, verbForm).some((item) => item.toLowerCase() === given);
}

export function englishPrompt(englishLead, englishPlace, preposition = "at") {
  return `${englishLead} ${preposition} ${englishPlace}`;
}

export function firstPlacePhoto(documents) {
  for (const document of documents || []) {
    if (document?.imageBlob) {
      return document.imageBlob;
    }
  }
  return null;
}

export function placesWithPhotos(places, photoPlaceIds) {
  const available = photoPlaceIds instanceof Set ? photoPlaceIds : new Set(photoPlaceIds || []);
  return (places || []).filter((place) => available.has(String(place.placeId)));
}

function uniqueForms(forms) {
  const seen = new Set();
  const unique = [];
  for (const form of forms || []) {
    if (!form?.form || seen.has(form.form)) {
      continue;
    }
    seen.add(form.form);
    unique.push(form);
  }
  return unique;
}

export function isUsableEnglishName(value) {
  const english = String(value ?? "").trim();
  if (english.length < 2 || english.length > 42) {
    return false;
  }
  if (UNSUITABLE_ENGLISH.test(english)) {
    return false;
  }
  if (/[.;:]/.test(english)) {
    return false;
  }
  return true;
}

export function gamePlacesFromFeatures(features, englishNameFor, tagsFor) {
  const places = [];
  const nameCounts = new Map();
  const englishCounts = new Map();

  for (const feature of features || []) {
    const placeName = String(feature?.properties?.Name || "").trim();
    const englishName = String(
      englishNameFor ? englishNameFor(feature) : feature?.properties?.EnglishName || ""
    ).trim();
    if (!placeName || !isUsableEnglishName(englishName)) {
      continue;
    }
    nameCounts.set(placeName.toLowerCase(), (nameCounts.get(placeName.toLowerCase()) || 0) + 1);
    englishCounts.set(englishName.toLowerCase(), (englishCounts.get(englishName.toLowerCase()) || 0) + 1);
    places.push({
      placeId: String(feature.properties.OBJECTID),
      placeName,
      englishName,
      tags: tagsFor ? tagsFor(feature) : [],
    });
  }

  return places.filter(
    (place) =>
      nameCounts.get(place.placeName.toLowerCase()) === 1 &&
      englishCounts.get(place.englishName.toLowerCase()) === 1
  );
}

function shuffle(items, rng) {
  const next = items.slice();
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function pickDistractors(pool, chosen, count, rng, keyFn) {
  const blocked = new Set(chosen.map(keyFn));
  return shuffle(
    pool.filter((item) => !blocked.has(keyFn(item))),
    rng
  ).slice(0, count);
}

export function buildBeStayRound({
  places,
  forms,
  size = ROUND_SIZE,
  rng = Math.random,
  preposition = "at",
  emptyPlacesMessage = "There are no places with the selected options and a clear English name.",
} = {}) {
  if (!places?.length) {
    throw new Error(emptyPlacesMessage);
  }
  if (!forms?.length) {
    throw new Error("The verb database has no attested forms for this verb and tense.");
  }

  const questions = [];
  const placePool = shuffle(places, rng);
  const formPool = shuffle(forms, rng);
  const tileForms = uniqueForms(forms);

  for (let i = 0; i < size; i += 1) {
    const place = placePool[i % placePool.length];
    const form = formPool[i % formPool.length];
    questions.push(makeQuestion(place, form, places, tileForms, rng, i, preposition));
  }

  return questions;
}

function makeQuestion(place, chosenForm, places, forms, rng, index, preposition) {
  const placeDistractors = pickDistractors(
    places,
    [place],
    PLACE_DISTRACTORS,
    rng,
    (item) => item.placeId
  );
  const verbDistractors = pickDistractors(
    forms,
    [chosenForm],
    VERB_DISTRACTORS,
    rng,
    (item) => item.form
  );

  const tiles = shuffle(
    [
      { id: `place-${place.placeId}`, kind: "place", text: place.placeName, placeId: place.placeId },
      {
        id: `verb-${chosenForm.form}`,
        kind: "verb",
        text: chosenForm.form,
        audioFile: chosenForm.audioFile || "",
      },
      ...placeDistractors.map((item) => ({
        id: `place-${item.placeId}`,
        kind: "place",
        text: item.placeName,
        placeId: item.placeId,
      })),
      ...verbDistractors.map((item) => ({
        id: `verb-${item.form}`,
        kind: "verb",
        text: item.form,
        audioFile: item.audioFile || "",
      })),
    ],
    rng
  );

  return {
    id: `${place.placeId}-${chosenForm.subject}-${index}`,
    placeId: place.placeId,
    placeName: place.placeName,
    englishName: place.englishName,
    subject: chosenForm.subject,
    verbForm: chosenForm.form,
    prompt: englishPrompt(chosenForm.englishLead, place.englishName, preposition),
    accepted: acceptedSentences(place.placeName, chosenForm.form),
    tiles,
  };
}
