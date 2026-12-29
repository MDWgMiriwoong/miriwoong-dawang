import { clipsForPlace } from "./place-audio.js";

export const PLACE_ROUND_SIZE = 10;
export const CHOICE_COUNT = 4;
export const MATCH_PAIRS = 5;
export const MATCH_MIN_PAIRS = 4;
export const MATCH_BOARDS = 3;

export const PLACE_GAMES = [
  {
    id: "sentence",
    label: "Make a sentence",
    hint: "Drag a place name and a verb together.",
  },
  {
    id: "match",
    label: "Match-up",
    hint: "Match each photograph to its place name.",
  },
  {
    id: "listen",
    label: "Listen and pick",
    hint: "Hear the place, then pick the name.",
  },
  {
    id: "photo",
    label: "Pick the name",
    hint: "Look at the photograph, then pick the place name.",
  },
  {
    id: "map",
    label: "Place the name",
    hint: "Drag the place name onto the right marker.",
  },
  {
    id: "direction",
    label: "Which direction?",
    hint: "Gama MAIN REFERENCE-banjelng?",
  },
  {
    id: "river",
    label: "Upstream or downstream?",
    hint: "Gama MAIN REFERENCE-banjelng? along the Ord River.",
  },
];

export function placeGame(gameId) {
  return PLACE_GAMES.find((game) => game.id === gameId) || PLACE_GAMES[0];
}

export function placesWithAudio(places, audioIndex) {
  return (places || []).filter((place) => clipsForPlace(audioIndex, place.placeId).length > 0);
}

function shuffle(items, rng) {
  const next = items.slice();
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function pickDistractors(pool, chosen, count, rng) {
  const blocked = new Set((Array.isArray(chosen) ? chosen : [chosen]).map((place) => place.placeId));
  return shuffle(
    pool.filter((place) => !blocked.has(place.placeId)),
    rng
  ).slice(0, count);
}

export function buildChoiceRound({
  places,
  size = PLACE_ROUND_SIZE,
  rng = Math.random,
  emptyMessage = "There are not enough places for this game.",
} = {}) {
  if (!places || places.length < CHOICE_COUNT) {
    throw new Error(emptyMessage);
  }

  const questions = [];
  const pool = shuffle(places, rng);
  for (let i = 0; i < size; i += 1) {
    const place = pool[i % pool.length];
    const choices = shuffle([place, ...pickDistractors(places, place, CHOICE_COUNT - 1, rng)], rng);
    questions.push({
      id: `${place.placeId}-${i}`,
      kind: "choice",
      placeId: place.placeId,
      placeName: place.placeName,
      englishName: place.englishName,
      choices: choices.map((item) => ({
        placeId: item.placeId,
        placeName: item.placeName,
      })),
    });
  }
  return questions;
}

export function matchPairCount(placeCount, requested = MATCH_PAIRS) {
  if (!placeCount || placeCount < MATCH_MIN_PAIRS) {
    return 0;
  }
  return Math.min(requested, placeCount, MATCH_PAIRS);
}

export function buildMatchRound({
  places,
  boards = MATCH_BOARDS,
  pairs = null,
  rng = Math.random,
  emptyMessage = "There are not enough places with pictures for match-up.",
} = {}) {
  const pairCount = pairs == null ? matchPairCount(places?.length || 0) : pairs;
  if (!places || pairCount < MATCH_MIN_PAIRS || places.length < pairCount) {
    throw new Error(emptyMessage);
  }

  const questions = [];
  for (let i = 0; i < boards; i += 1) {
    const picked = shuffle(places, rng).slice(0, pairCount);
    const photos = shuffle(picked, rng).map((place) => place.placeId);
    const names = shuffle(picked, rng).map((place) => place.placeId);
    questions.push({
      id: `match-${i}`,
      kind: "match",
      pairs: picked.map((place) => ({
        placeId: place.placeId,
        placeName: place.placeName,
        englishName: place.englishName,
      })),
      photos,
      names,
      cards: shuffle(
        [
          ...photos.map((placeId) => ({ kind: "photo", placeId })),
          ...names.map((placeId) => ({ kind: "name", placeId })),
        ],
        rng
      ),
    });
  }
  return questions;
}
