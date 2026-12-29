import {
  CHOICE_COUNT,
  MATCH_PAIRS,
  MATCH_MIN_PAIRS,
  buildChoiceRound,
  buildMatchRound,
  matchPairCount,
  placesWithAudio,
} from "../js/place-games.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const places = [
  { placeId: "2", placeName: "Barndaba", englishName: "Valentine Rockhole" },
  { placeId: "9", placeName: "Darram", englishName: "Bandicoot Bar" },
  { placeId: "20", placeName: "Galjiba", englishName: "Molly Springs" },
  { placeId: "33", placeName: "Jankerrm", englishName: "Ivanhoe Crossing" },
  { placeId: "46", placeName: "Mirima", englishName: "Mirima National Park" },
  { placeId: "43", placeName: "Mayiba", englishName: "Middle Spring" },
  { placeId: "59", placeName: "Thegoowiyeng", englishName: "Kelly's Knob" },
  { placeId: "60", placeName: "Thegooyeng", englishName: "Black Rock" },
  { placeId: "69", placeName: "Woorre-woorrem", englishName: "Woorre-woorrem Community" },
];

const audioIndex = {
  2: [{ file: "2.mp3" }],
  20: [{ file: "20.mp3" }],
  33: [{ file: "33.mp3" }],
  46: [{ file: "46.mp3" }],
};

assert(placesWithAudio(places, audioIndex).length === 4, "Listen games should keep places with recordings.");

const round = buildChoiceRound({ places, size: 6, rng: () => 0.3 });
assert(round.length === 6, "A choice round should contain the requested number of questions.");
assert(
  round.every((question) => question.choices.length === CHOICE_COUNT),
  "Each question should offer four place names."
);
assert(
  round.every((question) => question.choices.some((choice) => choice.placeId === question.placeId)),
  "Each question should include the target place."
);
assert(
  round.every((question) => new Set(question.choices.map((choice) => choice.placeId)).size === CHOICE_COUNT),
  "Choice names should stay unique, using OBJECTID when needed."
);

let tooFew = false;
try {
  buildChoiceRound({ places: places.slice(0, 3) });
} catch (error) {
  tooFew = /not enough places/i.test(error.message);
}
assert(tooFew, "A choice game should refuse a pool smaller than four places.");

assert(matchPairCount(9) === MATCH_PAIRS, "Match-up should use five pairs when enough places are available.");
assert(matchPairCount(5) === 5, "Match-up should use every pictured place when fewer than five are available.");
assert(matchPairCount(3) === 0, "Match-up should refuse a pool smaller than four places.");
assert(MATCH_PAIRS * 2 <= 10, "Match-up should use at most ten tiles.");

const boards = buildMatchRound({ places, boards: 2, rng: () => 0.2 });
assert(boards.length === 2, "Match-up should build the requested number of boards.");
assert(
  boards.every((board) => board.pairs.length === MATCH_PAIRS),
  "Each match-up board should have five pairs."
);
assert(
  boards.every((board) => board.photos.length === MATCH_PAIRS && board.names.length === MATCH_PAIRS),
  "Each match-up board should list every photograph and name."
);
assert(
  boards.every((board) => board.cards.length === MATCH_PAIRS * 2),
  "Each match-up board should place every photograph and name."
);
assert(
  boards.every((board) => {
    const ids = new Set(board.pairs.map((pair) => pair.placeId));
    const photoIds = board.cards.filter((card) => card.kind === "photo").map((card) => card.placeId);
    const nameIds = board.cards.filter((card) => card.kind === "name").map((card) => card.placeId);
    return (
      board.photos.every((id) => ids.has(id)) &&
      board.names.every((id) => ids.has(id)) &&
      photoIds.length === MATCH_PAIRS &&
      nameIds.length === MATCH_PAIRS &&
      photoIds.every((id) => ids.has(id)) &&
      nameIds.every((id) => ids.has(id))
    );
  }),
  "Match-up photographs and names should belong to the same places."
);

const smallerBoards = buildMatchRound({ places: places.slice(0, 5), boards: 1, rng: () => 0.4 });
assert(
  smallerBoards[0].pairs.length === 5 && smallerBoards[0].cards.length === 10,
  "Match-up should still build a board when only five pictured places are available."
);

let tooFewMatch = false;
try {
  buildMatchRound({ places: places.slice(0, MATCH_MIN_PAIRS - 1) });
} catch (error) {
  tooFewMatch = /not enough places/i.test(error.message);
}
assert(tooFewMatch, "A match-up game should refuse a pool smaller than four places.");

console.log("Place game checks passed.");
