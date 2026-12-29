import {
  assertCustomPlace,
  customPlaceFromRecord,
  featureFromCustomPlace,
  isCustomPlaceId,
} from "../js/custom-places.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

assert(isCustomPlaceId("c0123456789abcdef") === true, "Custom place IDs should use the c + hex form.");
assert(isCustomPlaceId("46") === false, "ArcGIS OBJECTIDs should not be treated as custom place IDs.");
assert(isCustomPlaceId("c123") === false, "Short custom IDs should be rejected.");

const values = assertCustomPlace({
  name: "  Test Place  ",
  englishName: " Example ",
  extraInfo: " Note ",
  lat: "-16.1",
  lng: "128.7",
  tags: ["Community"],
});
assert(values.name === "Test Place", "Place names should be trimmed.");
assert(values.englishName === "Example", "English names should be trimmed.");
assert(values.lat === -16.1 && values.lng === 128.7, "Coordinates should be parsed as numbers.");
assert(values.tags[0] === "community", "Tags should be normalised.");

let missingName = false;
try {
  assertCustomPlace({ name: " ", lat: -16, lng: 128 });
} catch {
  missingName = true;
}
assert(missingName, "A place name should be required.");

let badLat = false;
try {
  assertCustomPlace({ name: "Test", lat: 120, lng: 128 });
} catch {
  badLat = true;
}
assert(badLat, "Latitude outside -90 to 90 should be rejected.");

const record = customPlaceFromRecord("c0123456789abcdef", {
  custom: true,
  name: "Test Place",
  englishName: "Example",
  extraInfo: "",
  lat: -16.1,
  lng: 128.7,
  tags: ["community"],
});
assert(record?.placeId === "c0123456789abcdef", "A valid custom place record should load.");
assert(customPlaceFromRecord("46", { custom: true, name: "Nope", lat: 0, lng: 0 }) == null,
  "Numeric IDs should not load as custom places.");

const feature = featureFromCustomPlace(record);
assert(feature.properties.OBJECTID === record.placeId, "The feature should keep the custom place ID.");
assert(feature.properties.Name === "Test Place", "The feature should use the teacher-entered name.");
assert(feature.geometry.coordinates[0] === 128.7, "GeoJSON coordinates should be longitude first.");
assert(feature.properties.custom === true, "Teacher-added features should be marked custom.");

console.log("Custom place tests passed.");
