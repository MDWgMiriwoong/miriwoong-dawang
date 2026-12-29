import { DIRECTION_GLOSS, bearingDegrees, normaliseDirections } from "./language-directions.js";
import { boardPlacesForTarget, distanceKm } from "./map-game.js";

export const DIRECTION_ROUND_SIZE = 10;
export const DIRECTION_KEYS = ["north", "south", "east", "west"];
export const BANJELNG = "banjelng";
export const GAMA = "Gama";
export const MIN_PAIR_KM = 2;
export const DIAGONAL_MARGIN = 20;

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

function normalisedBearing(bearing) {
  return ((Number(bearing) % 360) + 360) % 360;
}

function angularDistance(a, b) {
  const delta = Math.abs(normalisedBearing(a) - normalisedBearing(b));
  return Math.min(delta, 360 - delta);
}

export function placeEndsWithNg(placeName) {
  return /ng$/i.test(String(placeName ?? "").trim());
}

export function banjelngForm(placeName) {
  const name = String(placeName ?? "").trim();
  const stem = placeEndsWithNg(name) ? `${name.slice(0, -2)}m` : name;
  return `${stem}-${BANJELNG}`;
}

export function cardinalFromBearing(bearing) {
  const value = normalisedBearing(bearing);
  if (value >= 315 || value < 45) {
    return "north";
  }
  if (value < 135) {
    return "east";
  }
  if (value < 225) {
    return "south";
  }
  return "west";
}

export function bearingIsClear(bearing, margin = DIAGONAL_MARGIN) {
  const value = normalisedBearing(bearing);
  return [45, 135, 225, 315].every((diagonal) => angularDistance(value, diagonal) >= margin);
}

export function directionWord(key, directions) {
  const words = normaliseDirections(directions);
  return words[key] || DIRECTION_GLOSS[key] || key;
}

export function directionPrompt(mainName, referenceName) {
  return `${GAMA} ${String(mainName ?? "").trim()} ${banjelngForm(referenceName)}?`;
}

export function directionSentence(mainName, word, referenceName) {
  return `${String(mainName ?? "").trim()} ${String(word ?? "").trim()} ${banjelngForm(referenceName)}`;
}

export function pairCardinal(main, reference, { minKm = MIN_PAIR_KM, margin = DIAGONAL_MARGIN } = {}) {
  if (!hasCoords(main) || !hasCoords(reference) || main.placeId === reference.placeId) {
    return null;
  }
  if (distanceKm(main, reference) < minKm) {
    return null;
  }
  const bearing = bearingDegrees([reference.lng, reference.lat], [main.lng, main.lat]);
  if (!bearingIsClear(bearing, margin)) {
    return null;
  }
  return cardinalFromBearing(bearing);
}

function usablePlaces(places) {
  return (places || []).filter((place) => place?.placeId && place?.placeName && hasCoords(place));
}

function validReferences(main, pool, options) {
  return pool
    .filter((place) => place.placeId !== main.placeId)
    .map((reference) => ({ reference, directionKey: pairCardinal(main, reference, options) }))
    .filter((item) => item.directionKey);
}

export function hasDirectionPairs(places, options) {
  const pool = usablePlaces(places);
  return pool.some((main) => validReferences(main, pool, options).length > 0);
}

function pickReference(candidates, rng, preferNg) {
  const ngCandidates = candidates.filter((item) => placeEndsWithNg(item.reference.placeName));
  const pool = preferNg && ngCandidates.length ? ngCandidates : candidates;
  return pool[Math.floor(rng() * pool.length)];
}

function boardForPair(main, reference, pool) {
  const nearby = boardPlacesForTarget(main, pool);
  if (nearby.some((place) => place.placeId === reference.placeId)) {
    return nearby;
  }
  return [...nearby, reference];
}

export function buildDirectionRound({
  places,
  directions,
  size = DIRECTION_ROUND_SIZE,
  rng = Math.random,
  emptyMessage = "There are not enough places with a clear north, south, east or west relationship.",
} = {}) {
  const pool = usablePlaces(places);
  if (pool.length < 2 || !hasDirectionPairs(pool)) {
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
      kind: "direction",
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
      board: boardForPair(main, reference, pool).map((place) => ({
        placeId: place.placeId,
        placeName: place.placeName,
        lat: place.lat,
        lng: place.lng,
      })),
      tiles: shuffle(
        DIRECTION_KEYS.map((key) => ({
          id: `direction-${key}`,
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
