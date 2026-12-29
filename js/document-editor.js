import { processImageFile, revokeUrl } from "./image-processing.js";
import {
  formatBytes,
  todayLocalDate,
  validateDocumentInput,
} from "./utils.js";

export function createDocumentEditor() {
  const dialog = document.getElementById("editor-dialog");
  const form = document.getElementById("editor-form");
  const title = document.getElementById("editor-title");
  const sentenceInput = document.getElementById("sentence-input");
  const editorBody = dialog.querySelector(".document-editor-body");
  const writingArea = sentenceInput.closest(".document-writing");
  const imageInput = document.getElementById("image-input");
  const dropzone = document.getElementById("image-dropzone");
  const dropzoneCopy = document.getElementById("image-dropzone-copy");
  const authorInput = document.getElementById("author-input");
  const dateInput = document.getElementById("date-input");
  const errorEl = document.getElementById("editor-error");
  const progressEl = document.getElementById("image-progress");
  const previewWrap = document.getElementById("image-preview-wrap");
  const previewImg = document.getElementById("image-preview");
  const sizeInfo = document.getElementById("image-size-info");
  const saveBtn = document.getElementById("editor-save");
  const cancelBtn = document.getElementById("editor-cancel");
  const replaceBtn = document.getElementById("replace-image-btn");
  const removeBtn = document.getElementById("remove-image-btn");

  let processing = false;
  let saving = false;
  let previewUrl = null;
  let processed = null;
  let existingImage = null;
  let removeExisting = false;
  let mode = "create";
  let currentDoc = null;
  let onSave = null;
  let dragDepth = 0;

  function setError(message) {
    errorEl.hidden = !message;
    errorEl.textContent = message || "";
  }

  function updateDropzoneCopy() {
    dropzoneCopy.textContent = previewWrap.hidden
      ? "Drop a photograph here, or choose a file from this device."
      : "Drop a photograph here to replace it, or choose a file from this device.";
  }

  function setDragOver(active) {
    dropzone.classList.toggle("is-dragover", active);
  }

  function isFileDrag(event) {
    return Array.from(event.dataTransfer?.types || []).includes("Files");
  }

  function firstDroppedFile(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) {
      return null;
    }
    return (
      files.find((file) => file.type.startsWith("image/")) ||
      files[0]
    );
  }

  function clearPreview() {
    revokeUrl(previewUrl);
    previewUrl = null;
    previewImg.removeAttribute("src");
    previewWrap.hidden = true;
    sizeInfo.textContent = "";
    updateDropzoneCopy();
  }

  function showPreview(blob, infoText) {
    clearPreview();
    previewUrl = URL.createObjectURL(blob);
    previewImg.src = previewUrl;
    previewWrap.hidden = false;
    sizeInfo.textContent = infoText || "";
    updateDropzoneCopy();
  }

  function resetState() {
    processing = false;
    saving = false;
    processed = null;
    existingImage = null;
    removeExisting = false;
    currentDoc = null;
    dragDepth = 0;
    imageInput.value = "";
    progressEl.hidden = true;
    saveBtn.disabled = false;
    setDragOver(false);
    clearPreview();
    setError("");
  }

  async function handleFile(file) {
    if (!file || processing) {
      return;
    }
    processing = true;
    saveBtn.disabled = true;
    progressEl.hidden = false;
    setError("");
    try {
      processed = await processImageFile(file, (message) => {
        progressEl.textContent = message;
      });
      removeExisting = false;
      showPreview(
        processed.blob,
        `Original ${formatBytes(processed.originalSize)} · compressed ${formatBytes(processed.size)} · ${processed.width} × ${processed.height}`
      );
    } catch (error) {
      processed = null;
      setError(error.message);
      if (!existingImage || removeExisting) {
        clearPreview();
      }
    } finally {
      processing = false;
      progressEl.hidden = true;
      saveBtn.disabled = false;
      imageInput.value = "";
    }
  }

  imageInput.addEventListener("change", () => {
    handleFile(imageInput.files?.[0]);
  });
  dialog.addEventListener("dragenter", (event) => {
    if (!isFileDrag(event)) {
      return;
    }
    event.preventDefault();
    dragDepth += 1;
    setDragOver(true);
  });
  dialog.addEventListener("dragover", (event) => {
    if (!isFileDrag(event)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = processing ? "none" : "copy";
  });
  dialog.addEventListener("dragleave", (event) => {
    if (!isFileDrag(event)) {
      return;
    }
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      setDragOver(false);
    }
  });
  dialog.addEventListener("drop", (event) => {
    if (!isFileDrag(event)) {
      return;
    }
    event.preventDefault();
    dragDepth = 0;
    setDragOver(false);
    handleFile(firstDroppedFile(event.dataTransfer?.files));
  });
  replaceBtn.addEventListener("click", () => imageInput.click());
  removeBtn.addEventListener("click", () => {
    processed = null;
    removeExisting = true;
    existingImage = existingImage && mode === "edit" ? existingImage : null;
    clearPreview();
  });
  cancelBtn.addEventListener("click", () => {
    dialog.close();
    resetState();
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    dialog.close();
    resetState();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (processing || saving) {
      return;
    }
    const keepExistingImage = Boolean(existingImage) && !removeExisting && !processed;
    const validation = validateDocumentInput({
      sentence: sentenceInput.value,
      author: authorInput.value,
      date: dateInput.value,
      imageBlob: processed?.blob || null,
      imageMimeType: processed?.mimeType,
      imageWidth: processed?.width,
      imageHeight: processed?.height,
      imageSize: processed?.size,
      keepExistingImage,
    });
    if (!validation.ok) {
      setError(validation.errors.join(" "));
      return;
    }

    saving = true;
    saveBtn.disabled = true;
    setError("");
    try {
      await onSave({
        mode,
        documentId: currentDoc?.id || null,
        sentence: validation.values.sentence,
        author: validation.values.author,
        date: validation.values.date,
        imageBlob: processed?.blob || null,
        imageMimeType: processed?.mimeType || null,
        imageWidth: processed?.width || null,
        imageHeight: processed?.height || null,
        imageSize: processed?.size || null,
        removeImage: removeExisting && !processed,
        keepExistingImage,
      });
      dialog.close();
      resetState();
    } catch (error) {
      setError(error.message || "The document could not be saved.");
    } finally {
      saving = false;
      saveBtn.disabled = false;
    }
  });

  function openWritingDialog() {
    dialog.showModal();
    editorBody.scrollTop = 0;
    sentenceInput.scrollTop = 0;
    writingArea.scrollIntoView({ block: "nearest" });
  }

  return {
    openCreate(saveHandler) {
      resetState();
      mode = "create";
      onSave = saveHandler;
      title.textContent = "Add Document";
      sentenceInput.value = "";
      authorInput.value = "";
      dateInput.value = todayLocalDate();
      openWritingDialog();
    },
    openEdit(doc, saveHandler) {
      resetState();
      mode = "edit";
      currentDoc = doc;
      onSave = saveHandler;
      title.textContent = "Edit Document";
      sentenceInput.value = doc.sentence || "";
      authorInput.value = doc.author || "";
      dateInput.value = doc.date || todayLocalDate();
      if (doc.imageBlob || doc.imageUrl) {
        existingImage = doc;
        const blob = doc.imageBlob;
        if (blob) {
          showPreview(blob, `Existing photograph · ${formatBytes(doc.imageSize)}`);
        } else if (doc.imageUrl) {
          previewUrl = null;
          previewImg.src = doc.imageUrl;
          previewWrap.hidden = false;
          sizeInfo.textContent = `Existing photograph · ${formatBytes(doc.imageSize)}`;
          updateDropzoneCopy();
        }
      }
      openWritingDialog();
    },
  };
}
