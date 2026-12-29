import {
  banjelngForm,
  bearingIsClear,
  buildDirectionRound,
  cardinalFromBearing,
  directionPrompt,
  directionSentence,
  directionWord,
  hasDirectionPairs,
  pairCardinal,
  placeEndsWithNg,
} from "../js/direction-game.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function place(id, name, lat, lng) {
  return { placeId: String(id), placeName: name, lat, lng };
}

assert(placeEndsWithNg("Thegooyeng"), "A place ending in ng should be recognised.");
assert(!placeEndsWithNg("Mirima"), "A place that does not end in ng should stay unchanged.");
assert(banjelngForm("Mirima") === "Mirima-banjelng", "A regular place should take -banjelng.");
assert(
  banjelngForm("Thegooyeng") === "Thegooyem-banjelng",
  "A place ending in ng should assimilate to m before -banjelng."
);
assert(
  banjelngForm("Galboorrang") === "Galboorram-banjelng",
  "Assimilation should replace the final ng with m."
);

assert(cardinalFromBearing(0) === "north", "A bearing of 0 should be north.");
assert(cardinalFromBearing(90) === "east", "A bearing of 90 should be east.");
assert(cardinalFromBearing(180) === "south", "A bearing of 180 should be south.");
assert(cardinalFromBearing(270) === "west", "A bearing of 270 should be west.");
assert(bearingIsClear(0), "A true north bearing should be clear.");
assert(!bearingIsClear(45), "A diagonal bearing should be treated as unclear.");

const mirima = place(46, "Mirima", -15.77, 128.75);
const northPlace = place(2, "Barndaba", -15.62, 128.75);
const eastPlace = place(6, "Binjin", -15.77, 128.95);
const diagonal = place(9, "Darram", -15.62, 128.95);
const closePlace = place(59, "Thegoowiyeng", -15.771, 128.751);
const ngNorth = place(60, "Thegooyeng", -15.62, 128.76);

assert(pairCardinal(northPlace, mirima) === "north", "A place to the north should be north of the reference.");
assert(pairCardinal(eastPlace, mirima) === "east", "A place to the east should be east of the reference.");
assert(pairCardinal(diagonal, mirima) === null, "A diagonal pair should be left out.");
assert(pairCardinal(closePlace, mirima) === null, "Places that are too close should be left out.");
assert(pairCardinal(ngNorth, mirima) === "north", "A northward ng place should still count as north.");

assert(directionWord("north", { north: "  Test north  " }) === "Test north", "Saved direction words should be used.");
assert(directionWord("south", {}) === "south", "Blank direction words should fall back to the English label.");
assert(
  directionPrompt("Mirima", "Thegooyeng") === "Gama Mirima Thegooyem-banjelng?",
  "The question should follow Gama MAIN REFERENCE-banjelng? with assimilation."
);
assert(
  directionSentence("Mirima", "north", "Thegooyeng") === "Mirima north Thegooyem-banjelng",
  "The answer should follow MAIN DIRECTION REFERENCE-banjelng."
);

const pool = [mirima, northPlace, eastPlace, ngNorth, place(10, "Darraroo", -15.46, 128.1)];
assert(hasDirectionPairs(pool), "A pool with clear cardinal pairs should be playable.");
assert(!hasDirectionPairs([mirima, closePlace]), "A pool with only close places should not be playable.");

const round = buildDirectionRound({
  places: pool,
  directions: { north: "Test north", south: "Test south", east: "Test east", west: "Test west" },
  size: 6,
  rng: () => 0.3,
});
assert(round.length === 6, "A direction round should contain the requested number of questions.");
assert(
  round.every((question) => question.tiles.length === 4),
  "Each question should offer the four cardinal directions."
);
assert(
  round.every((question) => question.main.placeId !== question.reference.placeId),
  "The main place and the reference should be different."
);
assert(
  round.every((question) => question.accepted[0] === question.sentence),
  "The accepted sentence should match the assembled direction sentence."
);
assert(
  round.every((question) => question.sentence.includes(question.referenceForm)),
  "Each sentence should include the reference place with -banjelng."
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
  round.every((question) => question.tiles.every((tile) => tile.text && !tile.gloss)),
  "Direction tiles should show the language word without an English gloss."
);
assert(
  round.some((question) => question.assimilated && question.referenceForm.endsWith("m-banjelng")),
  "A round should be able to include a reference that assimilates to m."
);

let tooFew = false;
try {
  buildDirectionRound({ places: [mirima] });
} catch (error) {
  tooFew = /not enough places/i.test(error.message);
}
assert(tooFew, "A direction game should refuse a pool smaller than two places.");

console.log("Direction game checks passed.");
