import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import {
  assertDirections,
  emptyDirections,
  normaliseDirections,
} from "../js/language-directions.js";

const LOCAL_DB_NAME = "miriwoong-atlas-language";
const LOCAL_STORE = "directions";
const LOCAL_KEY = "directions";
const FIRESTORE_PATH = ["language", "directions"];

function directionsFromData(data) {
  return data ? normaliseDirections(data) : emptyDirections();
}

export function createFirestoreLanguageDirectionsService(db) {
  const directionsRef = doc(db, ...FIRESTORE_PATH);

  return {
    mode: "firestore",
    maxLength: 80,

    subscribe(callback) {
      return onSnapshot(
        directionsRef,
        (snapshot) => {
          callback({
            directions: snapshot.exists() ? directionsFromData(snapshot.data()) : emptyDirections(),
            error: null,
          });
        },
        (error) => {
          callback({ directions: emptyDirections(), error });
        }
      );
    },

    async save(directions) {
      await setDoc(directionsRef, {
        ...assertDirections(directions),
        updatedAt: serverTimestamp(),
      });
    },

    async fetch() {
      const snapshot = await getDoc(directionsRef);
      return snapshot.exists() ? directionsFromData(snapshot.data()) : emptyDirections();
    },
  };
}

function openLocalDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(LOCAL_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LOCAL_STORE)) {
        db.createObjectStore(LOCAL_STORE);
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

export function createLocalLanguageDirectionsService() {
  const listeners = new Set();

  async function read() {
    const db = await openLocalDb();
    const tx = db.transaction(LOCAL_STORE, "readonly");
    const stored = await requestToPromise(tx.objectStore(LOCAL_STORE).get(LOCAL_KEY));
    return directionsFromData(stored);
  }

  async function notify() {
    const directions = await read();
    for (const callback of listeners) {
      callback({ directions, error: null });
    }
  }

  return {
    mode: "local",
    maxLength: 80,

    subscribe(callback) {
      listeners.add(callback);
      read()
        .then((directions) => callback({ directions, error: null }))
        .catch((error) => callback({ directions: emptyDirections(), error }));
      return () => listeners.delete(callback);
    },

    async save(directions) {
      const db = await openLocalDb();
      const tx = db.transaction(LOCAL_STORE, "readwrite");
      await requestToPromise(
        tx.objectStore(LOCAL_STORE).put(
          {
            ...assertDirections(directions),
            updatedAt: new Date().toISOString(),
          },
          LOCAL_KEY
        )
      );
      await notify();
    },

    async fetch() {
      return read();
    },
  };
}
