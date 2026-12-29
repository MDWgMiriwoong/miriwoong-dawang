export const TAG_MAX_LENGTH = 40;
export const TAGS_PER_PLACE_MAX = 8;
export const SUGGESTED_TAGS = ["community", "station", "gilijing", "jiyilng"];

const TAG_PATTERN = /^[a-z0-9]+(?:[ -][a-z0-9]+)*$/;

export function normaliseTag(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function isValidTag(value) {
  const tag = normaliseTag(value);
  return tag.length > 0 && tag.length <= TAG_MAX_LENGTH && TAG_PATTERN.test(tag);
}

export function normaliseTags(values) {
  const tags = [];
  const seen = new Set();
  for (const value of Array.isArray(values) ? values : []) {
    const tag = normaliseTag(value);
    if (!isValidTag(tag) || seen.has(tag)) {
      continue;
    }
    seen.add(tag);
    tags.push(tag);
    if (tags.length >= TAGS_PER_PLACE_MAX) {
      break;
    }
  }
  return tags;
}

export function assertTags(values) {
  if (!Array.isArray(values)) {
    throw new Error("Tags must be a list.");
  }
  if (values.length > TAGS_PER_PLACE_MAX) {
    throw new Error(`A place can have at most ${TAGS_PER_PLACE_MAX} tags.`);
  }
  const tags = [];
  const seen = new Set();
  for (const value of values) {
    const tag = normaliseTag(value);
    if (!tag) {
      continue;
    }
    if (!isValidTag(tag)) {
      throw new Error(
        "Tags can use letters, numbers, spaces and hyphens, and must be 40 characters or fewer."
      );
    }
    if (seen.has(tag)) {
      continue;
    }
    seen.add(tag);
    tags.push(tag);
  }
  return tags;
}

export function tagsForPlace(placeId, tagsByPlace) {
  return tagsByPlace?.get(String(placeId)) || [];
}

export function placeMatchesSelectedTags(placeTags, selectedTags) {
  if (!selectedTags?.length) {
    return true;
  }
  const available = new Set(placeTags || []);
  return selectedTags.some((tag) => available.has(tag));
}

export function collectUsedTags(tagsByPlace) {
  const used = new Set();
  for (const tags of tagsByPlace?.values() || []) {
    for (const tag of tags) {
      used.add(tag);
    }
  }
  return [...used].sort((a, b) => a.localeCompare(b));
}
