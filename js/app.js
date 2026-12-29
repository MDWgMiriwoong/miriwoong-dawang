import "leaflet/dist/leaflet.css";
import { createAuthController, getFirebaseServices } from "./auth.js";
import { createDocumentEditor } from "./document-editor.js";
import { createDocumentList } from "./documents.js";
import { exportDocuments } from "./export.js";
import { createImageViewer } from "./image-viewer.js";
import { createStreetViewViewer } from "./street-view.js";
import { createAtlasMap } from "./map.js";
import { gamePlacesFromFeatures } from "./be-stay-game.js";
import { createGamesController } from "./games.js";
import { mapGamePlacesFromFeatures } from "./map-game.js";
import { applySettings, createSettingsController, loadSettings } from "./settings.js";
import {
  loadPlaceAudioIndex,
  placeHasAudio,
  renderPlaceAudio,
  stopPlaceAudio,
} from "./place-audio.js";
import {
  SUGGESTED_TAGS,
  assertTags,
  collectUsedTags,
  isValidTag,
  normaliseTag,
  placeMatchesSelectedTags,
  tagsForPlace,
} from "./place-tags.js";
import { friendlyFirebaseError, placeIdFromObjectId } from "./utils.js";
import {
  assertCustomPlace,
  createCustomPlaceId,
  featureFromCustomPlace,
  isCustomPlaceFeature,
} from "./custom-places.js";
import { createFirestoreDocumentService } from "../services/firestore-document-service.js";
import { createLocalDocumentService } from "../services/local-document-service.js";
import {
  createFirestorePlaceMetaService,
  createLocalPlaceMetaService,
  englishNameForPlace,
} from "../services/place-meta-service.js";
import {
  createFirestoreLanguageDirectionsService,
  createLocalLanguageDirectionsService,
} from "../services/language-directions-service.js";
import {
  DIRECTION_KEYS,
  assertDirections,
  emptyDirections,
} from "./language-directions.js";

applySettings(loadSettings());

const els = {
  modeBanner: document.getElementById("mode-banner"),
  searchForm: document.getElementById("search-form"),
  searchInput: document.getElementById("place-search"),
  searchResults: document.getElementById("search-results"),
  presentBtn: document.getElementById("present-btn"),
  signinBtn: document.getElementById("signin-btn"),
  signoutBtn: document.getElementById("signout-btn"),
  exportBtn: document.getElementById("export-btn"),
  sidebar: document.getElementById("sidebar"),
  sidebarClose: document.getElementById("sidebar-close"),
  placeModalBackdrop: document.getElementById("place-modal-backdrop"),
  placeName: document.getElementById("place-name"),
  placeEnglish: document.getElementById("place-english"),
  editEnglishBtn: document.getElementById("edit-english-btn"),
  englishDialog: document.getElementById("english-dialog"),
  englishForm: document.getElementById("english-form"),
  englishInput: document.getElementById("english-input"),
  englishError: document.getElementById("english-error"),
  englishCancel: document.getElementById("english-cancel"),
  placeTags: document.getElementById("place-tags"),
  placeTagsEmpty: document.getElementById("place-tags-empty"),
  editTagsBtn: document.getElementById("edit-tags-btn"),
  tagsDialog: document.getElementById("tags-dialog"),
  tagsForm: document.getElementById("tags-form"),
  tagsCurrent: document.getElementById("tags-current"),
  tagsSuggested: document.getElementById("tags-suggested"),
  tagsInput: document.getElementById("tags-input"),
  tagsAdd: document.getElementById("tags-add"),
  tagsError: document.getElementById("tags-error"),
  tagsCancel: document.getElementById("tags-cancel"),
  tagFilter: document.getElementById("tag-filter"),
  tagFilterBtn: document.getElementById("tag-filter-btn"),
  tagFilterPanel: document.getElementById("tag-filter-panel"),
  tagFilterOptions: document.getElementById("tag-filter-options"),
  tagFilterClear: document.getElementById("tag-filter-clear"),
  editLanguageBtn: document.getElementById("edit-language-btn"),
  addPlaceBtn: document.getElementById("add-place-btn"),
  placePlacingBanner: document.getElementById("place-placing-banner"),
  placeDialog: document.getElementById("place-dialog"),
  placeForm: document.getElementById("place-form"),
  placeDialogTitle: document.getElementById("place-dialog-title"),
  placeNameInput: document.getElementById("place-name-input"),
  placeEnglishInput: document.getElementById("place-english-input"),
  placeExtraInput: document.getElementById("place-extra-input"),
  placeLatInput: document.getElementById("place-lat-input"),
  placeLngInput: document.getElementById("place-lng-input"),
  placeChooseMapBtn: document.getElementById("place-choose-map"),
  placeFormError: document.getElementById("place-form-error"),
  placeFormCancel: document.getElementById("place-form-cancel"),
  editPlaceBtn: document.getElementById("edit-place-btn"),
  deletePlaceBtn: document.getElementById("delete-place-btn"),
  confirmTitle: document.getElementById("confirm-title"),
  confirmMessage: document.getElementById("confirm-message"),
  confirmDelete: document.getElementById("confirm-delete"),
  languageDialog: document.getElementById("language-dialog"),
  languageForm: document.getElementById("language-form"),
  languageError: document.getElementById("language-error"),
  languageCancel: document.getElementById("language-cancel"),
  languageInputs: {
    north: document.getElementById("language-north"),
    south: document.getElementById("language-south"),
    east: document.getElementById("language-east"),
    west: document.getElementById("language-west"),
    upstream: document.getElementById("language-upstream"),
    downstream: document.getElementById("language-downstream"),
  },
  placeExtra: document.getElementById("place-extra"),
  placeAudio: document.getElementById("place-audio"),
  streetViewBtn: document.getElementById("street-view-btn"),
  documentCount: document.getElementById("document-count"),
  sidebarStatus: document.getElementById("sidebar-status"),
  documentList: document.getElementById("document-list"),
  loadMoreBtn: document.getElementById("load-more-btn"),
  addDocumentBtn: document.getElementById("add-document-btn"),
  gamesBtn: document.getElementById("games-btn"),
  gamesScreen: document.getElementById("games-screen"),
  startDialog: document.getElementById("start-dialog"),
  startMapBtn: document.getElementById("start-map-btn"),
  startPlayBtn: document.getElementById("start-play-btn"),
  confirmDialog: document.getElementById("confirm-dialog"),
  confirmCancel: document.getElementById("confirm-cancel"),
  toast: document.getElementById("toast"),
  appMain: document.querySelector(".app-main"),
};

function showToast(message) {
  els.toast.hidden = false;
  els.toast.textContent = message;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3200);
}

async function main() {
  const services = getFirebaseServices();
  const documentService = services
    ? createFirestoreDocumentService(services.db)
    : createLocalDocumentService();
  const placeMetaService = services
    ? createFirestorePlaceMetaService(services.db)
    : createLocalPlaceMetaService();
  const languageDirectionsService = services
    ? createFirestoreLanguageDirectionsService(services.db)
    : createLocalLanguageDirectionsService();

  if (documentService.mode === "local") {
    await documentService.seedTestDocuments();
  }

  let selectedPlaceId = null;
  let unsubscribe = null;
  let latestPayload = { documents: [], totalCount: 0, loadedCount: 0, hasMore: false };
  let pendingDelete = null;
  let presentation = false;
  let englishOverrides = new Map();
  let tagsByPlace = new Map();
  let languageDirections = emptyDirections();
  let selectedFilterTags = [];
  let draftTags = [];
  let atlas = null;
  let placingPlace = false;
  let editingCustomPlaceId = null;
  let pendingPlaceDelete = false;
  let customPlaceDraft = {
    name: "",
    englishName: "",
    extraInfo: "",
    lat: "",
    lng: "",
  };

  function currentEnglishName(feature) {
    return englishNameForPlace(feature, englishOverrides);
  }

  function currentTags(feature) {
    return tagsForPlace(feature.properties.OBJECTID, tagsByPlace);
  }

  function renderEnglishName(feature) {
    const english = currentEnglishName(feature);
    els.placeEnglish.textContent = english;
    els.placeEnglish.hidden = !english;
  }

  function renderPlaceTags(feature) {
    const tags = currentTags(feature);
    const canEdit = placeEditingAllowed() && Boolean(selectedPlaceId);
    els.placeTags.replaceChildren();
    for (const tag of tags) {
      const item = document.createElement("li");
      item.className = "place-tag";
      item.textContent = tag;
      els.placeTags.append(item);
    }
    els.placeTags.hidden = tags.length === 0;
    els.placeTagsEmpty.hidden = !canEdit || tags.length > 0;
    els.editTagsBtn.hidden = !canEdit;
  }

  function updateEnglishEditorUi() {
    const canEdit = placeEditingAllowed() && Boolean(selectedPlaceId);
    els.editEnglishBtn.hidden = !canEdit;
    if (selectedPlaceId && atlas) {
      const feature = atlas.placesById.get(selectedPlaceId);
      if (feature) {
        renderPlaceTags(feature);
      }
    } else {
      els.editTagsBtn.hidden = true;
      els.placeTagsEmpty.hidden = true;
    }
  }

  function applyTagFilter() {
    if (!atlas) {
      return;
    }
    atlas.setPlaceVisibility((placeId) =>
      placeMatchesSelectedTags(tagsForPlace(placeId, tagsByPlace), selectedFilterTags)
    );
    if (selectedPlaceId && !atlas.isPlaceVisible(selectedPlaceId)) {
      closeSidebar();
    }
    if (els.searchInput.value.trim() && !els.searchResults.hidden) {
      els.searchInput.dispatchEvent(new Event("input"));
    }
  }

  function renderTagFilter() {
    const usedTags = collectUsedTags(tagsByPlace);
    selectedFilterTags = selectedFilterTags.filter((tag) => usedTags.includes(tag));
    els.tagFilter.hidden = usedTags.length === 0;
    els.tagFilterOptions.replaceChildren();
    for (const tag of usedTags) {
      const label = document.createElement("label");
      label.className = "tag-filter-option";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = tag;
      input.checked = selectedFilterTags.includes(tag);
      input.addEventListener("change", () => {
        selectedFilterTags = [...els.tagFilterOptions.querySelectorAll("input:checked")].map(
          (box) => box.value
        );
        renderTagFilterButton();
        applyTagFilter();
      });
      const text = document.createElement("span");
      text.textContent = tag;
      label.append(input, text);
      els.tagFilterOptions.append(label);
    }
    renderTagFilterButton();
    applyTagFilter();
  }

  function renderTagFilterButton() {
    const count = selectedFilterTags.length;
    els.tagFilterBtn.textContent = count ? `Tags (${count})` : "Tags";
  }

  function setTagFilterOpen(open) {
    els.tagFilterPanel.hidden = !open;
    els.tagFilterBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function renderDraftTags() {
    els.tagsCurrent.replaceChildren();
    if (!draftTags.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No tags on this place yet.";
      els.tagsCurrent.append(empty);
    }
    for (const tag of draftTags) {
      const chip = document.createElement("span");
      chip.className = "place-tag";
      chip.append(document.createTextNode(tag));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "tag-remove";
      remove.setAttribute("aria-label", `Remove ${tag}`);
      remove.textContent = "×";
      remove.addEventListener("click", () => {
        draftTags = draftTags.filter((item) => item !== tag);
        renderDraftTags();
      });
      chip.append(remove);
      els.tagsCurrent.append(chip);
    }

    els.tagsSuggested.replaceChildren();
    const suggestions = SUGGESTED_TAGS;
    for (const tag of suggestions) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tag-chip";
      button.textContent = tag;
      button.setAttribute("aria-pressed", draftTags.includes(tag) ? "true" : "false");
      button.addEventListener("click", () => {
        if (draftTags.includes(tag)) {
          draftTags = draftTags.filter((item) => item !== tag);
        } else {
          addDraftTag(tag);
        }
        renderDraftTags();
      });
      els.tagsSuggested.append(button);
    }
  }

  function addDraftTag(value) {
    const tag = normaliseTag(value);
    if (!tag) {
      return;
    }
    if (!isValidTag(tag)) {
      els.tagsError.hidden = false;
      els.tagsError.textContent =
        "Tags can use letters, numbers, spaces and hyphens, and must be 40 characters or fewer.";
      return;
    }
    try {
      draftTags = assertTags([...draftTags, tag]);
      els.tagsError.hidden = true;
      els.tagsInput.value = "";
    } catch (error) {
      els.tagsError.hidden = false;
      els.tagsError.textContent = error.message;
    }
  }

  createSettingsController();
  const viewer = createImageViewer();
  const streetView = createStreetViewViewer();
  const editor = createDocumentEditor();
  const documentList = createDocumentList({
    listEl: els.documentList,
    countEl: els.documentCount,
    statusEl: els.sidebarStatus,
    loadMoreBtn: els.loadMoreBtn,
    addBtn: els.addDocumentBtn,
    viewer,
    onEdit: (doc) => {
      editor.openEdit(doc, (payload) => saveDocument(payload));
    },
    onDelete: (doc) => {
      pendingPlaceDelete = false;
      pendingDelete = doc;
      els.confirmTitle.textContent = "Delete document?";
      els.confirmMessage.textContent = "This permanently deletes the document and its photograph.";
      els.confirmDelete.textContent = "Delete";
      els.confirmDialog.showModal();
    },
  });

  const audioIndex = await loadPlaceAudioIndex();
  atlas = await createAtlasMap({
    onPlaceSelected: (placeId) => {
      if (placingPlace) {
        return;
      }
      openPlace(placeId);
    },
    audioPlaceIds: Object.keys(audioIndex),
  });

  const games = createGamesController({
    screenEl: els.gamesScreen,
    openBtn: els.gamesBtn,
    getPlaces: () =>
      gamePlacesFromFeatures(
        atlas.places,
        (feature) => currentEnglishName(feature),
        (feature) => currentTags(feature)
      ),
    getMapPlaces: () =>
      mapGamePlacesFromFeatures(atlas.places, (feature) => currentTags(feature)),
    getRivers: () => atlas.rivers,
    getUsedTags: () => collectUsedTags(tagsByPlace),
    getDirections: () => languageDirections,
    loadPlaceDocuments: (placeId) => documentService.fetchPlaceDocuments(placeId),
    audioIndex,
    atlas,
    onMapGameChange: (active) => {
      if (active) {
        closeSidebar();
        if (placingPlace) {
          stopPlacingPlace({ reopenDialog: false });
        }
      } else {
        closeSidebar();
      }
      els.searchInput.disabled = Boolean(active);
      atlas.invalidate();
    },
    onPlaceOpen: (placeId) => openPlace(placeId),
    onPlaceClose: () => closeSidebar(),
  });

  function closeStartMenu() {
    if (els.startDialog.open) {
      els.startDialog.close();
    }
  }

  els.startMapBtn.addEventListener("click", () => {
    closeStartMenu();
  });
  els.startPlayBtn.addEventListener("click", () => {
    closeStartMenu();
    games.open();
  });
  els.startDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeStartMenu();
  });
  els.startDialog.showModal();
  els.startMapBtn.focus();

  els.placeAudio.addEventListener(
    "play",
    (event) => {
      if (event.target.tagName !== "AUDIO") {
        return;
      }
      for (const audio of els.placeAudio.querySelectorAll("audio")) {
        if (audio !== event.target) {
          audio.pause();
        }
      }
    },
    true
  );

  const auth = createAuthController({
    onChange: (state) => {
      updateAuthUi(state);
      if (selectedPlaceId) {
        documentList.render(latestPayload);
      }
    },
  });

  function applyCustomPlaces(customPlaces) {
    if (!atlas) {
      return;
    }
    atlas.syncCustomPlaces((customPlaces || []).map((place) => featureFromCustomPlace(place)));
    if (selectedPlaceId && !atlas.placesById.get(selectedPlaceId)) {
      closeSidebar();
      return;
    }
    if (selectedPlaceId) {
      const feature = atlas.placesById.get(selectedPlaceId);
      if (feature) {
        els.placeName.textContent = feature.properties.Name || "";
        els.placeExtra.textContent = feature.properties.ExtraInfo || "";
        els.placeExtra.hidden = !feature.properties.ExtraInfo;
        renderEnglishName(feature);
        renderPlaceTags(feature);
        updateCustomPlaceActions(feature);
      }
    }
  }

  placeMetaService.subscribeAll(({ names, tagsByPlace: nextTags, customPlaces, error }) => {
    if (error) {
      showToast(friendlyFirebaseError(error));
      return;
    }
    englishOverrides = names;
    tagsByPlace = nextTags || new Map();
    applyCustomPlaces(customPlaces);
    if (selectedPlaceId && atlas) {
      const feature = atlas.placesById.get(selectedPlaceId);
      if (feature) {
        renderEnglishName(feature);
        renderPlaceTags(feature);
      }
    }
    renderTagFilter();
    if (els.searchInput.value.trim() && !els.searchResults.hidden) {
      els.searchInput.dispatchEvent(new Event("input"));
    }
  });

  languageDirectionsService.subscribe(({ directions, error }) => {
    if (error) {
      languageDirections = emptyDirections();
      atlas?.setLanguageDirections(languageDirections);
      return;
    }
    languageDirections = directions || emptyDirections();
    atlas?.setLanguageDirections(languageDirections);
  });

  function updateAuthUi(state) {
    const canEdit = placeEditingAllowed();
    documentList.setCanEdit(canEdit);
    documentList.setPresentation(presentation);
    els.addDocumentBtn.hidden = !canEdit || !selectedPlaceId;
    els.exportBtn.hidden = !(state.localPrototype || state.isEditor) || presentation;
    els.editLanguageBtn.hidden = !canEdit;
    els.addPlaceBtn.hidden = !canEdit;
    if (!canEdit && placingPlace) {
      stopPlacingPlace({ reopenDialog: false });
    }
    updateEnglishEditorUi();
    if (selectedPlaceId && atlas) {
      updateCustomPlaceActions(atlas.placesById.get(selectedPlaceId));
    } else {
      updateCustomPlaceActions(null);
    }

    if (state.localPrototype) {
      els.modeBanner.hidden = false;
      els.modeBanner.textContent =
        "Local prototype mode: documents stay in this browser only and are not shared.";
      els.signinBtn.hidden = true;
      els.signoutBtn.hidden = true;
    } else {
      els.modeBanner.hidden = !state.user || state.isEditor;
      els.modeBanner.textContent = state.user && !state.isEditor
        ? "Signed in, but this account is not an authorised editor."
        : "";
      els.signinBtn.hidden = Boolean(state.user);
      els.signoutBtn.hidden = !state.user;
    }
  }

  function updateCustomPlaceActions(feature) {
    const canEdit = placeEditingAllowed() && isCustomPlaceFeature(feature);
    els.editPlaceBtn.hidden = !canEdit;
    els.deletePlaceBtn.hidden = !canEdit;
  }

  function readPlaceFormDraft() {
    customPlaceDraft = {
      name: els.placeNameInput.value,
      englishName: els.placeEnglishInput.value,
      extraInfo: els.placeExtraInput.value,
      lat: els.placeLatInput.value,
      lng: els.placeLngInput.value,
    };
  }

  function fillPlaceForm(draft) {
    els.placeNameInput.value = draft.name || "";
    els.placeEnglishInput.value = draft.englishName || "";
    els.placeExtraInput.value = draft.extraInfo || "";
    els.placeLatInput.value = draft.lat === "" || draft.lat == null ? "" : String(draft.lat);
    els.placeLngInput.value = draft.lng === "" || draft.lng == null ? "" : String(draft.lng);
    els.placeFormError.hidden = true;
  }

  function stopPlacingPlace({ reopenDialog = false } = {}) {
    placingPlace = false;
    atlas?.setPlacingPlace(false);
    els.placePlacingBanner.hidden = true;
    if (!reopenDialog) {
      atlas?.clearDraftPlace();
    }
    if (reopenDialog) {
      fillPlaceForm(customPlaceDraft);
      els.placeDialogTitle.textContent = editingCustomPlaceId ? "Edit place" : "Add place";
      els.placeDialog.showModal();
      els.placeNameInput.focus();
    }
  }

  function startPlacingPlace() {
    if (!auth.canEdit() || presentation || games.isMapGameActive()) {
      return;
    }
    placingPlace = true;
    closeSidebar();
    atlas.setPlacingPlace(true);
    els.placePlacingBanner.hidden = false;
    if (customPlaceDraft.lat !== "" && customPlaceDraft.lng !== "") {
      atlas.setDraftPlace(Number(customPlaceDraft.lat), Number(customPlaceDraft.lng));
    }
  }

  function openPlaceDialog({ placeId = null, feature = null } = {}) {
    editingCustomPlaceId = placeId;
    if (feature) {
      customPlaceDraft = {
        name: feature.properties.Name || "",
        englishName: currentEnglishName(feature),
        extraInfo: feature.properties.ExtraInfo || "",
        lat: feature.geometry.coordinates[1],
        lng: feature.geometry.coordinates[0],
      };
    }
    fillPlaceForm(customPlaceDraft);
    els.placeDialogTitle.textContent = placeId ? "Edit place" : "Add place";
    els.placeDialog.showModal();
    els.placeNameInput.focus();
    if (customPlaceDraft.lat !== "" && customPlaceDraft.lng !== "") {
      atlas.setDraftPlace(Number(customPlaceDraft.lat), Number(customPlaceDraft.lng));
    }
  }

  function placeEditingAllowed() {
    return auth.canEdit() && !presentation && !games?.isMapGameActive?.();
  }

  function setPlaceModalOpen(open) {
    const showModal = Boolean(open) && games.isMapGameActive();
    document.body.classList.toggle("place-view-open", showModal);
    els.placeModalBackdrop.hidden = !showModal;
  }

  function closeSidebar() {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
    selectedPlaceId = null;
    els.sidebar.hidden = true;
    els.appMain.classList.remove("sidebar-open");
    setPlaceModalOpen(false);
    atlas.clearSelection();
    documentList.destroy();
    stopPlaceAudio(els.placeAudio);
    els.placeAudio.hidden = true;
    els.placeAudio.replaceChildren();
    els.streetViewBtn.hidden = true;
    streetView.close();
    updateCustomPlaceActions(null);
    atlas.invalidate();
  }

  function openPlace(placeId) {
    const id = placeIdFromObjectId(placeId);
    const feature = atlas.placesById.get(id);
    if (!feature) {
      return;
    }
    if (games.isMapGameActive() && !games.canOpenPlaceView(id)) {
      return;
    }
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
    selectedPlaceId = id;
    viewer.close();
    streetView.close();
    atlas.selectPlace(id, { moveMap: !games.isMapGameActive() });
    els.sidebar.hidden = false;
    if (games.isMapGameActive()) {
      els.appMain.classList.remove("sidebar-open");
      setPlaceModalOpen(true);
    } else {
      els.appMain.classList.add("sidebar-open");
      setPlaceModalOpen(false);
    }
    els.placeName.textContent = feature.properties.Name || "";
    renderEnglishName(feature);
    updateEnglishEditorUi();
    renderPlaceTags(feature);
    updateCustomPlaceActions(feature);
    els.placeExtra.textContent = feature.properties.ExtraInfo || "";
    els.placeExtra.hidden = !feature.properties.ExtraInfo;
    renderPlaceAudio(els.placeAudio, {
      placeId: id,
      placeName: feature.properties.Name || "",
      index: audioIndex,
    });
    els.streetViewBtn.hidden = false;
    documentList.render({ loading: true, documents: [] });
    unsubscribe = documentService.subscribe(id, (payload) => {
      latestPayload = { ...latestPayload, ...payload };
      documentList.render(latestPayload);
      els.addDocumentBtn.hidden = !placeEditingAllowed();
    });
    atlas.invalidate();
  }

  async function saveDocument(payload) {
    if (!selectedPlaceId) {
      throw new Error("Select a place first.");
    }
    try {
      if (payload.mode === "edit") {
        await documentService.update(selectedPlaceId, payload.documentId, payload);
        showToast("Document saved.");
      } else {
        await documentService.create(selectedPlaceId, payload);
        showToast("Document saved.");
      }
    } catch (error) {
      throw new Error(friendlyFirebaseError(error));
    }
  }

  atlas.map.on("click", (event) => {
    if (!placingPlace) {
      return;
    }
    customPlaceDraft = {
      ...customPlaceDraft,
      lat: event.latlng.lat,
      lng: event.latlng.lng,
    };
    atlas.setDraftPlace(event.latlng.lat, event.latlng.lng);
    stopPlacingPlace({ reopenDialog: true });
  });

  els.addPlaceBtn.addEventListener("click", () => {
    if (!auth.canEdit() || presentation) {
      return;
    }
    customPlaceDraft = {
      name: "",
      englishName: "",
      extraInfo: "",
      lat: "",
      lng: "",
    };
    atlas.clearDraftPlace();
    openPlaceDialog();
  });
  els.placeChooseMapBtn.addEventListener("click", () => {
    readPlaceFormDraft();
    els.placeDialog.close();
    startPlacingPlace();
  });
  els.placeFormCancel.addEventListener("click", () => {
    els.placeDialog.close();
    atlas.clearDraftPlace();
    editingCustomPlaceId = null;
  });
  els.placeDialog.addEventListener("cancel", () => {
    atlas.clearDraftPlace();
    editingCustomPlaceId = null;
  });
  els.placeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    readPlaceFormDraft();
    try {
      const values = assertCustomPlace(customPlaceDraft);
      const placeId = editingCustomPlaceId || createCustomPlaceId();
      const saved = await placeMetaService.saveCustomPlace(placeId, values);
      atlas.upsertPlace(featureFromCustomPlace(saved));
      els.placeDialog.close();
      atlas.clearDraftPlace();
      editingCustomPlaceId = null;
      selectedFilterTags = [];
      renderTagFilter();
      showToast("Place saved.");
      openPlace(saved.placeId);
    } catch (error) {
      els.placeFormError.hidden = false;
      els.placeFormError.textContent = friendlyFirebaseError(error);
    }
  });
  els.editPlaceBtn.addEventListener("click", () => {
    if (!selectedPlaceId || !auth.canEdit() || presentation) {
      return;
    }
    const feature = atlas.placesById.get(selectedPlaceId);
    if (!isCustomPlaceFeature(feature)) {
      return;
    }
    openPlaceDialog({ placeId: selectedPlaceId, feature });
  });
  els.deletePlaceBtn.addEventListener("click", () => {
    if (!selectedPlaceId || !auth.canEdit() || presentation) {
      return;
    }
    const feature = atlas.placesById.get(selectedPlaceId);
    if (!isCustomPlaceFeature(feature)) {
      return;
    }
    pendingPlaceDelete = true;
    pendingDelete = null;
    els.confirmTitle.textContent = "Delete place?";
    els.confirmMessage.textContent =
      "This permanently deletes the teacher-added place and its documents.";
    els.confirmDelete.textContent = "Delete";
    els.confirmDialog.showModal();
  });

  els.sidebarClose.addEventListener("click", closeSidebar);
  els.placeModalBackdrop.addEventListener("click", closeSidebar);
  els.streetViewBtn.addEventListener("click", () => {
    if (!selectedPlaceId || !atlas) {
      return;
    }
    const feature = atlas.placesById.get(selectedPlaceId);
    const coordinates = feature?.geometry?.coordinates;
    if (!coordinates) {
      return;
    }
    streetView.open({
      lat: coordinates[1],
      lng: coordinates[0],
      placeName: feature.properties.Name || "",
    });
  });
  els.addDocumentBtn.addEventListener("click", () => {
    editor.openCreate((payload) => saveDocument(payload));
  });
  els.editEnglishBtn.addEventListener("click", () => {
    if (!selectedPlaceId || !auth.canEdit() || presentation) {
      return;
    }
    const feature = atlas.placesById.get(selectedPlaceId);
    els.englishInput.value = feature ? currentEnglishName(feature) : "";
    els.englishError.hidden = true;
    els.englishDialog.showModal();
    els.englishInput.focus();
  });
  els.englishCancel.addEventListener("click", () => {
    els.englishDialog.close();
  });
  els.editTagsBtn.addEventListener("click", () => {
    if (!selectedPlaceId || !auth.canEdit() || presentation) {
      return;
    }
    const feature = atlas.placesById.get(selectedPlaceId);
    draftTags = feature ? [...currentTags(feature)] : [];
    els.tagsInput.value = "";
    els.tagsError.hidden = true;
    renderDraftTags();
    els.tagsDialog.showModal();
    els.tagsInput.focus();
  });
  els.tagsAdd.addEventListener("click", () => {
    addDraftTag(els.tagsInput.value);
    renderDraftTags();
  });
  els.tagsInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addDraftTag(els.tagsInput.value);
      renderDraftTags();
    }
  });
  els.tagsCancel.addEventListener("click", () => {
    els.tagsDialog.close();
  });
  els.tagsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!selectedPlaceId) {
      return;
    }
    if (els.tagsInput.value.trim()) {
      addDraftTag(els.tagsInput.value);
      renderDraftTags();
      if (!els.tagsError.hidden) {
        return;
      }
    }
    try {
      await placeMetaService.saveTags(selectedPlaceId, draftTags);
      els.tagsDialog.close();
      showToast("Tags saved.");
    } catch (error) {
      els.tagsError.hidden = false;
      els.tagsError.textContent = friendlyFirebaseError(error);
    }
  });
  els.tagFilterBtn.addEventListener("click", () => {
    setTagFilterOpen(els.tagFilterPanel.hidden);
  });
  els.tagFilterClear.addEventListener("click", () => {
    selectedFilterTags = [];
    renderTagFilter();
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".tag-filter")) {
      setTagFilterOpen(false);
    }
  });
  els.editLanguageBtn.addEventListener("click", () => {
    if (!auth.canEdit() || presentation) {
      return;
    }
    for (const key of DIRECTION_KEYS) {
      els.languageInputs[key].value = languageDirections[key] || "";
    }
    els.languageError.hidden = true;
    els.languageDialog.showModal();
    els.languageInputs.north.focus();
  });
  els.languageCancel.addEventListener("click", () => {
    els.languageDialog.close();
  });
  els.languageForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const next = {};
    for (const key of DIRECTION_KEYS) {
      next[key] = els.languageInputs[key].value;
    }
    try {
      await languageDirectionsService.save(assertDirections(next));
      els.languageDialog.close();
      showToast("Language saved.");
    } catch (error) {
      els.languageError.hidden = false;
      els.languageError.textContent = friendlyFirebaseError(error);
    }
  });
  els.englishForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!selectedPlaceId) {
      return;
    }
    try {
      await placeMetaService.saveEnglishName(selectedPlaceId, els.englishInput.value);
      els.englishDialog.close();
      showToast("English name saved.");
    } catch (error) {
      els.englishError.hidden = false;
      els.englishError.textContent = friendlyFirebaseError(error);
    }
  });
  els.loadMoreBtn.addEventListener("click", async () => {
    if (!selectedPlaceId || !documentService.loadMore) {
      return;
    }
    await documentService.loadMore(selectedPlaceId, (payload) => {
      latestPayload = { ...latestPayload, ...payload };
      documentList.render(latestPayload);
    });
  });

  function renderSearchResults() {
    const results = atlas.searchPlaces(els.searchInput.value, currentEnglishName, currentTags);
    els.searchResults.replaceChildren();
    if (!results.length) {
      els.searchResults.hidden = true;
      return;
    }
    for (const feature of results) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      const englishName = currentEnglishName(feature);
      const english = englishName ? ` — ${englishName}` : "";
      const recording = placeHasAudio(audioIndex, feature.properties.OBJECTID)
        ? " · recording"
        : "";
      button.textContent = `${feature.properties.Name}${english}${recording}`;
      button.addEventListener("click", () => {
        els.searchInput.value = feature.properties.Name;
        els.searchResults.hidden = true;
        els.searchResults.replaceChildren();
        openPlace(feature.properties.OBJECTID);
      });
      item.append(button);
      els.searchResults.append(item);
    }
    els.searchResults.hidden = false;
  }

  els.searchInput.addEventListener("input", renderSearchResults);
  els.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (els.searchResults.hidden || !els.searchResults.querySelector("button")) {
      renderSearchResults();
    }
    const firstResult = els.searchResults.querySelector("button");
    if (firstResult) {
      firstResult.click();
    }
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".search-form")) {
      els.searchResults.hidden = true;
    }
  });

  els.signinBtn.addEventListener("click", async () => {
    try {
      await auth.signIn();
    } catch (error) {
      showToast(friendlyFirebaseError(error));
    }
  });
  els.signoutBtn.addEventListener("click", () => auth.signOutUser());

  els.presentBtn.addEventListener("click", async () => {
    presentation = !presentation;
    document.body.classList.toggle("presentation", presentation);
    els.presentBtn.textContent = presentation ? "Exit presentation" : "Presentation";
    documentList.setPresentation(presentation);
    updateAuthUi(auth.getState());
    if (selectedPlaceId) {
      documentList.render(latestPayload);
    }
    try {
      if (presentation && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else if (!presentation && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be blocked; presentation styling still applies.
    }
    atlas.invalidate();
  });

  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && presentation) {
      presentation = false;
      document.body.classList.remove("presentation");
      els.presentBtn.textContent = "Presentation";
      updateAuthUi(auth.getState());
      if (selectedPlaceId) {
        documentList.render(latestPayload);
      }
      atlas.invalidate();
    }
  });

  els.exportBtn.addEventListener("click", async () => {
    try {
      showToast("Preparing export…");
      const placeIds = atlas.places.map((feature) => feature.properties.OBJECTID);
      await exportDocuments({
        service: documentService,
        placeEnglishService: placeMetaService,
        languageDirectionsService,
        placeIds,
        onProgress: (message) => showToast(message),
      });
      showToast("Export downloaded.");
    } catch (error) {
      showToast(friendlyFirebaseError(error));
    }
  });

  els.confirmCancel.addEventListener("click", () => {
    pendingDelete = null;
    pendingPlaceDelete = false;
    els.confirmDialog.close();
  });
  els.confirmDelete.addEventListener("click", async () => {
    if (!selectedPlaceId) {
      pendingDelete = null;
      pendingPlaceDelete = false;
      els.confirmDialog.close();
      return;
    }
    try {
      if (pendingPlaceDelete) {
        const documents = await documentService.fetchPlaceDocuments(selectedPlaceId);
        for (const doc of documents) {
          await documentService.remove(selectedPlaceId, doc.id);
        }
        await placeMetaService.deleteCustomPlace(selectedPlaceId);
        atlas.removePlace(selectedPlaceId);
        closeSidebar();
        showToast("Place deleted.");
      } else if (pendingDelete) {
        await documentService.remove(selectedPlaceId, pendingDelete.id);
        showToast("Document deleted.");
      }
    } catch (error) {
      showToast(friendlyFirebaseError(error));
    } finally {
      pendingDelete = null;
      pendingPlaceDelete = false;
      els.confirmDialog.close();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && placingPlace && !document.querySelector("dialog[open]")) {
      const resumeDialog = Boolean(editingCustomPlaceId) || customPlaceDraft.name || customPlaceDraft.lat !== "";
      stopPlacingPlace({ reopenDialog: resumeDialog });
      if (!resumeDialog) {
        atlas.clearDraftPlace();
      }
      return;
    }
    if (event.key === "Escape" && !els.sidebar.hidden && !document.querySelector("dialog[open]")) {
      closeSidebar();
      return;
    }
    if (event.key === "Escape" && games.isOpen() && !document.querySelector("dialog[open]")) {
      games.close();
    }
  });

  window.addEventListener("resize", () => atlas.invalidate());
}

main().catch((error) => {
  console.error(error);
  const banner = document.getElementById("mode-banner");
  banner.hidden = false;
  banner.textContent = error.message || "The atlas could not be started.";
});
