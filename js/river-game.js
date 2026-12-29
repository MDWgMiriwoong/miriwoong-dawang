import {
  banjelngForm,
  directionPrompt,
  directionSentence,
  directionWord,
  placeEndsWithNg,
} from "./direction-game.js";
import { distanceKm } from "./map-game.js";
import {
  MIN_ALONG_RIVER_KM,
  RIVER_PLACE_SPACING_KM,
  RIVER_RADIUS_KM,
  buildOrdRiverPath,
  riverPlaces,
  spacedRiverPlaces,
} from "./ord-river.js";

export const RIVER_ROUND_SIZE = 10;
export const RIVER_KEYS = ["upstream", "downstream"];

function shuffle(items, rng) {
  const next = items.slice();
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function hasCoords(place) {
  return Number.isFinite(Number(place?.lat)) && Number.isFinite(Number(place?.lng));
}

export function pairRiverDirection(
  main,
  reference,
  { minKm = RIVER_PLACE_SPACING_KM, minAlongKm = MIN_ALONG_RIVER_KM } = {}
) {
  if (!hasCoords(main) || !hasCoords(reference) || main.placeId === reference.placeId) {
    return null;
  }
  if (!Number.isFinite(main.alongKm) || !Number.isFinite(reference.alongKm)) {
    return null;
  }
  if (distanceKm(main, reference) < minKm) {
    return null;
  }
  if (Math.abs(main.alongKm - reference.alongKm) < minAlongKm) {
    return null;
  }
  return main.alongKm < reference.alongKm ? "downstream" : "upstream";
}

export function prepareRiverPlaces(
  places,
  rivers,
  { radiusKm = RIVER_RADIUS_KM, minKm = RIVER_PLACE_SPACING_KM } = {}
) {
  const path = buildOrdRiverPath(rivers);
  if (!path) {
    return { path: null, places: [] };
  }
  return {
    path,
    places: spacedRiverPlaces(riverPlaces(places, path, { radiusKm }), { minKm }),
  };
}

function usablePlaces(places) {
  return (places || []).filter(
    (place) => place?.placeId && place?.placeName && hasCoords(place) && Number.isFinite(place.alongKm)
  );
}

function validReferences(main, pool, options) {
  return pool
    .filter((place) => place.placeId !== main.placeId)
    .map((reference) => ({ reference, directionKey: pairRiverDirection(main, reference, options) }))
    .filter((item) => item.directionKey);
}

export function hasRiverPairs(places, rivers, options) {
  const pool = usablePlaces(prepareRiverPlaces(places, rivers, options).places);
  return pool.some((main) => validReferences(main, pool, options).length > 0);
}

function pickReference(candidates, rng, preferNg) {
  const ngCandidates = candidates.filter((item) => placeEndsWithNg(item.reference.placeName));
  const pool = preferNg && ngCandidates.length ? ngCandidates : candidates;
  return pool[Math.floor(rng() * pool.length)];
}

export function buildRiverRound({
  places,
  rivers,
  directions,
  size = RIVER_ROUND_SIZE,
  rng = Math.random,
  emptyMessage = "There are not enough Ord River places at least 5 km apart.",
} = {}) {
  const prepared = prepareRiverPlaces(places, rivers);
  const pool = usablePlaces(prepared.places);
  if (pool.length < 2 || !pool.some((main) => validReferences(main, pool).length > 0)) {
    throw new Error(emptyMessage);
  }

  const questions = [];
  const mains = shuffle(pool, rng);
  const usedPairs = new Set();

  for (let i = 0; i < size; i += 1) {
    let chosen = null;
    for (let attempt = 0; attempt < mains.length; attempt += 1) {
      const main = mains[(i + attempt) % mains.length];
      const candidates = validReferences(main, pool).filter(
        (item) => !usedPairs.has(`${main.placeId}:${item.reference.placeId}`)
      );
      if (!candidates.length) {
        continue;
      }
      const preferNg = i % 3 === 2;
      chosen = { main, ...pickReference(candidates, rng, preferNg) };
      break;
    }
    if (!chosen) {
      const main = mains[i % mains.length];
      const candidates = validReferences(main, pool);
      if (!candidates.length) {
        throw new Error(emptyMessage);
      }
      chosen = { main, ...pickReference(candidates, rng, false) };
    }

    const { main, reference, directionKey } = chosen;
    usedPairs.add(`${main.placeId}:${reference.placeId}`);
    const word = directionWord(directionKey, directions);
    const sentence = directionSentence(main.placeName, word, reference.placeName);
    questions.push({
      id: `${main.placeId}-${reference.placeId}-${i}`,
      kind: "river",
      placeId: main.placeId,
      placeName: main.placeName,
      englishName: main.englishName || "",
      main: {
        placeId: main.placeId,
        placeName: main.placeName,
        lat: main.lat,
        lng: main.lng,
      },
      reference: {
        placeId: reference.placeId,
        placeName: reference.placeName,
        lat: reference.lat,
        lng: reference.lng,
      },
      directionKey,
      directionWord: word,
      referenceForm: banjelngForm(reference.placeName),
      assimilated: placeEndsWithNg(reference.placeName),
      prompt: directionPrompt(main.placeName, reference.placeName),
      sentence,
      accepted: [sentence],
      board: pool.map((place) => ({
        placeId: place.placeId,
        placeName: place.placeName,
        lat: place.lat,
        lng: place.lng,
      })),
      tiles: shuffle(
        RIVER_KEYS.map((key) => ({
          id: `river-${key}`,
          kind: "direction",
          directionKey: key,
          text: directionWord(key, directions),
        })),
        rng
      ),
    });
  }

  return questions;
}
