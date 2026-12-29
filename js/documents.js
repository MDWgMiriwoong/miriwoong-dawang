import { escapeHtml, timestampToIso } from "./utils.js";
import { revokeUrl } from "./image-processing.js";

export function createDocumentList({
  listEl,
  countEl,
  statusEl,
  loadMoreBtn,
  addBtn,
  viewer,
  onEdit,
  onDelete,
}) {
  const objectUrls = new Set();
  let canEdit = false;
  let presentation = false;

  function clearUrls() {
    for (const url of objectUrls) {
      revokeUrl(url);
    }
    objectUrls.clear();
  }

  function imageUrlFor(doc) {
    if (doc.imageUrl) {
      return doc.imageUrl;
    }
    if (doc.imageBlob) {
      const url = URL.createObjectURL(doc.imageBlob);
      objectUrls.add(url);
      return url;
    }
    return null;
  }

  function render({ documents, totalCount, loadedCount, hasMore, loading, error }) {
    clearUrls();
    listEl.replaceChildren();
    statusEl.hidden = true;
    loadMoreBtn.hidden = !hasMore;

    if (loading) {
      statusEl.hidden = false;
      statusEl.textContent = "Loading documents…";
      countEl.textContent = "";
      return;
    }
    if (error) {
      statusEl.hidden = false;
      statusEl.textContent = error;
      countEl.textContent = "";
      return;
    }

    const loaded = documents.length;
    if (typeof totalCount === "number" && totalCount > loaded) {
      countEl.textContent = `${loaded} of ${totalCount} documents loaded`;
    } else {
      countEl.textContent =
        loaded === 1 ? "1 document" : `${loaded} documents`;
    }

    addBtn.hidden = !canEdit || presentation;

    if (!documents.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No documents have been added for this place.";
      listEl.append(empty);
      return;
    }

    for (const doc of documents) {
      const card = document.createElement("article");
      card.className = "document-card";
      card.dataset.id = doc.id;

      const url = imageUrlFor(doc);
      if (url) {
        const img = document.createElement("img");
        img.src = url;
        img.alt = doc.sentence
          ? `Photograph for document by ${doc.author}`
          : `Photograph by ${doc.author}`;
        img.addEventListener("click", () => viewer.open(url, img.alt));
        card.append(img);
      }

      if (doc.sentence) {
        const sentence = document.createElement("p");
        sentence.className = "sentence";
        sentence.lang = "mis";
        sentence.textContent = doc.sentence;
        card.append(sentence);
      }

      const byline = document.createElement("p");
      byline.className = "byline";
      byline.textContent = `${doc.author} · ${doc.date}`;
      card.append(byline);

      if (canEdit && !presentation) {
        const actions = document.createElement("div");
        actions.className = "card-actions editor-only";
        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "btn";
        editBtn.textContent = "Edit";
        editBtn.addEventListener("click", () => onEdit(doc));
        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "btn btn-danger";
        deleteBtn.textContent = "Delete";
        deleteBtn.addEventListener("click", () => onDelete(doc));
        actions.append(editBtn, deleteBtn);
        card.append(actions);
      }

      listEl.append(card);
    }
  }

  return {
    render,
    setCanEdit(value) {
      canEdit = Boolean(value);
    },
    setPresentation(value) {
      presentation = Boolean(value);
    },
    destroy: clearUrls,
    timestampToIso,
    escapeHtml,
  };
}
