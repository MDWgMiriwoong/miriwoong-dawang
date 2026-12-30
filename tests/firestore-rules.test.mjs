import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  Bytes,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
} from "firebase/firestore";

const PROJECT_ID = "miriwoong-atlas-rules";

function validTextDoc(placeId = "1") {
  return {
    placeId,
    sentence: "Test sentence",
    image: null,
    imageMimeType: null,
    imageWidth: null,
    imageHeight: null,
    imageSize: null,
    author: "Editor",
    date: "2026-12-29",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

const testEnv = await initializeTestEnvironment({
  projectId: PROJECT_ID,
  firestore: {
    rules: readFileSync("firestore.rules", "utf8"),
    host: "127.0.0.1",
    port: 8080,
  },
});

await testEnv.withSecurityRulesDisabled(async (context) => {
  await setDoc(doc(context.firestore(), "editors/editor-1"), { active: true });
});

const unauth = testEnv.unauthenticatedContext().firestore();
const visitor = testEnv.authenticatedContext("visitor-1").firestore();
const editor = testEnv.authenticatedContext("editor-1").firestore();

await assertSucceeds(
  setDoc(doc(editor, "places/1/documents/doc-text"), validTextDoc())
);
await assertSucceeds(getDoc(doc(unauth, "places/1/documents/doc-text")));
await assertFails(setDoc(doc(unauth, "places/1/documents/hack"), validTextDoc()));
await assertFails(setDoc(doc(visitor, "places/1/documents/hack"), validTextDoc()));
await assertFails(getDoc(doc(unauth, "editors/editor-1")));
await assertSucceeds(getDoc(doc(editor, "editors/editor-1")));
await assertFails(getDoc(doc(editor, "editors/visitor-1")));

const imageBytes = Bytes.fromUint8Array(new Uint8Array(1200).fill(7));
await assertSucceeds(
  setDoc(doc(editor, "places/1/documents/doc-image"), {
    ...validTextDoc(),
    sentence: null,
    image: imageBytes,
    imageMimeType: "image/webp",
    imageWidth: 800,
    imageHeight: 600,
    imageSize: 1200,
  })
);

await assertFails(
  setDoc(doc(editor, "places/1/documents/too-big"), {
    ...validTextDoc(),
    sentence: null,
    image: Bytes.fromUint8Array(new Uint8Array(512001)),
    imageMimeType: "image/jpeg",
    imageWidth: 800,
    imageHeight: 600,
    imageSize: 512001,
  })
);

await assertFails(
  setDoc(doc(editor, "places/2/documents/wrong-place"), validTextDoc("1"))
);

await assertSucceeds(
  updateDoc(doc(editor, "places/1/documents/doc-text"), {
    sentence: "Updated sentence",
    updatedAt: serverTimestamp(),
  })
);

await assertFails(deleteDoc(doc(visitor, "places/1/documents/doc-text")));
await assertSucceeds(deleteDoc(doc(editor, "places/1/documents/doc-text")));

await assertSucceeds(
  setDoc(doc(editor, "places/1"), {
    englishName: "Mirima National Park",
    updatedAt: serverTimestamp(),
  })
);
await assertSucceeds(getDoc(doc(unauth, "places/1")));
await assertFails(
  setDoc(doc(unauth, "places/1"), {
    englishName: "Hacked",
    updatedAt: serverTimestamp(),
  })
);
await assertFails(
  setDoc(doc(visitor, "places/2"), {
    englishName: "Not allowed",
    updatedAt: serverTimestamp(),
  })
);
await assertFails(
  setDoc(doc(editor, "places/3"), {
    englishName: "x".repeat(501),
    updatedAt: serverTimestamp(),
  })
);
await assertSucceeds(
  setDoc(
    doc(editor, "places/1"),
    {
      tags: ["water", "community"],
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  )
);
await assertSucceeds(
  setDoc(doc(editor, "places/4"), {
    tags: ["hill"],
    updatedAt: serverTimestamp(),
  })
);
await assertFails(
  setDoc(doc(unauth, "places/4"), {
    tags: ["hacked"],
    updatedAt: serverTimestamp(),
  })
);
await assertFails(
  setDoc(doc(editor, "places/5"), {
    tags: ["Bad Tag"],
    updatedAt: serverTimestamp(),
  })
);
await assertFails(
  setDoc(doc(editor, "places/6"), {
    tags: ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"],
    updatedAt: serverTimestamp(),
  })
);

const languageDoc = {
  north: "Test north",
  south: "",
  east: "",
  west: "",
  upstream: "Test upstream",
  downstream: "",
  updatedAt: serverTimestamp(),
};
await assertSucceeds(setDoc(doc(editor, "language/directions"), languageDoc));
await assertSucceeds(getDoc(doc(unauth, "language/directions")));
await assertFails(setDoc(doc(unauth, "language/directions"), languageDoc));
await assertFails(setDoc(doc(visitor, "language/directions"), languageDoc));
await assertFails(
  setDoc(doc(editor, "language/directions"), {
    ...languageDoc,
    north: "x".repeat(81),
  })
);
await assertFails(setDoc(doc(editor, "language/other"), languageDoc));

const customPlaceId = "c0123456789abcdef";
const customPlace = {
  custom: true,
  name: "Test Place",
  englishName: "Example",
  extraInfo: "Classroom note",
  lat: -16.1,
  lng: 128.7,
  tags: ["community"],
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
};
await assertSucceeds(setDoc(doc(editor, `places/${customPlaceId}`), customPlace));
await assertSucceeds(getDoc(doc(unauth, `places/${customPlaceId}`)));
await assertFails(setDoc(doc(unauth, "places/cffffffffffffffff"), customPlace));
await assertFails(setDoc(doc(visitor, "places/cffffffffffffffff"), customPlace));
await assertFails(
  setDoc(doc(editor, "places/81"), {
    ...customPlace,
  })
);
await assertFails(
  setDoc(doc(editor, "places/c123"), customPlace)
);
await assertFails(
  setDoc(doc(editor, "places/caaaaaaaaaaaaaaaa"), {
    ...customPlace,
    name: "",
  })
);
await assertSucceeds(
  setDoc(
    doc(editor, `places/${customPlaceId}`),
    {
      englishName: "Updated example",
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  )
);
await assertSucceeds(
  setDoc(doc(editor, `places/${customPlaceId}/documents/custom-doc`), validTextDoc(customPlaceId))
);
await assertFails(deleteDoc(doc(visitor, `places/${customPlaceId}`)));
await assertFails(deleteDoc(doc(editor, "places/1")));
await assertSucceeds(deleteDoc(doc(editor, `places/${customPlaceId}/documents/custom-doc`)));
await assertSucceeds(deleteDoc(doc(editor, `places/${customPlaceId}`)));

const catalog = {
  schema_version: 1,
  verbs: [{ verb_id: "be_stay" }],
  categories: [{ category_id: "root" }],
  updatedAt: "2026-12-30T00:00:00.000Z",
  updatedBy: "editor-1",
};
const form = {
  form_id: "be_stay_you_none_modal",
  verb_id: "be_stay",
  subject: "you",
  object: "",
  tense: "modal",
  form_type: "modal",
  miriwoong_form: "benewoo",
  english_translation: "You should stay.",
  attestation_status: "attested",
  notes: "",
  segments: [],
  updatedAt: "2026-12-30T00:00:00.000Z",
  updatedBy: "editor-1",
};
await assertSucceeds(setDoc(doc(editor, "lexicon/catalog"), catalog));
await assertFails(getDoc(doc(unauth, "lexicon/catalog")));
await assertFails(setDoc(doc(visitor, "lexicon/catalog"), catalog));
await assertSucceeds(setDoc(doc(editor, "lexicon_forms/be_stay_you_none_modal"), form));
await assertFails(getDoc(doc(unauth, "lexicon_forms/be_stay_you_none_modal")));
await assertSucceeds(
  setDoc(doc(editor, "lexicon_publish/meta"), {
    chunkCount: 1,
    sha256: "a".repeat(64),
    form_count: 1,
    publishedAt: "2026-12-30T00:00:00.000Z",
    publishedBy: "editor-1",
  }),
);
await assertSucceeds(
  setDoc(doc(editor, "lexicon_publish/chunk_0"), {
    index: 0,
    payload: "{\"forms\":[]}",
  }),
);
await assertSucceeds(getDoc(doc(unauth, "lexicon_publish/meta")));
await assertSucceeds(getDoc(doc(unauth, "lexicon_publish/chunk_0")));
await assertFails(
  setDoc(doc(visitor, "lexicon_publish/meta"), {
    chunkCount: 1,
    sha256: "a".repeat(64),
    form_count: 1,
    publishedAt: "2026-12-30T00:00:00.000Z",
    publishedBy: "visitor-1",
  }),
);

await testEnv.cleanup();
console.log("Firestore rules tests passed.");
