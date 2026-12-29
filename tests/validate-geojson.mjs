import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const files = [
  ["places", "public/data/places.geojson", "Point"],
  ["rivers", "public/data/rivers.geojson", ["LineString", "MultiLineString"]],
  ["waterbodies", "public/data/waterbodies.geojson", ["Polygon", "MultiPolygon"]],
];

function walkCoords(coords, acc) {
  if (!Array.isArray(coords) || coords.length === 0) {
    return;
  }
  if (typeof coords[0] === "number") {
    acc.push(coords);
    return;
  }
  for (const child of coords) {
    walkCoords(child, acc);
  }
}

let failed = false;

for (const [label, relativePath, expected] of files) {
  const data = JSON.parse(readFileSync(resolve(relativePath), "utf8"));
  const expectedTypes = Array.isArray(expected) ? expected : [expected];
  const ids = new Set();
  if (data.type !== "FeatureCollection" || !Array.isArray(data.features)) {
    console.error(`${label}: not a FeatureCollection`);
    failed = true;
    continue;
  }
  for (const [index, feature] of data.features.entries()) {
    const type = feature.geometry?.type;
    if (!expectedTypes.includes(type)) {
      console.error(`${label} feature ${index}: unexpected geometry ${type}`);
      failed = true;
    }
    const oid = feature.properties?.OBJECTID;
    if (oid === null || oid === undefined) {
      console.error(`${label} feature ${index}: missing OBJECTID`);
      failed = true;
    } else if (ids.has(oid)) {
      console.error(`${label}: duplicate OBJECTID ${oid}`);
      failed = true;
    } else {
      ids.add(oid);
    }
    const coords = [];
    walkCoords(feature.geometry?.coordinates, coords);
    for (const [lon, lat] of coords) {
      if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
        console.error(`${label} feature ${index}: coordinate outside WGS 84 range`);
        failed = true;
        break;
      }
    }
    if (label === "places" && feature.properties.PopupInfo) {
      console.error("places: PopupInfo should not be present in sanitised data");
      failed = true;
    }
  }
  console.log(`${label}: ${data.features.length} features, ${ids.size} unique OBJECTIDs`);
}

if (failed) {
  process.exit(1);
}
console.log("GeoJSON validation passed.");
