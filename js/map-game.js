export const MAP_ROUND_SIZE = 10;
export const MAP_MIN_PLACES = 8;
export const MAP_VISIBLE_NAMES = 4;

export function distanceKm(a, b) {
  const lat1 = Number(a?.lat);
  const lng1 = Number(a?.lng);
  const lat2 = Number(b?.lat);
  const lng2 = Number(b?.lng);
  if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) {
    return Infinity;
  }
  const toRad = (value) => (value * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sinLng * sinLng;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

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

export function mapGamePlacesFromFeatures(features, tagsFor) {
  const places = [];
  const nameCounts = new Map();

  for (const feature of features || []) {
    const placeName = String(feature?.properties?.Name || "").trim();
    const coords = feature?.geometry?.coordinates;
    const lng = Number(coords?.[0]);
    const lat = Number(coords?.[1]);
    if (!placeName || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      continue;
    }
    nameCounts.set(placeName.toLowerCase(), (nameCounts.get(placeName.toLowerCase()) || 0) + 1);
    places.push({
      placeId: String(feature.properties.OBJECTID),
      placeName,
      englishName: String(feature?.properties?.EnglishName || "").trim(),
      tags: tagsFor ? tagsFor(feature) : [],
      lat,
      lng,
    });
  }

  return places.filter((place) => nameCounts.get(place.placeName.toLowerCase()) === 1);
}

export function boardPlacesForTarget(target, pool, minPlaces = MAP_MIN_PLACES) {
  const places = (pool || []).filter(hasCoords);
  if (!target || !hasCoords(target) || !places.length) {
    return [];
  }
  if (places.length <= minPlaces) {
    return places.slice();
  }

  const others = places
    .filter((place) => place.placeId !== target.placeId)
    .map((place) => ({ place, distance: distanceKm(target, place) }))
    .sort((a, b) => a.distance - b.distance);
  const neededOthers = Math.max(0, minPlaces - 1);
  if (others.length < neededOthers) {
    return places.slice();
  }

  const radius = others[neededOthers - 1].distance;
  return [
    target,
    ...others.filter((item) => item.distance <= radius + 1e-9).map((item) => item.place),
  ];
}

export function pickLandmarkIds(boardPlaces, targetId, count = MAP_VISIBLE_NAMES, rng = Math.random) {
  const candidates = (boardPlaces || []).filter((place) => place.placeId !== targetId);
  const visibleCount = Math.min(count, Math.max(0, candidates.length));
  if (visibleCount <= 0) {
    return [];
  }
  if (candidates.length <= visibleCount) {
    return candidates.map((place) => place.placeId);
  }

  const shuffled = shuffle(candidates, rng);
  const picked = [shuffled[0]];
  const remaining = shuffled.slice(1);
  while (picked.length < visibleCount && remaining.length) {
    let bestIndex = 0;
    let bestScore = -1;
    for (let i = 0; i < remaining.length; i += 1) {
      const score = Math.min(...picked.map((place) => distanceKm(remaining[i], place)));
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    picked.push(remaining.splice(bestIndex, 1)[0]);
  }
  return picked.map((place) => place.placeId);
}

export function buildMapRound({
  places,
  size = MAP_ROUND_SIZE,
  minPlaces = MAP_MIN_PLACES,
  visibleNames = MAP_VISIBLE_NAMES,
  rng = Math.random,
  emptyMessage = "There are not enough places for this game.",
} = {}) {
  const pool = (places || []).filter((place) => place?.placeId && place?.placeName && hasCoords(place));
  if (pool.length < 2) {
    throw new Error(emptyMessage);
  }

  const questions = [];
  const targets = shuffle(pool, rng);
  for (let i = 0; i < size; i += 1) {
    const target = targets[i % targets.length];
    const board = boardPlacesForTarget(target, pool, minPlaces);
    questions.push({
      id: `${target.placeId}-${i}`,
      kind: "map",
      placeId: target.placeId,
      placeName: target.placeName,
      englishName: target.englishName || "",
      board: board.map((place) => ({
        placeId: place.placeId,
        placeName: place.placeName,
        lat: place.lat,
        lng: place.lng,
      })),
      visibleIds: pickLandmarkIds(board, target.placeId, visibleNames, rng),
    });
  }
  return questions;
}
