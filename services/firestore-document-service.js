import {
  Bytes,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
} from "firebase/firestore";
import { PAGE_SIZE, friendlyFirebaseError, placeIdFromObjectId } from "../js/utils.js";

function documentsCol(db, placeId) {
  return collection(db, "places", placeIdFromObjectId(placeId), "documents");
}

function bytesToBlob(image, mimeType) {
  if (!image) {
    return null;
  }
  const bytes = typeof image.toUint8Array === "function" ? image.toUint8Array() : image;
  return new Blob([bytes], { type: mimeType || "application/octet-stream" });
}

function fromFirestore(snapshot) {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    placeId: data.placeId,
    sentence: data.sentence ?? null,
    imageBlob: bytesToBlob(data.image, data.imageMimeType),
    imageMimeType: data.imageMimeType ?? null,
    imageWidth: data.imageWidth ?? null,
    imageHeight: data.imageHeight ?? null,
    imageSize: data.imageSize ?? null,
    author: data.author,
    date: data.date,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

async function blobToBytes(blob) {
  return Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer()));
}

export function createFirestoreDocumentService(db) {
  let activeUnsub = null;
  let activePlaceId = null;
  let lastVisible = null;
  let loaded = [];

  function stop() {
    if (activeUnsub) {
      activeUnsub();
      activeUnsub = null;
    }
    activePlaceId = null;
    lastVisible = null;
    loaded = [];
  }

  return {
    mode: "firestore",
    pageSize: PAGE_SIZE,

    subscribe(placeId, callback) {
      stop();
      const id = placeIdFromObjectId(placeId);
      activePlaceId = id;
      const q = query(
        documentsCol(db, id),
        orderBy("date", "desc"),
        orderBy("createdAt", "desc"),
        limit(PAGE_SIZE)
      );

      callback({ documents: [], totalCount: 0, loadedCount: 0, hasMore: false, loading: true });

      activeUnsub = onSnapshot(
        q,
        async (snapshot) => {
          loaded = snapshot.docs.map(fromFirestore);
          lastVisible = snapshot.docs[snapshot.docs.length - 1] || null;
          let totalCount = loaded.length;
          let hasMore = false;
          if (snapshot.docs.length === PAGE_SIZE) {
            try {
              const countSnap = await getCountFromServer(documentsCol(db, id));
              totalCount = countSnap.data().count;
            } catch {
              totalCount = loaded.length;
            }
            hasMore = totalCount > loaded.length;
          }
          callback({
            documents: loaded,
            totalCount,
            loadedCount: loaded.length,
            hasMore,
            loading: false,
          });
        },
        (error) => {
          callback({
            documents: [],
            totalCount: 0,
            loadedCount: 0,
            hasMore: false,
            loading: false,
            error: friendlyFirebaseError(error),
          });
        }
      );

      return stop;
    },

    async loadMore(placeId, callback) {
      if (!lastVisible || placeIdFromObjectId(placeId) !== activePlaceId) {
        return;
      }
      const q = query(
        documentsCol(db, placeId),
        orderBy("date", "desc"),
        orderBy("createdAt", "desc"),
        startAfter(lastVisible),
        limit(PAGE_SIZE)
      );
      const snapshot = await getDocs(q);
      const more = snapshot.docs.map(fromFirestore);
      loaded = loaded.concat(more);
      lastVisible = snapshot.docs[snapshot.docs.length - 1] || lastVisible;
      callback({
        documents: loaded,
        loadedCount: loaded.length,
        hasMore: snapshot.docs.length === PAGE_SIZE,
        loading: false,
      });
    },

    async create(placeId, payload) {
      const id = placeIdFromObjectId(placeId);
      const ref = doc(documentsCol(db, id));
      const image = payload.imageBlob ? await blobToBytes(payload.imageBlob) : null;
      await setDoc(ref, {
        placeId: id,
        sentence: payload.sentence,
        image,
        imageMimeType: image ? payload.imageMimeType : null,
        imageWidth: image ? payload.imageWidth : null,
        imageHeight: image ? payload.imageHeight : null,
        imageSize: image ? payload.imageSize : null,
        author: payload.author,
        date: payload.date,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    },

    async update(placeId, documentId, payload) {
      const id = placeIdFromObjectId(placeId);
      const ref = doc(db, "places", id, "documents", documentId);
      const updates = {
        placeId: id,
        sentence: payload.sentence,
        author: payload.author,
        date: payload.date,
        updatedAt: serverTimestamp(),
      };
      if (payload.removeImage) {
        updates.image = null;
        updates.imageMimeType = null;
        updates.imageWidth = null;
        updates.imageHeight = null;
        updates.imageSize = null;
      } else if (payload.imageBlob) {
        updates.image = await blobToBytes(payload.imageBlob);
        updates.imageMimeType = payload.imageMimeType;
        updates.imageWidth = payload.imageWidth;
        updates.imageHeight = payload.imageHeight;
        updates.imageSize = payload.imageSize;
      }
      await updateDoc(ref, updates);
    },

    async remove(placeId, documentId) {
      const id = placeIdFromObjectId(placeId);
      await deleteDoc(doc(db, "places", id, "documents", documentId));
    },

    async *iterateAllPlaceIds(placeIds) {
      for (const placeId of placeIds) {
        yield placeIdFromObjectId(placeId);
      }
    },

    async fetchPlaceDocuments(placeId) {
      const snapshot = await getDocs(
        query(documentsCol(db, placeId), orderBy("date", "desc"), orderBy("createdAt", "desc"))
      );
      return snapshot.docs.map(fromFirestore);
    },
  };
}
