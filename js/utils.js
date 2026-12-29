export const SENTENCE_MAX = 10000;
export const AUTHOR_MAX = 200;
export const DATE_LENGTH = 10;
export const IMAGE_HARD_MAX_BYTES = 512000;
export const IMAGE_TARGET_BYTES = 204800;
export const IMAGE_MAX_EDGE = 1600;
export const PAGE_SIZE = 20;
export const ALLOWED_IMAGE_TYPES = ["image/webp", "image/jpeg", "image/png"];

export function placeIdFromObjectId(objectId) {
  return String(objectId);
}

export function todayLocalDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isValidCalendarDate(value) {
  if (typeof value !== "string" || value.length !== DATE_LENGTH) {
    return false;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function trimPreserveInner(value) {
  if (value == null) {
    return "";
  }
  return String(value).replace(/^\s+|\s+$/g, "");
}

export function formatBytes(bytes) {
  if (bytes == null || Number.isNaN(bytes)) {
    return "";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KiB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function dataUrl(path) {
  return new URL(path, window.location.href).href;
}

export function timestampToIso(value) {
  if (!value) {
    return null;
  }
  if (typeof value === "string") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value.toDate === "function") {
    return value.toDate().toISOString();
  }
  if (typeof value.seconds === "number") {
    return new Date(value.seconds * 1000).toISOString();
  }
  return null;
}

export function compareDocuments(a, b) {
  if (a.date !== b.date) {
    return a.date < b.date ? 1 : -1;
  }
  const aCreated = timestampToIso(a.createdAt) || "";
  const bCreated = timestampToIso(b.createdAt) || "";
  if (aCreated !== bCreated) {
    return aCreated < bCreated ? 1 : -1;
  }
  return String(b.id).localeCompare(String(a.id));
}

export function validateDocumentInput(input) {
  const errors = [];
  const sentence = trimPreserveInner(input.sentence || "");
  const author = trimPreserveInner(input.author || "");
  const date = trimPreserveInner(input.date || "");
  const hasSentence = sentence.length > 0;
  const hasImage = Boolean(input.imageBlob) || Boolean(input.keepExistingImage);

  if (!hasSentence && !hasImage) {
    errors.push("Add a Miriwoong sentence, a photograph, or both.");
  }
  if (!author) {
    errors.push("Author is required.");
  }
  if (author.length > AUTHOR_MAX) {
    errors.push(`Author must be ${AUTHOR_MAX} characters or fewer.`);
  }
  if (sentence.length > SENTENCE_MAX) {
    errors.push(`Sentence must be ${SENTENCE_MAX} characters or fewer.`);
  }
  if (!isValidCalendarDate(date)) {
    errors.push("Date must be a valid calendar date.");
  }
  if (input.imageBlob) {
    if (!ALLOWED_IMAGE_TYPES.includes(input.imageMimeType)) {
      errors.push("The processed image must be WebP, JPEG or PNG.");
    }
    if (input.imageSize > IMAGE_HARD_MAX_BYTES) {
      errors.push("The processed image exceeds the 500 KiB limit.");
    }
    if (
      !input.imageWidth ||
      !input.imageHeight ||
      input.imageWidth > IMAGE_MAX_EDGE ||
      input.imageHeight > IMAGE_MAX_EDGE
    ) {
      errors.push("The processed image dimensions are invalid.");
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    values: {
      sentence: hasSentence ? sentence : null,
      author,
      date,
    },
  };
}

export function friendlyFirebaseError(error) {
  const code = error?.code || "";
  if (code === "permission-denied") {
    return "You do not have permission to change this content.";
  }
  if (code === "unavailable" || code === "network-request-failed") {
    return "The database could not be reached. Check the network connection and try again.";
  }
  if (code === "resource-exhausted") {
    return "The free daily database allowance has been reached. Try again after the quota resets.";
  }
  if (code === "unauthenticated") {
    return "Sign in is required for this action.";
  }
  return error?.message || "Something went wrong. Please try again.";
}
