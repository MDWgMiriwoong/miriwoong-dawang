import { compareDocuments, PAGE_SIZE, placeIdFromObjectId } from "../js/utils.js";

const DB_NAME = "miriwoong-atlas-local";
const DB_VERSION = 1;
const STORE = "documents";

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("placeId", "placeId", { unique: false });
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

async function withStore(mode, callback) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    Promise.resolve(callback(store))
      .then((value) => {
        tx.oncomplete = () => resolve(value);
        tx.onerror = () => reject(tx.error);
      })
      .catch(reject);
  });
}

function makeId() {
  if (crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function makeTestImageBlob() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#d7eaf5";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#1d6fa5";
  ctx.fillRect(40, 220, 560, 40);
  ctx.fillStyle = "#1c1914";
  ctx.font = "28px sans-serif";
  ctx.fillText("Test photograph", 40, 80);
  ctx.font = "18px sans-serif";
  ctx.fillText("Interface sample only", 40, 120);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
}

export function createLocalDocumentService() {
  const listeners = new Map();

  async function readPlace(placeId) {
    const db = await openDb();
    const tx = db.transaction(STORE, "readonly");
    const index = tx.objectStore(STORE).index("placeId");
    const rows = await requestToPromise(index.getAll(placeId));
    return rows.sort(compareDocuments);
  }

  async function notify(placeId) {
    const callbacks = listeners.get(placeId);
    if (!callbacks) {
      return;
    }
    const docs = await readPlace(placeId);
    for (const callback of callbacks) {
      callback({
        documents: docs,
        totalCount: docs.length,
        loadedCount: docs.length,
        hasMore: false,
      });
    }
  }

  return {
    mode: "local",

    async seedTestDocuments() {
      const existing = await withStore("readonly", (store) =>
        requestToPromise(store.count())
      );
      if (existing > 0) {
        return;
      }
      const imageBlob = await makeTestImageBlob();
      const now = new Date().toISOString();
      const samples = [
        {
          placeId: "1",
          sentence: null,
          imageBlob: null,
          imageMimeType: null,
          imageWidth: null,
          imageHeight: null,
          imageSize: null,
          author: "Test author",
          date: "2026-12-01",
          note: "text",
        },
        {
          placeId: "10",
          sentence: null,
          imageBlob,
          imageMimeType: imageBlob.type,
          imageWidth: 640,
          imageHeight: 400,
          imageSize: imageBlob.size,
          author: "Test photographer",
          date: "2026-12-02",
        },
        {
          placeId: "46",
          sentence: null,
          imageBlob,
          imageMimeType: imageBlob.type,
          imageWidth: 640,
          imageHeight: 400,
          imageSize: imageBlob.size,
          author: "Test contributor",
          date: "2026-12-03",
        },
      ];

      // Text-only sample uses a clearly labelled English test sentence.
      samples[0].sentence = "Test document for interface checking.";
      samples[2].sentence = "Combined test document for interface checking.";

      await withStore("readwrite", async (store) => {
        for (const sample of samples) {
          store.put({
            id: makeId(),
            createdAt: now,
            updatedAt: now,
            ...sample,
          });
        }
      });
    },

    subscribe(placeId, callback) {
      const id = placeIdFromObjectId(placeId);
      if (!listeners.has(id)) {
        listeners.set(id, new Set());
      }
      listeners.get(id).add(callback);
      notify(id);
      return () => {
        const set = listeners.get(id);
        if (!set) {
          return;
        }
        set.delete(callback);
        if (set.size === 0) {
          listeners.delete(id);
        }
      };
    },

    async loadMore() {
      return { documents: [], hasMore: false };
    },

    async create(placeId, payload) {
      const now = new Date().toISOString();
      const record = {
        id: makeId(),
        placeId: placeIdFromObjectId(placeId),
        sentence: payload.sentence,
        imageBlob: payload.imageBlob || null,
        imageMimeType: payload.imageBlob ? payload.imageMimeType : null,
        imageWidth: payload.imageBlob ? payload.imageWidth : null,
        imageHeight: payload.imageBlob ? payload.imageHeight : null,
        imageSize: payload.imageBlob ? payload.imageSize : null,
        author: payload.author,
        date: payload.date,
        createdAt: now,
        updatedAt: now,
      };
      await withStore("readwrite", (store) => requestToPromise(store.put(record)));
      await notify(record.placeId);
      return record;
    },

    async update(placeId, documentId, payload) {
      const existing = await withStore("readonly", (store) =>
        requestToPromise(store.get(documentId))
      );
      if (!existing) {
        throw new Error("The document could not be found.");
      }
      const imageBlob = payload.removeImage
        ? null
        : payload.imageBlob || existing.imageBlob || null;
      const record = {
        ...existing,
        sentence: payload.sentence,
        author: payload.author,
        date: payload.date,
        imageBlob,
        imageMimeType: imageBlob
          ? payload.imageBlob
            ? payload.imageMimeType
            : existing.imageMimeType
          : null,
        imageWidth: imageBlob
          ? payload.imageBlob
            ? payload.imageWidth
            : existing.imageWidth
          : null,
        imageHeight: imageBlob
          ? payload.imageBlob
            ? payload.imageHeight
            : existing.imageHeight
          : null,
        imageSize: imageBlob
          ? payload.imageBlob
            ? payload.imageSize
            : existing.imageSize
          : null,
        updatedAt: new Date().toISOString(),
      };
      await withStore("readwrite", (store) => requestToPromise(store.put(record)));
      await notify(placeIdFromObjectId(placeId));
      return record;
    },

    async remove(placeId, documentId) {
      await withStore("readwrite", (store) => requestToPromise(store.delete(documentId)));
      await notify(placeIdFromObjectId(placeId));
    },

    async fetchPlaceDocuments(placeId) {
      return readPlace(placeIdFromObjectId(placeId));
    },

    async getAllDocuments() {
      const db = await openDb();
      const tx = db.transaction(STORE, "readonly");
      return requestToPromise(tx.objectStore(STORE).getAll());
    },

    pageSize: PAGE_SIZE,
  };
}
