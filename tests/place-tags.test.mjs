import {
  assertTags,
  collectUsedTags,
  normaliseTags,
  placeMatchesSelectedTags,
} from "../js/place-tags.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

assert(
  JSON.stringify(normaliseTags([" Water ", "COMMUNITY", "water", ""])) ===
    JSON.stringify(["water", "community"]),
  "Tags should be trimmed, lowercased and de-duplicated."
);

assert(
  placeMatchesSelectedTags(["water", "hill"], []) === true,
  "An empty filter should show every place."
);
assert(
  placeMatchesSelectedTags(["water", "hill"], ["community"]) === false,
  "A place without the selected tag should be hidden."
);
assert(
  placeMatchesSelectedTags(["water", "hill"], ["community", "hill"]) === true,
  "A place should match if it has any selected tag."
);

const used = collectUsedTags(
  new Map([
    ["1", ["water"]],
    ["2", ["community", "water"]],
  ])
);
assert(JSON.stringify(used) === JSON.stringify(["community", "water"]), "Used tags should be unique and sorted.");

let threw = false;
try {
  assertTags(["bad_tag"]);
} catch {
  threw = true;
}
assert(threw, "Underscores should be rejected.");

console.log("Place tag tests passed.");
