import assert from "node:assert/strict";
import {
  distanceMetres,
  formatStreetViewDistance,
  parseStreetViewSearch,
  streetViewStatusText,
} from "../js/street-view.js";

const ivanhoePhoto = [
  [0],
  [
    [1],
    [10, "CIHM0ogKEICAgIC1x5jQLA"],
    [10, 2, [4096, 8192]],
    null,
    null,
    null,
    null,
    null,
    "CIHM0ogKEICAgIC1x5jQLA",
  ],
  [["Ivanhoe Crossing"]],
  [],
  [[[1], [[null, null, -15.689519860670091, 128.68816973337726]], null, []]],
];

assert.equal(parseStreetViewSearch([[5, "generic", "Search returned no images."]]), null);

const parsed = parseStreetViewSearch(ivanhoePhoto);
assert.equal(parsed.panoId, "CIHM0ogKEICAgIC1x5jQLA");
assert.equal(parsed.official, false);
assert.ok(Math.abs(parsed.lat + 15.689519860670091) < 1e-9);
assert.ok(Math.abs(parsed.lng - 128.68816973337726) < 1e-9);

const metres = distanceMetres(
  -15.689105882999968,
  128.68775690000007,
  parsed.lat,
  parsed.lng
);
assert.ok(metres > 60 && metres < 70);
assert.equal(formatStreetViewDistance(metres), "60 m");
assert.equal(
  streetViewStatusText(-15.689105882999968, 128.68775690000007, parsed),
  "Nearest imagery, about 60 m from this place."
);
assert.equal(
  streetViewStatusText(-15.77566, 128.73576, {
    lat: -15.775661,
    lng: 128.735703,
  }),
  "Imagery at this place."
);
assert.equal(streetViewStatusText(-16.67, 128.55, null), "No Street View imagery within 3 km of this place.");

console.log("street-view tests passed");
