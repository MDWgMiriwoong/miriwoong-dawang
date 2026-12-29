import { readFileSync } from "node:fs";
import {
  assertDirections,
  bearingDegrees,
  emptyDirections,
  findOrdArrowPlacements,
  normaliseDirections,
} from "../js/language-directions.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const empty = emptyDirections();
assert(empty.north === "" && empty.downstream === "", "Empty directions should start blank.");

const normalised = normaliseDirections({
  north: "  Test north  ",
  extra: "ignored",
});
assert(normalised.north === "Test north", "Direction words should be trimmed.");
assert(normalised.south === "", "Missing direction words should stay blank.");

let threw = false;
try {
  assertDirections({ north: "x".repeat(81) });
} catch {
  threw = true;
}
assert(threw, "Direction words longer than 80 characters should be rejected.");

const northBearing = bearingDegrees([128.5, -16], [128.5, -15]);
assert(northBearing < 1 || northBearing > 359, "A northward line should have a bearing near 0.");

const rivers = JSON.parse(readFileSync(new URL("../public/data/rivers.geojson", import.meta.url)));
const placements = findOrdArrowPlacements(rivers);
assert(placements.downstream, "A downstream Ord arrow placement should be found.");
assert(placements.upstream, "An upstream Ord arrow placement should be found.");
assert(
  placements.downstream.lat > placements.upstream.lat,
  "The downstream arrow should sit north of the upstream arrow."
);
assert(
  placements.downstream.bearing < 90 || placements.downstream.bearing > 270,
  "The downstream arrow should point generally north."
);
assert(
  placements.upstream.bearing > 90 && placements.upstream.bearing < 270,
  "The upstream arrow should point generally south."
);

console.log("Language direction checks passed.");
