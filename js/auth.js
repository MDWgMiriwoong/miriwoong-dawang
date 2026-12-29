import { initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { doc, getDoc, getFirestore } from "firebase/firestore";
import {
  firebaseConfig,
  isFirebaseConfigured,
  useFirebaseEmulators,
} from "./firebase-config.js";
import { connectAuthEmulator } from "firebase/auth";
import { connectFirestoreEmulator } from "firebase/firestore";

let app = null;
let auth = null;
let db = null;

export function getFirebaseServices() {
  if (!isFirebaseConfigured()) {
    return null;
  }
  if (!app) {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    if (useFirebaseEmulators) {
      connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
      connectFirestoreEmulator(db, "127.0.0.1", 8080);
    }
  }
  return { app, auth, db };
}

export function createAuthController({ onChange }) {
  const services = getFirebaseServices();
  let state = {
    configured: Boolean(services),
    user: null,
    isEditor: false,
    localPrototype: !services,
  };

  async function refreshEditorStatus(user) {
    if (!services || !user) {
      return false;
    }
    const snap = await getDoc(doc(services.db, "editors", user.uid));
    return snap.exists();
  }

  if (services) {
    onAuthStateChanged(services.auth, async (user) => {
      let isEditor = false;
      try {
        isEditor = await refreshEditorStatus(user);
      } catch {
        isEditor = false;
      }
      state = {
        configured: true,
        user,
        isEditor,
        localPrototype: false,
      };
      onChange(state);
    });
  } else {
    queueMicrotask(() => onChange(state));
  }

  return {
    getState() {
      return state;
    },
    canEdit() {
      return state.localPrototype || state.isEditor;
    },
    async signIn() {
      if (!services) {
        throw new Error("Firebase is not configured. The atlas is running in local prototype mode.");
      }
      const provider = new GoogleAuthProvider();
      await signInWithPopup(services.auth, provider);
    },
    async signOutUser() {
      if (services) {
        await signOut(services.auth);
      }
    },
  };
}
