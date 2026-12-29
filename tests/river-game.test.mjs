import { readFileSync } from "node:fs";
import { distanceKm, mapGamePlacesFromFeatures } from "../js/map-game.js";
import {
  buildOrdRiverPath,
  locateOnOrdRiver,
  riverPlaces,
  spacedRiverPlaces,
} from "../js/ord-river.js";
import {
  buildRiverRound,
  hasRiverPairs,
  pairRiverDirection,
  prepareRiverPlaces,
} from "../js/river-game.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function place(id, name, lat, lng) {
  return { placeId: String(id), placeName: name, lat, lng };
}

const simpleRiver = {
  features: [
    {
      properties: { Name: "ORD RIVER", OBJECTID: 1 },
      geometry: {
        type: "LineString",
        coordinates: [
          [128.7, -15.4],
          [128.7, -15.8],
          [128.7, -16.2],
          [128.7, -16.6],
        ],
      },
    },
  ],
};

const path = buildOrdRiverPath(simpleRiver);
assert(path, "A simple Ord line should produce a river path.");
assert(path.points[0].lat > path.points[path.points.length - 1].lat, "The path should start at the downstream end.");

const north = locateOnOrdRiver(path, 128.7, -15.5);
const south = locateOnOrdRiver(path, 128.7, -16.4);
assert(north.alongKm < south.alongKm, "A northern river point should sit downstream of a southern point.");
assert(north.riverKm < 0.2, "A point on the river should have a near-zero river distance.");

const far = locateOnOrdRiver(path, 129.2, -15.5);
assert(far.riverKm > 3, "A point well east of the river should sit outside the 3 km corridor.");

const northPlace = { ...place(1, "Northcamp", -15.5, 128.701), alongKm: north.alongKm };
const southPlace = { ...place(2, "Southcamp", -16.4, 128.701), alongKm: south.alongKm };
assert(pairRiverDirection(northPlace, southPlace) === "downstream", "The northern place should be downstream of the southern place.");
assert(pairRiverDirection(southPlace, northPlace) === "upstream", "The southern place should be upstream of the northern place.");

const closeSouth = { ...place(3, "Nearcamp", -15.52, 128.701), alongKm: north.alongKm + 2 };
assert(pairRiverDirection(northPlace, closeSouth) === null, "Places closer than 5 km should not form a pair.");

const pool = [
  place(1, "Northcamp", -15.5, 128.701),
  place(2, "Southcamp", -16.4, 128.701),
  place(3, "Farcamp", -15.5, 129.2),
  place(4, "Thegooyeng", -16.2, 128.702),
  place(5, "Nearcamp", -15.51, 128.7005),
  place("c0123456789abcdef", "Teachercamp", -15.9, 128.701),
];
const prepared = prepareRiverPlaces(pool, simpleRiver);
assert(
  prepared.places.every((item) => item.placeName !== "Farcamp"),
  "Places outside 3 km of the Ord should be left out."
);
assert(
  prepared.places.some((item) => item.placeName === "Teachercamp"),
  "A teacher-added place on the river should be included."
);
assert(
  prepared.places.filter((item) => item.placeName === "Northcamp" || item.placeName === "Nearcamp").length === 1,
  "Places closer than 5 km to each other should be thinned to one place."
);
assert(hasRiverPairs(pool, simpleRiver), "A river pool with spaced places should be playable.");

const round = buildRiverRound({
  places: pool,
  rivers: simpleRiver,
  directions: { upstream: "gendoowa", downstream: "lenggoom" },
  size: 6,
  rng: () => 0.3,
});
assert(round.length === 6, "A river round should contain the requested number of questions.");
assert(
  round.every((question) => question.tiles.length === 2),
  "Each question should offer upstream and downstream."
);
assert(
  round.every((question) => question.tiles.some((tile) => tile.text === "gendoowa") && question.tiles.some((tile) => tile.text === "lenggoom")),
  "Saved upstream and downstream words should appear on the tiles."
);
assert(
  round.every(
    (question) =>
      question.prompt === `Gama ${question.main.placeName} ${question.referenceForm}?` &&
      question.sentence === `${question.main.placeName} ${question.directionWord} ${question.referenceForm}`
  ),
  "Each question should use Gama MAIN REFERENCE-banjelng?, and the answer should be MAIN DIRECTION REFERENCE-banjelng."
);
assert(
  round.some((question) => question.assimilated && question.referenceForm === "Thegooyem-banjelng"),
  "A reference ending in ng should assimilate to m before -banjelng."
);
assert(
  round.every((question) => question.directionKey === "upstream" || question.directionKey === "downstream"),
  "Each answer should be upstream or downstream."
);

let tooFew = false;
try {
  buildRiverRound({ places: [place(1, "Northcamp", -15.5, 128.701)], rivers: simpleRiver });
} catch (error) {
  tooFew = /not enough/i.test(error.message);
}
assert(tooFew, "A river game should refuse a pool smaller than two places.");

const realPlaces = mapGamePlacesFromFeatures(
  JSON.parse(readFileSync(new URL("../public/data/places.geojson", import.meta.url))).features
);
const realRivers = JSON.parse(readFileSync(new URL("../public/data/rivers.geojson", import.meta.url)));
const realPath = buildOrdRiverPath(realRivers);
assert(realPath?.lengthKm > 300, "The atlas Ord River path should follow the full river.");
assert(
  realPath.points[0].lat > realPath.points[realPath.points.length - 1].lat,
  "The atlas Ord path should run from the lower river to the upper river."
);

const realPrepared = prepareRiverPlaces(realPlaces, realRivers);
assert(realPrepared.places.length >= 8, "The atlas should have enough spaced Ord River places for a round.");
assert(
  realPrepared.places.every((item) => item.riverKm <= 3),
  "Every river-game place should sit within 3 km of the Ord."
);
for (let i = 0; i < realPrepared.places.length; i += 1) {
  for (let j = i + 1; j < realPrepared.places.length; j += 1) {
    const a = realPrepared.places[i];
    const b = realPrepared.places[j];
    assert(distanceKm(a, b) >= 5, `${a.placeName} and ${b.placeName} should be at least 5 km apart.`);
  }
}

const byName = new Map(realPrepared.places.map((item) => [item.placeName, item]));
assert(byName.has("Jankerrm"), "Jankerrm should be included as an Ord River place.");
assert(byName.has("Doogoorrenyinem"), "Doogoorrenyinem should be included as an Ord River place.");
assert(!byName.has("Mirima"), "Mirima should stay out because it is more than 3 km from the Ord.");
assert(
  pairRiverDirection(byName.get("Jankerrm"), byName.get("Doogoorrenyinem")) === "downstream",
  "Jankerrm should be downstream of Doogoorrenyinem."
);
assert(
  pairRiverDirection(byName.get("Doogoorrenyinem"), byName.get("Jankerrm")) === "upstream",
  "Doogoorrenyinem should be upstream of Jankerrm."
);

const corridor = riverPlaces(realPlaces, realPath);
const spaced = spacedRiverPlaces(corridor);
assert(spaced.length === realPrepared.places.length, "Preparing river places should apply the same spacing rule.");

console.log("River game checks passed.");
