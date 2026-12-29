import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { placeIdFromObjectId } from "../js/utils.js";
import { assertTags, normaliseTags } from "../js/place-tags.js";
import {
  assertCustomPlace,
  customPlaceFromRecord,
  isCustomPlaceId,
} from "../js/custom-places.js";

const ENGLISH_NAME_MAX = 500;
const LOCAL_DB_NAME = "miriwoong-atlas-place-english";
const LOCAL_STORE = "englishNames";
const LOCAL_DB_VERSION = 2;

function normaliseEnglishName(value) {
  return String(value ?? "").trim();
}

function assertEnglishName(value) {
  const englishName = normaliseEnglishName(value);
  if (englishName.length > ENGLISH_NAME_MAX) {
    throw new Error(`English name must be ${ENGLISH_NAME_MAX} characters or fewer.`);
  }
  return englishName;
}

function emptyMeta() {
  return { names: new Map(), tagsByPlace: new Map(), customPlaces: [] };
}

function addMetaFromRecord(meta, placeId, data) {
  if (typeof data?.englishName === "string") {
    meta.names.set(placeId, data.englishName);
  }
  if (Array.isArray(data?.tags)) {
    meta.tagsByPlace.set(placeId, normaliseTags(data.tags));
  }
  const customPlace = customPlaceFromRecord(placeId, data);
  if (customPlace) {
    meta.customPlaces.push(customPlace);
    if (!meta.names.has(placeId) && customPlace.englishName) {
      meta.names.set(placeId, customPlace.englishName);
    }
    if (!meta.tagsByPlace.has(placeId) && customPlace.tags.length) {
      meta.tagsByPlace.set(placeId, customPlace.tags);
    }
  }
}

function metaFromDocs(docs) {
  const meta = emptyMeta();
  for (const snapshot of docs) {
    addMetaFromRecord(meta, placeIdFromObjectId(snapshot.id), snapshot.data());
  }
  meta.customPlaces.sort((a, b) => a.name.localeCompare(b.name) || a.placeId.localeCompare(b.placeId));
  return meta;
}

function metaFromLocalRows(rows) {
  const meta = emptyMeta();
  for (const row of rows) {
    addMetaFromRecord(meta, placeIdFromObjectId(row.placeId), row);
  }
  meta.customPlaces.sort((a, b) => a.name.localeCompare(b.name) || a.placeId.localeCompare(b.placeId));
  return meta;
}

function customPlacePayload(values, { includeCreatedAt = false } = {}) {
  const payload = {
    custom: true,
    name: values.name,
    englishName: values.englishName,
    extraInfo: values.extraInfo,
    lat: values.lat,
    lng: values.lng,
    tags: values.tags,
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

export function createFirestorePlaceMetaService(db) {
  return {
    mode: "firestore",
    maxLength: ENGLISH_NAME_MAX,

    subscribeAll(callback) {
      return onSnapshot(
        collection(db, "places"),
        (snapshot) => {
          callback({ ...metaFromDocs(snapshot.docs), error: null });
        },
        (error) => {
          callback({ ...emptyMeta(), error });
        }
      );
    },

    async saveEnglishName(placeId, englishName) {
      const id = placeIdFromObjectId(placeId);
      await setDoc(
        doc(db, "places", id),
        {
          englishName: assertEnglishName(englishName),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    },

    async saveTags(placeId, tags) {
      const id = placeIdFromObjectId(placeId);
      await setDoc(
        doc(db, "places", id),
        {
          tags: assertTags(tags),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    },

    async saveCustomPlace(placeId, input) {
      const id = placeIdFromObjectId(placeId);
      if (!isCustomPlaceId(id)) {
        throw new Error("That place cannot be saved as a teacher-added place.");
      }
      const values = assertCustomPlace(input);
      const ref = doc(db, "places", id);
      const existing = await getDoc(ref);
      if (existing.exists() && existing.data()?.custom !== true) {
        throw new Error("That place identifier is already in use.");
      }
      await setDoc(ref, customPlacePayload(values, { includeCreatedAt: !existing.exists() }), {
        merge: existing.exists(),
      });
      return { placeId: id, ...values };
    },

    async deleteCustomPlace(placeId) {
      const id = placeIdFromObjectId(placeId);
      if (!isCustomPlaceId(id)) {
        throw new Error("Only teacher-added places can be deleted.");
      }
      await deleteDoc(doc(db, "places", id));
    },

    async fetchAll() {
      const snapshot = await getDocs(collection(db, "places"));
      return metaFromDocs(snapshot.docs);
    },
  };
}

function openLocalDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(LOCAL_DB_NAME, LOCAL_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LOCAL_STORE)) {
        db.createObjectStore(LOCAL_STORE, { keyPath: "placeId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function createLocalPlaceMetaService() {
  const listeners = new Set();

  async function readRows() {
    const db = await openLocalDb();
    const tx = db.transaction(LOCAL_STORE, "readonly");
    return requestToPromise(tx.objectStore(LOCAL_STORE).getAll());
  }

  async function readAll() {
    return metaFromLocalRows(await readRows());
  }

  async function notify() {
    const meta = await readAll();
    for (const callback of listeners) {
      callback({ ...meta, error: null });
    }
  }

  async function readPlace(placeId) {
    const db = await openLocalDb();
    const tx = db.transaction(LOCAL_STORE, "readonly");
    return requestToPromise(tx.objectStore(LOCAL_STORE).get(placeIdFromObjectId(placeId)));
  }

  async function writePlace(record) {
    const db = await openLocalDb();
    const tx = db.transaction(LOCAL_STORE, "readwrite");
    await requestToPromise(tx.objectStore(LOCAL_STORE).put(record));
    await notify();
  }

  async function deletePlace(placeId) {
    const db = await openLocalDb();
    const tx = db.transaction(LOCAL_STORE, "readwrite");
    await requestToPromise(tx.objectStore(LOCAL_STORE).delete(placeIdFromObjectId(placeId)));
    await notify();
  }

  return {
    mode: "local",
    maxLength: ENGLISH_NAME_MAX,

    subscribeAll(callback) {
      listeners.add(callback);
      readAll()
        .then((meta) => callback({ ...meta, error: null }))
        .catch((error) => callback({ ...emptyMeta(), error }));
      return () => listeners.delete(callback);
    },

    async saveEnglishName(placeId, englishName) {
      const id = placeIdFromObjectId(placeId);
      const existing = (await readPlace(id)) || { placeId: id };
      await writePlace({
        ...existing,
        placeId: id,
        englishName: assertEnglishName(englishName),
        updatedAt: new Date().toISOString(),
      });
    },

    async saveTags(placeId, tags) {
      const id = placeIdFromObjectId(placeId);
      const existing = (await readPlace(id)) || { placeId: id };
      await writePlace({
        ...existing,
        placeId: id,
        tags: assertTags(tags),
        updatedAt: new Date().toISOString(),
      });
    },

    async saveCustomPlace(placeId, input) {
      const id = placeIdFromObjectId(placeId);
      if (!isCustomPlaceId(id)) {
        throw new Error("That place cannot be saved as a teacher-added place.");
      }
      const values = assertCustomPlace(input);
      const existing = (await readPlace(id)) || {};
      if (existing.placeId && existing.custom !== true) {
        throw new Error("That place identifier is already in use.");
      }
      const now = new Date().toISOString();
      await writePlace({
        ...existing,
        placeId: id,
        custom: true,
        name: values.name,
        englishName: values.englishName,
        extraInfo: values.extraInfo,
        lat: values.lat,
        lng: values.lng,
        tags: values.tags,
        createdAt: existing.createdAt || now,
        updatedAt: now,
      });
      return { placeId: id, ...values };
    },

    async deleteCustomPlace(placeId) {
      const id = placeIdFromObjectId(placeId);
      if (!isCustomPlaceId(id)) {
        throw new Error("Only teacher-added places can be deleted.");
      }
      await deletePlace(id);
    },

    async fetchAll() {
      return readAll();
    },
  };
}

export function englishNameForPlace(feature, overrides) {
  const placeId = placeIdFromObjectId(feature.properties.OBJECTID);
  if (overrides?.has(placeId)) {
    return overrides.get(placeId) || "";
  }
  return feature.properties.EnglishName || "";
}
