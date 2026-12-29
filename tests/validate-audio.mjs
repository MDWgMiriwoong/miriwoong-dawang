import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const places = JSON.parse(readFileSync(resolve("public/data/places.geojson"), "utf8"));
const index = JSON.parse(readFileSync(resolve("public/audio/places.json"), "utf8"));
const knownIds = new Set(places.features.map((feature) => String(feature.properties.OBJECTID)));
const allowed = new Set(["mp3", "wav", "ogg", "m4a", "aac", "webm"]);
const fileName = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

let failed = false;
let clipCount = 0;

if (!index || typeof index !== "object" || Array.isArray(index)) {
  console.error("public/audio/places.json must be an object keyed by OBJECTID");
  process.exit(1);
}

for (const [placeId, value] of Object.entries(index)) {
  if (!knownIds.has(placeId)) {
    console.error(`audio: unknown place OBJECTID ${placeId}`);
    failed = true;
    continue;
  }
  const entries = Array.isArray(value) ? value : [value];
  for (const entry of entries) {
    const file = typeof entry === "string" ? entry : entry?.file;
    if (typeof file !== "string" || !fileName.test(file) || file.includes("..")) {
      console.error(`audio: unsafe file name for place ${placeId}`);
      failed = true;
      continue;
    }
    const extension = file.split(".").pop().toLowerCase();
    if (!allowed.has(extension)) {
      console.error(`audio: unsupported type ${file}`);
      failed = true;
      continue;
    }
    const path = resolve("public/audio", file);
    if (!existsSync(path)) {
      console.error(`audio: missing file public/audio/${file}`);
      failed = true;
      continue;
    }
    clipCount += 1;
  }
}

if (failed) {
  process.exit(1);
}

console.log(`Place audio: ${clipCount} recording${clipCount === 1 ? "" : "s"} listed.`);
