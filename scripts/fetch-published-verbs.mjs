import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT_ID = "thing1-44803";
const API_KEY = "AIzaSyAjTHC2yap0km-OTEqlaBHRx2hyhPQQSzs";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "data", "verbs.json");

function fieldValue(field) {
  if (!field || typeof field !== "object") return undefined;
  if ("stringValue" in field) return field.stringValue;
  if ("integerValue" in field) return Number(field.integerValue);
  if ("booleanValue" in field) return field.booleanValue;
  return undefined;
}

async function readDoc(path) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${path}?key=${API_KEY}`;
  const response = await fetch(url);
  if (response.status === 404 || response.status === 403) return null;
  if (!response.ok) {
    throw new Error(`Could not read ${path} (${response.status}).`);
  }
  const body = await response.json();
  const data = {};
  for (const [key, value] of Object.entries(body.fields || {})) {
    data[key] = fieldValue(value);
  }
  return data;
}

const meta = await readDoc("lexicon_publish/meta");
if (!meta) {
  console.log("No published verb snapshot is readable in Firebase yet.");
  process.exit(0);
}

const chunks = [];
for (let index = 0; index < meta.chunkCount; index += 1) {
  const chunk = await readDoc(`lexicon_publish/chunk_${index}`);
  if (!chunk?.payload) {
    throw new Error(`Missing publish chunk ${index}.`);
  }
  chunks.push(chunk.payload);
}

const payload = chunks.join("");
const sha256 = createHash("sha256").update(payload).digest("hex");
if (sha256 !== meta.sha256) {
  throw new Error("The published verb snapshot failed its checksum.");
}

const database = JSON.parse(payload);
if (!Array.isArray(database.forms) || database.forms.length !== meta.form_count) {
  throw new Error("The published verb snapshot does not match its form count.");
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(database)}\n`);
console.log(`Wrote ${OUT} with ${database.forms.length} forms.`);
