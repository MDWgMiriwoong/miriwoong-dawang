import {
  MAP_MIN_PLACES,
  MAP_VISIBLE_NAMES,
  boardPlacesForTarget,
  buildMapRound,
  mapGamePlacesFromFeatures,
  pickLandmarkIds,
} from "../js/map-game.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function place(id, name, lat, lng, tags = []) {
  return { placeId: String(id), placeName: name, lat, lng, tags };
}

const cluster = [
  place(1, "Mirima", -15.77, 128.74),
  place(2, "Barndaba", -15.72, 128.65),
  place(3, "Darram", -15.80, 128.70),
  place(4, "Galjiba", -15.75, 128.78),
  place(5, "Jankerrm", -15.79, 128.76),
  place(6, "Goolgagoolganing", -15.74, 128.71),
  place(7, "Thegoowiyeng", -15.76, 128.73),
  place(8, "Ribinyeng", -15.78, 128.72),
  place(9, "Dawoon", -15.73, 128.77),
];
const isolated = place(10, "Rawooliliny", -16.90, 129.80);
const pool = [...cluster, isolated];

const nearby = boardPlacesForTarget(cluster[0], pool, MAP_MIN_PLACES);
assert(nearby.length >= MAP_MIN_PLACES, "A clustered target should keep at least eight places.");
assert(
  nearby.every((item) => item.placeId !== isolated.placeId),
  "A tight cluster should not need the isolated place."
);
assert(
  nearby.some((item) => item.placeId === cluster[0].placeId),
  "The board should include the target place."
);

const wide = boardPlacesForTarget(isolated, pool, MAP_MIN_PLACES);
assert(wide.length >= MAP_MIN_PLACES, "An isolated target should widen until eight places are in view.");
assert(
  wide.some((item) => item.placeId === isolated.placeId),
  "The isolated board should still include the target."
);

const smallPool = cluster.slice(0, 3);
assert(
  boardPlacesForTarget(smallPool[0], smallPool, MAP_MIN_PLACES).length === 3,
  "A pool smaller than eight should use every available place."
);

const landmarks = pickLandmarkIds(nearby, cluster[0].placeId, MAP_VISIBLE_NAMES, () => 0.2);
assert(landmarks.length === MAP_VISIBLE_NAMES, "A full board should show four landmark names.");
assert(!landmarks.includes(cluster[0].placeId), "The target name should stay hidden.");
assert(new Set(landmarks).size === landmarks.length, "Landmark names should stay unique.");

const round = buildMapRound({ places: pool, size: 6, rng: () => 0.3 });
assert(round.length === 6, "A map round should contain the requested number of questions.");
assert(
  round.every((question) => question.board.length >= MAP_MIN_PLACES),
  "Each question should zoom to at least eight places when that many exist."
);
assert(
  round.every((question) => question.visibleIds.length === MAP_VISIBLE_NAMES),
  "Each full board should show four landmark names."
);
assert(
  round.every((question) => !question.visibleIds.includes(question.placeId)),
  "The target name should stay off the map."
);
assert(
  round.every((question) => question.board.some((item) => item.placeId === question.placeId)),
  "Each board should include its target marker."
);

const features = [
  {
    properties: { OBJECTID: 12, Name: "Dengawiyem", EnglishName: "One" },
    geometry: { coordinates: [128.7, -15.7] },
  },
  {
    properties: { OBJECTID: 13, Name: "Dengawiyem", EnglishName: "Two" },
    geometry: { coordinates: [128.8, -15.8] },
  },
  {
    properties: { OBJECTID: 46, Name: "Mirima", EnglishName: "Mirima" },
    geometry: { coordinates: [128.74, -15.77] },
  },
  {
    properties: { OBJECTID: 2, Name: "Barndaba", EnglishName: "" },
    geometry: { coordinates: [128.65, -15.72] },
  },
];
const unique = mapGamePlacesFromFeatures(features, () => ["community"]);
assert(unique.length === 2, "Map games should skip duplicate place names.");
assert(
  unique.every((item) => item.placeName !== "Dengawiyem"),
  "Shared names should stay out of the map game pool."
);
assert(
  unique.some((item) => item.placeName === "Barndaba" && item.tags[0] === "community"),
  "Map games should keep unique names even when the English name is blank."
);

let tooFew = false;
try {
  buildMapRound({ places: [cluster[0]] });
} catch (error) {
  tooFew = /not enough places/i.test(error.message);
}
assert(tooFew, "A map game should refuse a pool smaller than two places.");

console.log("Map game checks passed.");
