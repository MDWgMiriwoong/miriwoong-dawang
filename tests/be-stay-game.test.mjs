import {
  acceptedSentences,
  buildBeStayRound,
  englishPrompt,
  firstPlacePhoto,
  gamePlacesFromFeatures,
  placesWithPhotos,
  sentenceIsCorrect,
} from "../js/be-stay-game.js";
import {
  beStayPresentForms,
  englishLeadFromTranslation,
  verbForms,
} from "../js/verb-data.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const database = {
  forms: [
    {
      verb_id: "be_stay",
      subject: "I",
      object: "",
      tense: "present",
      form_type: "free",
      miriwoong_form: "ngenandayin",
      attestation_status: "attested",
      english_translation: "I am/stay",
      audio_file: "ngenandayin.mp3",
    },
    {
      verb_id: "be_stay",
      subject: "I",
      object: "",
      tense: "present",
      form_type: "bound",
      miriwoong_form: "ngenanken",
      attestation_status: "attested",
      english_translation: "I am/stay",
    },
    {
      verb_id: "be_stay",
      subject: "She",
      object: "",
      tense: "present",
      form_type: "free",
      miriwoong_form: "nyinanyan",
      attestation_status: "attested",
      english_translation: "She is/stays",
      audio_file: "nyinanyan.mp3",
    },
    {
      verb_id: "be_stay",
      subject: "I",
      object: "",
      tense: "past",
      form_type: "free",
      miriwoong_form: "ngeniya",
      attestation_status: "attested",
      english_translation: "I was/stayed",
    },
    {
      verb_id: "be_stay",
      subject: "Me and you",
      object: "",
      tense: "past",
      form_type: "free",
      miriwoong_form: "yiniya",
      attestation_status: "attested",
      english_translation: "Me and you were/stayed",
    },
    {
      verb_id: "be_stay",
      subject: "We (not you)",
      object: "",
      tense: "past",
      form_type: "free",
      miriwoong_form: "yiniya",
      attestation_status: "attested",
      english_translation: "We (not you) were/stayed",
    },
    {
      verb_id: "go_come",
      subject: "I",
      object: "",
      tense: "present",
      form_type: "free",
      miriwoong_form: "ngenadayin",
      attestation_status: "attested",
      english_translation: "I go/come",
    },
    {
      verb_id: "go_come",
      subject: "I",
      object: "",
      tense: "past",
      form_type: "free",
      miriwoong_form: "ngeniya",
      attestation_status: "attested",
      english_translation: "I went/came",
    },
  ],
};

const forms = beStayPresentForms(database);
assert(forms.length === 2, "Only attested present loose BE/STAY forms should be used.");
assert(forms[0].form === "ngenandayin", "The I form should be ngenandayin.");
assert(forms[1].form === "nyinanyan", "The She form should be nyinanyan.");
assert(englishLeadFromTranslation("I am/stay") === "I am", "The English frame should use the text before the slash.");
assert(englishLeadFromTranslation("He is/stays") === "He is", "The He English frame should use the text before the slash.");
assert(forms[0].englishLead === "I am", "The English frame should come from the verb JSON.");
assert(forms[1].englishLead === "She is", "The She English frame should come from the verb JSON.");
assert(forms[0].audioFile === "ngenandayin.mp3", "A verb form should keep its audio file name.");
assert(forms[1].audioFile === "nyinanyan.mp3", "The She form should keep its audio file name.");

const goForms = verbForms(database, "go_come", "present");
assert(goForms.length === 1, "GO/COME present should load its own attested free form.");
assert(goForms[0].form === "ngenadayin", "GO/COME I present should be ngenadayin.");
assert(goForms[0].englishLead === "I go", "GO/COME English should use the text before the slash.");

const pastBeStay = verbForms(database, "be_stay", "past");
assert(pastBeStay.some((form) => form.form === "ngeniya"), "BE/STAY past should keep verb_id, because ngeniya is shared.");
assert(
  verbForms(database, "go_come", "past")[0].englishLead === "I went",
  "GO/COME past English should come from the JSON gloss."
);

assert(
  sentenceIsCorrect("Woorrjilwarim ngenandayin", "Woorrjilwarim", "ngenandayin"),
  "Place then verb should be accepted."
);
assert(
  sentenceIsCorrect("ngenandayin Woorrjilwarim", "Woorrjilwarim", "ngenandayin"),
  "Verb then place should be accepted."
);
assert(
  !sentenceIsCorrect("Mirima ngenandayin", "Woorrjilwarim", "ngenandayin"),
  "A different place should be rejected."
);
assert(
  JSON.stringify(acceptedSentences("Woorrjilwarim", "ngenandayin")) ===
    JSON.stringify(["Woorrjilwarim ngenandayin", "ngenandayin Woorrjilwarim"]),
  "Both classroom orders should be listed."
);
assert(
  englishPrompt("I go", "Molly Springs Community", "to") === "I go to Molly Springs Community",
  "GO/COME prompts should use to before the place."
);

const places = gamePlacesFromFeatures([
  {
    properties: {
      OBJECTID: 71,
      Name: "Woorrjilwarim",
      EnglishName: "Molly Springs Community",
    },
  },
  {
    properties: {
      OBJECTID: 6,
      Name: "Binjin",
      EnglishName: "Bucket Springs",
    },
  },
  {
    properties: {
      OBJECTID: 15,
      Name: "Doojem",
      EnglishName: "Bucket Springs",
    },
  },
  {
    properties: {
      OBJECTID: 1,
      Name: "Barnanggam",
      EnglishName: "nightjar's dreaming place",
    },
  },
  {
    properties: {
      OBJECTID: 41,
      Name: "Marralam",
      EnglishName: "Community",
    },
  },
  {
    properties: {
      OBJECTID: 42,
      Name: "Marralam",
      EnglishName: "Community",
    },
  },
  {
    properties: {
      OBJECTID: 33,
      Name: "Jankerrm",
      EnglishName: "Ivanhoe Crossing",
    },
  },
  {
    properties: {
      OBJECTID: 10,
      Name: "Darraroo",
      EnglishName: "Wyndham",
    },
  },
]);

assert(
  places.some((place) => place.placeName === "Woorrjilwarim"),
  "Molly Springs Community should be available."
);
assert(
  !places.some((place) => place.englishName === "Bucket Springs"),
  "Places that share an English name should stay out of the game."
);
assert(
  !places.some((place) => place.placeName === "Barnanggam"),
  "Places with unsuitable English notes should stay out of the game."
);
assert(
  !places.some((place) => place.placeName === "Marralam"),
  "Duplicate Miriwoong place names should stay out of the game."
);

const pictured = placesWithPhotos(places, ["71"]);
assert(pictured.length === 1 && pictured[0].placeId === "71", "The picture filter should keep places with photographs.");
assert(firstPlacePhoto([{ imageBlob: null }, { imageBlob: "photo" }]) === "photo", "The first available photograph should be used.");

const round = buildBeStayRound({
  places,
  forms,
  size: 3,
  rng: () => 0.2,
});
assert(round.length === 3, "A round should contain the requested number of sentences.");
assert(
  round.every((question) => question.tiles.some((tile) => tile.text === question.placeName)),
  "Each word bank should include the target place."
);
assert(
  round.every((question) => question.tiles.some((tile) => tile.text === question.verbForm)),
  "Each word bank should include the target verb."
);
assert(
  round.every((question) =>
    question.tiles.some((tile) => tile.kind === "verb" && tile.text === question.verbForm && tile.audioFile)
  ),
  "The target verb tile should keep its audio file name."
);
assert(
  round.every((question) => question.prompt.includes(question.englishName)),
  "Each prompt should use the English place name."
);
assert(
  round.every((question) => question.prompt.startsWith("I am at ") || question.prompt.startsWith("She is at ")),
  "Each prompt should use the English frame from the verb JSON."
);

const goRound = buildBeStayRound({
  places,
  forms: goForms,
  size: 1,
  rng: () => 0.2,
  preposition: "to",
});
assert(goRound[0].prompt.startsWith("I go to "), "GO/COME prompts should use the GO/COME frame.");

const pastRound = buildBeStayRound({
  places,
  forms: pastBeStay,
  size: 3,
  rng: () => 0.2,
});
assert(
  pastRound.every((question) => {
    const verbTiles = question.tiles.filter((tile) => tile.kind === "verb").map((tile) => tile.text);
    return new Set(verbTiles).size === verbTiles.length;
  }),
  "A word bank should not repeat the same verb form."
);

const taggedPlaces = gamePlacesFromFeatures(
  [
    {
      properties: {
        OBJECTID: 71,
        Name: "Woorrjilwarim",
        EnglishName: "Molly Springs Community",
      },
    },
    {
      properties: {
        OBJECTID: 10,
        Name: "Darraroo",
        EnglishName: "Wyndham",
      },
    },
  ],
  null,
  (feature) => (feature.properties.OBJECTID === 71 ? ["community"] : ["station"])
);
assert(
  taggedPlaces.find((place) => place.placeName === "Woorrjilwarim")?.tags.includes("community"),
  "Game places should keep their tags."
);

console.log("BE/STAY game checks passed.");
