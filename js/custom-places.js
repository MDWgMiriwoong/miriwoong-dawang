import { trimPreserveInner } from "./utils.js";
import { assertTags, normaliseTags } from "./place-tags.js";

export const CUSTOM_PLACE_NAME_MAX = 200;
export const CUSTOM_PLACE_EXTRA_MAX = 2000;
export const CUSTOM_PLACE_ENGLISH_MAX = 500;
export const CUSTOM_PLACE_ID_PATTERN = /^c[0-9a-f]{16}$/;

export function isCustomPlaceId(placeId) {
  return CUSTOM_PLACE_ID_PATTERN.test(String(placeId ?? ""));
}

export function createCustomPlaceId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return `c${[...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export function isCustomPlaceFeature(feature) {
  return Boolean(feature?.properties?.custom) || isCustomPlaceId(feature?.properties?.OBJECTID);
}

function parseCoordinate(value, label, min, max) {
  const number = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (!Number.isFinite(number)) {
    throw new Error(`${label} must be a number.`);
  }
  if (number < min || number > max) {
    throw new Error(`${label} must be between ${min} and ${max}.`);
  }
  return number;
}

export function assertCustomPlace(input) {
  const name = trimPreserveInner(input?.name || "");
  const englishName = trimPreserveInner(input?.englishName || "");
  const extraInfo = trimPreserveInner(input?.extraInfo || "");
  if (!name) {
    throw new Error("Enter the Miriwoong place name.");
  }
  if (name.length > CUSTOM_PLACE_NAME_MAX) {
    throw new Error(`The place name must be ${CUSTOM_PLACE_NAME_MAX} characters or fewer.`);
  }
  if (englishName.length > CUSTOM_PLACE_ENGLISH_MAX) {
    throw new Error(`The English name must be ${CUSTOM_PLACE_ENGLISH_MAX} characters or fewer.`);
  }
  if (extraInfo.length > CUSTOM_PLACE_EXTRA_MAX) {
    throw new Error(`Extra notes must be ${CUSTOM_PLACE_EXTRA_MAX} characters or fewer.`);
  }
  const lat = parseCoordinate(input?.lat, "Latitude", -90, 90);
  const lng = parseCoordinate(input?.lng, "Longitude", -180, 180);
  const tags = input?.tags == null ? [] : assertTags(input.tags);
  return { name, englishName, extraInfo, lat, lng, tags };
}

export function customPlaceFromRecord(placeId, data) {
  if (!isCustomPlaceId(placeId) || data?.custom !== true) {
    return null;
  }
  try {
    const values = assertCustomPlace({
      name: data.name,
      englishName: data.englishName,
      extraInfo: data.extraInfo,
      lat: data.lat,
      lng: data.lng,
      tags: Array.isArray(data.tags) ? normaliseTags(data.tags) : [],
    });
    return { placeId: String(placeId), ...values };
  } catch {
    return null;
  }
}

export function featureFromCustomPlace(place) {
  return {
    type: "Feature",
    id: place.placeId,
    geometry: {
      type: "Point",
      coordinates: [place.lng, place.lat],
    },
    properties: {
      OBJECTID: place.placeId,
      Name: place.name,
      EnglishName: place.englishName || null,
      ExtraInfo: place.extraInfo || null,
      custom: true,
    },
  };
}
