import {
  buildBeStayRound,
  firstPlacePhoto,
  normaliseSentence,
  placesWithPhotos,
  sentenceIsCorrect,
} from "./be-stay-game.js";
import { audioFileUrl, clipsForPlace, isSafeAudioFile, verbAudioFileUrl } from "./place-audio.js";
import {
  PLACE_GAMES,
  buildChoiceRound,
  buildMatchRound,
  placeGame,
  placesWithAudio,
} from "./place-games.js";
import { GAMA, buildDirectionRound, hasDirectionPairs } from "./direction-game.js";
import { scatterMatchTiles } from "./match-layout.js";
import { buildMapRound } from "./map-game.js";
import { buildRiverRound, hasRiverPairs } from "./river-game.js";
import { placeMatchesSelectedTags } from "./place-tags.js";
import { GAME_TENSES, GAME_VERBS, gameVerb, loadVerbDatabase, verbForms } from "./verb-data.js";

const DEFAULT_VERB_ID = "be_stay";
const DEFAULT_TENSE = "present";
const DEFAULT_PLACE_SET = "pictures";
const BEST_KEY = "miriwoong-atlas-game-best";
const PLACE_CHEERS = ["Yes! That's the place.", "Great work!", "You got it!", "Well done!"];
const FIRST_TRY_POINTS = 10;
const RETRY_POINTS = 5;
const STREAK_BONUS = 2;
const FIRST_TRY_CHEERS = [
  "Yes! That's the sentence.",
  "Great work!",
  "You got it!",
  "Well done!",
];
const RETRY_CHEERS = ["You got there. Nice work.", "That's it. Good recovery."];
const TRY_AGAIN_LINES = ["Good try. Have another go.", "Nearly. Look and listen again."];

function bestKey(gameId) {
  return gameId && gameId !== "sentence" ? `${BEST_KEY}-${gameId}` : BEST_KEY;
}

function loadBestScore(gameId = "sentence") {
  try {
    const value = Number(localStorage.getItem(bestKey(gameId)));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(value, gameId = "sentence") {
  try {
    localStorage.setItem(bestKey(gameId), String(value));
  } catch {
    // Private browsing can block local storage.
  }
}

function lineFor(list, index) {
  return list[index % list.length];
}

function finishMessage(score, total, newBest, noun = "sentence") {
  if (score === total) {
    return noun === "sentence"
      ? "Brilliant round. Every sentence was right."
      : "Brilliant round. Every answer was right.";
  }
  if (newBest) {
    return "New best score. Play again and see if you can go higher.";
  }
  if (score >= Math.ceil(total * 0.7)) {
    return "Strong round. Play again to beat your best.";
  }
  return "Good practice. Play again and chase a higher score.";
}

function statChip(label, value) {
  const chip = document.createElement("div");
  chip.className = "game-stat";
  const caption = document.createElement("span");
  caption.textContent = label;
  const strong = document.createElement("strong");
  strong.textContent = String(value);
  chip.append(caption, strong);
  return { chip, valueEl: strong };
}

function tileButton(tile) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `game-tile game-tile-${tile.kind}`;
  button.draggable = true;
  button.dataset.tileId = tile.id;
  button.dataset.placeId = tile.placeId || "";
  button.textContent = tile.text;
  button.lang = "mis";
  return button;
}

function optionSelect({ id, label, value, options, onChange }) {
  const wrap = document.createElement("label");
  wrap.className = "game-option";
  wrap.htmlFor = id;
  const caption = document.createElement("span");
  caption.textContent = label;
  const select = document.createElement("select");
  select.id = id;
  for (const option of options) {
    const item = document.createElement("option");
    item.value = option.value;
    item.textContent = option.label;
    item.selected = option.value === value;
    select.append(item);
  }
  select.addEventListener("change", () => onChange(select.value));
  wrap.append(caption, select);
  return wrap;
}

export function createGamesController({
  screenEl,
  openBtn,
  getPlaces,
  getMapPlaces,
  getRivers,
  getUsedTags,
  getDirections,
  loadPlaceDocuments,
  audioIndex = {},
  atlas = null,
  onMapGameChange = null,
  onPlaceOpen = null,
  onPlaceClose = null,
}) {
  const state = {
    open: false,
    view: "menu",
    database: null,
    loadError: "",
    menuError: "",
    photosReady: false,
    photosError: "",
    gameId: null,
    questions: [],
    index: 0,
    score: 0,
    points: 0,
    streak: 0,
    best: loadBestScore(),
    earned: 0,
    firstTry: true,
    newBest: false,
    slots: [null, null],
    checked: false,
    correct: false,
    selectedTileId: null,
    selectedPlaceId: null,
    matchedIds: [],
    missedIds: [],
    selectedPhotoId: null,
    selectedNameId: null,
    selectedMapName: false,
    droppedPlaceId: null,
    selectedTags: [],
    verbId: DEFAULT_VERB_ID,
    tense: DEFAULT_TENSE,
    placeSet: DEFAULT_PLACE_SET,
  };

  const photoBlobs = new Map();
  const photoUrls = new Map();
  const pendingPlacePhotos = new Map();
  let currentAudio = null;
  let photoLoad = null;
  let playView = null;
  let menuView = null;
  let mapDrag = null;
  let mapGhost = null;
  let mapGameHeaderObserver = null;

  function availableTags() {
    const used = getUsedTags ? getUsedTags() : [];
    return [...new Set(used)].sort((a, b) => a.localeCompare(b));
  }

  function taggedPlaces() {
    return getPlaces().filter((place) => placeMatchesSelectedTags(place.tags, state.selectedTags));
  }

  function mapTaggedPlaces() {
    const list = getMapPlaces ? getMapPlaces() : [];
    return list.filter((place) => placeMatchesSelectedTags(place.tags, state.selectedTags));
  }

  function picturedPlaces(list = taggedPlaces()) {
    return placesWithPhotos(
      list,
      [...photoBlobs.entries()].filter(([, blob]) => blob).map(([placeId]) => placeId)
    );
  }

  function places() {
    const tagged = taggedPlaces();
    if (state.placeSet !== "pictures") {
      return tagged;
    }
    return picturedPlaces(tagged);
  }

  function gamePlaces() {
    if (state.gameId === "listen") {
      return placesWithAudio(taggedPlaces(), audioIndex);
    }
    if (state.gameId === "match" || state.gameId === "photo") {
      return picturedPlaces();
    }
    if (state.gameId === "map" || state.gameId === "direction" || state.gameId === "river") {
      return mapTaggedPlaces();
    }
    return places();
  }

  function usesMapBoard() {
    return state.gameId === "map" || usesDirectionBoard();
  }

  function usesDirectionBoard() {
    return state.gameId === "direction" || state.gameId === "river";
  }

  function currentDirections() {
    return getDirections ? getDirections() : {};
  }

  function currentRivers() {
    return getRivers ? getRivers() : null;
  }

  function currentQuestion() {
    return state.questions[state.index] || null;
  }

  function bankTiles() {
    const question = currentQuestion();
    if (!question) {
      return [];
    }
    const used = new Set(state.slots.filter(Boolean).map((tile) => tile.id));
    return question.tiles.filter((tile) => !used.has(tile.id));
  }

  function assembledSentence() {
    return normaliseSentence(state.slots.filter(Boolean).map((tile) => tile.text).join(" "));
  }

  function clearPhotoUrls() {
    for (const url of photoUrls.values()) {
      URL.revokeObjectURL(url);
    }
    photoUrls.clear();
  }

  function stopAudio() {
    if (!currentAudio) {
      return;
    }
    currentAudio.pause();
    currentAudio = null;
  }

  function playUrl(url) {
    stopAudio();
    currentAudio = new Audio(url);
    currentAudio.play().catch(() => {});
  }

  function playPlaceAudio(placeId) {
    const clips = clipsForPlace(audioIndex, placeId);
    if (!clips.length) {
      return;
    }
    playUrl(audioFileUrl(clips[0].file));
  }

  function playVerbAudio(audioFile) {
    if (!isSafeAudioFile(audioFile)) {
      return;
    }
    playUrl(verbAudioFileUrl(audioFile));
  }

  function playTileAudio(tile) {
    if (!tile) {
      return;
    }
    if (tile.kind === "place") {
      playPlaceAudio(tile.placeId);
      return;
    }
    if (tile.kind === "verb") {
      playVerbAudio(tile.audioFile);
    }
  }

  function photoUrlFor(placeId) {
    const id = String(placeId);
    if (photoUrls.has(id)) {
      return photoUrls.get(id);
    }
    const blob = photoBlobs.get(id);
    if (!blob) {
      return null;
    }
    const url = URL.createObjectURL(blob);
    photoUrls.set(id, url);
    return url;
  }

  async function ensurePlacePhoto(placeId) {
    const id = String(placeId);
    if (photoBlobs.has(id) || !loadPlaceDocuments) {
      return;
    }
    if (!pendingPlacePhotos.has(id)) {
      const request = Promise.resolve()
        .then(() => loadPlaceDocuments(id))
        .then((documents) => photoBlobs.set(id, firstPlacePhoto(documents)))
        .finally(() => pendingPlacePhotos.delete(id));
      pendingPlacePhotos.set(id, request);
    }
    await pendingPlacePhotos.get(id);
  }

  async function ensureDatabase() {
    if (state.database || state.loadError) {
      return;
    }
    try {
      state.database = await loadVerbDatabase();
      state.loadError = "";
    } catch (error) {
      state.loadError = error.message || "The verb database could not be loaded.";
    }
  }

  async function ensurePhotos() {
    if (state.photosReady || photoLoad) {
      return photoLoad;
    }
    photoLoad = (async () => {
      state.photosError = "";
      if (!loadPlaceDocuments) {
        state.photosReady = true;
        return;
      }
      const placesToLoad = getPlaces();
      try {
        await Promise.all(placesToLoad.map((place) => ensurePlacePhoto(place.placeId)));
        state.photosReady = true;
      } catch (error) {
        state.photosError = error.message || "The place photographs could not be loaded.";
        state.photosReady = true;
      }
    })();
    try {
      await photoLoad;
    } finally {
      photoLoad = null;
    }
  }

  function resetQuestionPlay({ keepAttempt = false } = {}) {
    state.slots = usesDirectionBoard() ? [null] : [null, null];
    state.checked = false;
    state.correct = false;
    state.selectedTileId = null;
    state.selectedPlaceId = null;
    state.matchedIds = [];
    state.missedIds = [];
    state.selectedPhotoId = null;
    state.selectedNameId = null;
    state.selectedMapName = false;
    state.droppedPlaceId = null;
    state.earned = 0;
    if (!keepAttempt) {
      state.firstTry = true;
    }
    stopAudio();
  }

  function awardCorrect({ firstTry = state.firstTry } = {}) {
    state.score += 1;
    if (firstTry) {
      state.streak += 1;
      state.earned = FIRST_TRY_POINTS + Math.max(0, state.streak - 1) * STREAK_BONUS;
    } else {
      state.earned = RETRY_POINTS;
    }
    state.points += state.earned;
    if (state.points > state.best) {
      state.best = state.points;
      state.newBest = true;
      saveBestScore(state.best, state.gameId || "sentence");
    }
  }

  function startGame() {
    state.best = loadBestScore(state.gameId || "sentence");
    if (state.gameId === "match") {
      state.questions = buildMatchRound({
        places: gamePlaces(),
        emptyMessage: "There are not enough places with pictures for match-up.",
      });
    } else if (state.gameId === "listen" || state.gameId === "photo") {
      state.questions = buildChoiceRound({
        places: gamePlaces(),
        emptyMessage:
          state.gameId === "listen"
            ? "There are not enough places with recordings for the selected options."
            : "There are not enough places with pictures for the selected options.",
      });
    } else if (state.gameId === "map") {
      state.questions = buildMapRound({
        places: gamePlaces(),
        emptyMessage: "There are not enough places for the selected options.",
      });
    } else if (state.gameId === "direction") {
      state.questions = buildDirectionRound({
        places: gamePlaces(),
        directions: currentDirections(),
        emptyMessage: "There are not enough places with a clear north, south, east or west relationship.",
      });
    } else if (state.gameId === "river") {
      state.questions = buildRiverRound({
        places: gamePlaces(),
        rivers: currentRivers(),
        directions: currentDirections(),
        emptyMessage: "There are not enough Ord River places at least 5 km apart.",
      });
    } else {
      const verb = gameVerb(state.verbId);
      const forms = verbForms(state.database, verb.id, state.tense);
      const emptyPlacesMessage =
        state.placeSet === "pictures"
          ? "There are no places with pictures for the selected options."
          : "There are no places with the selected options and a clear English name.";
      state.questions = buildBeStayRound({
        places: places(),
        forms,
        preposition: verb.preposition,
        emptyPlacesMessage,
      });
    }
    state.index = 0;
    state.score = 0;
    state.points = 0;
    state.streak = 0;
    state.newBest = false;
    state.view = "play";
    resetQuestionPlay();
    if (usesMapBoard()) {
      enterMapGame();
    } else {
      leaveMapGame();
    }
    render();
  }

  function placeTileInSlot(tile, slotIndex) {
    if (!tile || state.checked) {
      return;
    }
    const existingIndex = state.slots.findIndex((item) => item?.id === tile.id);
    if (existingIndex !== -1) {
      state.slots[existingIndex] = null;
    }
    const occupant = state.slots[slotIndex];
    state.slots[slotIndex] = tile;
    if (occupant && occupant.id !== tile.id) {
      const empty = state.slots.findIndex((item) => !item);
      if (empty !== -1) {
        state.slots[empty] = occupant;
      }
    }
    state.selectedTileId = null;
    playTileAudio(tile);
    render();
  }

  function returnSlot(slotIndex) {
    if (state.checked) {
      return;
    }
    state.slots[slotIndex] = null;
    render();
  }

  function checkAnswer() {
    const question = currentQuestion();
    if (!question || state.slots.some((slot) => !slot)) {
      return;
    }
    state.checked = true;
    state.correct =
      usesDirectionBoard()
        ? state.slots[0]?.directionKey === question.directionKey
        : sentenceIsCorrect(assembledSentence(), question.placeName, question.verbForm);
    state.earned = 0;
    if (state.correct) {
      awardCorrect();
    } else {
      state.streak = 0;
      state.firstTry = false;
    }
    render();
  }

  function choosePlace(placeId) {
    const question = currentQuestion();
    if (!question || state.checked) {
      return;
    }
    state.selectedPlaceId = placeId;
    state.checked = true;
    state.correct = placeId === question.placeId;
    state.earned = 0;
    if (state.correct) {
      awardCorrect();
      playPlaceAudio(question.placeId);
    } else {
      state.streak = 0;
      state.firstTry = false;
    }
    render();
  }

  function selectMatchPhoto(placeId) {
    if (state.matchedIds.includes(placeId) || state.checked) {
      return;
    }
    state.selectedPhotoId = state.selectedPhotoId === placeId ? null : placeId;
    if (state.selectedPhotoId && state.selectedNameId) {
      resolveMatch();
      return;
    }
    render();
  }

  function selectMatchName(placeId) {
    if (state.matchedIds.includes(placeId) || state.checked) {
      return;
    }
    playPlaceAudio(placeId);
    state.selectedNameId = state.selectedNameId === placeId ? null : placeId;
    if (state.selectedPhotoId && state.selectedNameId) {
      resolveMatch();
      return;
    }
    render();
  }

  function resolveMatch() {
    const question = currentQuestion();
    const photoId = state.selectedPhotoId;
    const nameId = state.selectedNameId;
    state.selectedPhotoId = null;
    state.selectedNameId = null;
    if (!photoId || !nameId || !question) {
      render();
      return;
    }
    if (photoId === nameId) {
      const firstTry = !state.missedIds.includes(photoId);
      state.matchedIds.push(photoId);
      awardCorrect({ firstTry });
      playPlaceAudio(photoId);
      if (state.matchedIds.length === question.pairs.length) {
        state.checked = true;
        state.correct = true;
      }
    } else {
      state.streak = 0;
      state.earned = 0;
      if (!state.missedIds.includes(photoId)) {
        state.missedIds.push(photoId);
      }
      state.correct = false;
    }
    render();
  }

  function goNext() {
    if (state.index >= state.questions.length - 1) {
      state.view = "done";
      stopAudio();
      leaveMapGame();
      render();
      return;
    }
    state.index += 1;
    resetQuestionPlay();
    render();
  }

  function clearMapGhost() {
    if (mapGhost) {
      mapGhost.remove();
      mapGhost = null;
    }
    mapDrag = null;
  }

  function onMapDragOver(event) {
    if (state.gameId !== "map" || state.checked) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "move";
    }
  }

  function onMapDrop(event) {
    if (state.gameId !== "map" || state.checked) {
      return;
    }
    event.preventDefault();
    const point = atlas?.clientPointToContainerPoint?.(event.clientX, event.clientY);
    const placeId = atlas?.nearestPlaceId?.(point);
    if (placeId) {
      placeNameOnMarker(placeId);
    }
  }

  function bindMapDropTarget() {
    const mapEl = atlas?.map?.getContainer?.();
    if (!mapEl || mapEl.dataset.mapGameDrop === "true") {
      return;
    }
    mapEl.dataset.mapGameDrop = "true";
    mapEl.addEventListener("dragover", onMapDragOver, true);
    mapEl.addEventListener("drop", onMapDrop, true);
  }

  function unbindMapDropTarget() {
    const mapEl = atlas?.map?.getContainer?.();
    if (!mapEl || mapEl.dataset.mapGameDrop !== "true") {
      return;
    }
    mapEl.removeEventListener("dragover", onMapDragOver, true);
    mapEl.removeEventListener("drop", onMapDrop, true);
    delete mapEl.dataset.mapGameDrop;
  }

  function syncMapGameTop() {
    const header = document.querySelector(".app-header");
    const top = header ? Math.ceil(header.getBoundingClientRect().bottom) : 0;
    screenEl.style.setProperty("--map-game-top", `${top}px`);
  }

  function mapGameFitPadding() {
    const width = atlas?.map?.getSize?.()?.x || 0;
    return {
      paddingTopLeft: [Math.max(36, Math.round(width / 2) + 36), 36],
      paddingBottomRight: [36, 36],
    };
  }

  function onMapGameResize() {
    if (!usesMapBoard() || state.view !== "play" || !state.open) {
      return;
    }
    syncMapGameTop();
    atlas?.invalidate?.();
    if (usesDirectionBoard()) {
      showDirectionQuestion({ fit: true });
      return;
    }
    showMapQuestion({ fit: true });
  }

  function watchMapGameHeader() {
    const header = document.querySelector(".app-header");
    mapGameHeaderObserver?.disconnect();
    mapGameHeaderObserver = null;
    if (!header || typeof ResizeObserver !== "function") {
      return;
    }
    mapGameHeaderObserver = new ResizeObserver(() => onMapGameResize());
    mapGameHeaderObserver.observe(header);
  }

  function stopWatchingMapGameHeader() {
    mapGameHeaderObserver?.disconnect();
    mapGameHeaderObserver = null;
  }

  function enterMapGame() {
    document.body.classList.add("map-game-open");
    document.body.classList.toggle("direction-game-open", usesDirectionBoard());
    screenEl.classList.add("is-map-game");
    syncMapGameTop();
    atlas?.enterGameMode({
      onMarkerClick: (placeId) => onMapGameMarkerClick(placeId),
    });
    if (state.gameId === "map") {
      bindMapDropTarget();
    }
    window.removeEventListener("resize", onMapGameResize);
    window.addEventListener("resize", onMapGameResize);
    watchMapGameHeader();
    onMapGameChange?.(true);
  }

  function openGamePlace(placeId) {
    if (!placeId) {
      return;
    }
    onPlaceOpen?.(placeId);
  }

  function closeGamePlace() {
    onPlaceClose?.();
  }

  function onMapGameMarkerClick(placeId) {
    if (state.gameId === "map") {
      const nameVisible = Boolean(atlas?.placeNameVisible?.(placeId));
      if (!state.checked && (state.selectedMapName || !nameVisible)) {
        placeNameOnMarker(placeId);
        return;
      }
      openGamePlace(placeId);
      return;
    }
    playPlaceAudio(placeId);
    openGamePlace(placeId);
  }

  function placeWordButton(text, placeId, extraClass) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `game-fixed-word ${extraClass}`;
    button.textContent = text;
    button.addEventListener("click", () => openGamePlace(placeId));
    return button;
  }

  function leaveMapGame() {
    closeGamePlace();
    clearMapGhost();
    document.body.classList.remove("map-game-open", "direction-game-open");
    screenEl.classList.remove("is-map-game");
    screenEl.style.removeProperty("--map-game-top");
    atlas?.invalidate?.();
    if (atlas?.isGameMode?.()) {
      atlas.exitGameMode();
    }
    unbindMapDropTarget();
    window.removeEventListener("resize", onMapGameResize);
    stopWatchingMapGameHeader();
    onMapGameChange?.(false);
  }

  function showMapQuestion({ fit = false } = {}) {
    const question = currentQuestion();
    if (!atlas || !question || state.gameId !== "map" || state.view !== "play") {
      return;
    }
    const highlights = {};
    const placedNames = {};
    const labelledIds = [...question.visibleIds];
    if (state.checked) {
      labelledIds.push(question.placeId);
      placedNames[question.placeId] = question.placeName;
      highlights[question.placeId] = "correct";
      if (!state.correct && state.droppedPlaceId) {
        highlights[state.droppedPlaceId] = "wrong";
      }
    }
    atlas.setGameBoard({
      boardIds: question.board.map((place) => place.placeId),
      labelledIds,
      placedNames,
      highlights,
    });
    if (fit) {
      atlas.fitPlaces(question.board.map((place) => place.placeId), mapGameFitPadding());
    }
  }

  function placeNameOnMarker(placeId) {
    const question = currentQuestion();
    if (!question || state.gameId !== "map" || state.checked || !placeId) {
      return;
    }
    state.selectedMapName = false;
    state.droppedPlaceId = placeId;
    state.checked = true;
    state.correct = placeId === question.placeId;
    state.earned = 0;
    if (state.correct) {
      awardCorrect();
      playPlaceAudio(question.placeId);
    } else {
      state.streak = 0;
      state.firstTry = false;
    }
    render();
  }

  function open() {
    leaveMapGame();
    state.open = true;
    state.view = "menu";
    state.gameId = null;
    state.selectedTags = [];
    state.verbId = DEFAULT_VERB_ID;
    state.tense = DEFAULT_TENSE;
    state.placeSet = DEFAULT_PLACE_SET;
    state.best = loadBestScore("sentence");
    screenEl.hidden = false;
    document.body.classList.add("games-open");
    render();
    Promise.all([ensureDatabase(), ensurePhotos()]).then(() => render());
  }

  function stopMatchLayout() {
    if (playView?.resizeObserver) {
      playView.resizeObserver.disconnect();
      playView.resizeObserver = null;
    }
  }

  function close() {
    state.open = false;
    stopAudio();
    clearPhotoUrls();
    leaveMapGame();
    stopMatchLayout();
    playView = null;
    menuView = null;
    screenEl.hidden = true;
    document.body.classList.remove("games-open");
    screenEl.replaceChildren();
  }

  function menuReady() {
    if (!state.gameId) {
      return true;
    }
    if (state.gameId === "listen") {
      return true;
    }
    if (state.gameId === "map") {
      return mapTaggedPlaces().length >= 2;
    }
    if (state.gameId === "direction") {
      return hasDirectionPairs(mapTaggedPlaces());
    }
    if (state.gameId === "river") {
      return hasRiverPairs(mapTaggedPlaces(), currentRivers());
    }
    if (state.gameId === "match" || state.gameId === "photo") {
      return state.photosReady && !state.photosError;
    }
    const photosNeeded = state.placeSet === "pictures";
    return (
      Boolean(state.database) &&
      !state.loadError &&
      (!photosNeeded || (state.photosReady && !state.photosError))
    );
  }

  function updateMenu() {
    if (!menuView) {
      return;
    }
    if (menuView.startBtn) {
      menuView.startBtn.disabled = !menuReady();
    }
    if (menuView.best) {
      menuView.best.hidden = state.best < 1;
      menuView.best.textContent = state.best > 0 ? `Best score: ${state.best}` : "";
    }
    const photosNeeded =
      !state.gameId ||
      state.gameId === "match" ||
      state.gameId === "photo" ||
      (state.gameId === "sentence" && state.placeSet === "pictures");
    const verbsNeeded = state.gameId === "sentence";
    const loadingText =
      (verbsNeeded && !state.database && !state.loadError) || (photosNeeded && !state.photosReady)
        ? verbsNeeded && !state.database
          ? "Loading verbs…"
          : "Loading photographs…"
        : !state.gameId && !state.photosReady
          ? "Loading photographs…"
          : "";
    if (menuView.loading) {
      menuView.loading.hidden = !loadingText;
      menuView.loading.textContent = loadingText;
    }
    const errorText =
      (verbsNeeded ? state.loadError : "") ||
      state.menuError ||
      (state.gameId === "map" && mapTaggedPlaces().length < 2
        ? "There are not enough places for the selected options."
        : "") ||
      (state.gameId === "direction" && !hasDirectionPairs(mapTaggedPlaces())
        ? "There are not enough places with a clear north, south, east or west relationship."
        : "") ||
      (state.gameId === "river" && !hasRiverPairs(mapTaggedPlaces(), currentRivers())
        ? "There are not enough Ord River places at least 5 km apart."
        : "") ||
      (photosNeeded ? state.photosError : "");
    if (menuView.error) {
      menuView.error.hidden = !errorText;
      menuView.error.textContent = errorText || "";
    }
  }

  function renderPicker() {
    stopMatchLayout();
    playView = null;
    const wrap = document.createElement("div");
    wrap.className = "games-panel games-panel-menu";

    const top = document.createElement("div");
    top.className = "games-top";
    const heading = document.createElement("h2");
    heading.id = "games-title";
    heading.textContent = "Games";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "btn";
    closeBtn.textContent = "Back to map";
    closeBtn.addEventListener("click", close);
    top.append(heading, closeBtn);

    const intro = document.createElement("p");
    intro.className = "game-intro";
    intro.textContent = "Choose a game. Score points, build a streak, and try to beat your best.";

    const grid = document.createElement("div");
    grid.className = "game-picker";
    for (const game of PLACE_GAMES) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "game-card";
      const label = document.createElement("strong");
      label.textContent = game.label;
      const hint = document.createElement("span");
      hint.textContent = game.hint;
      card.append(label, hint);
      card.addEventListener("click", () => {
        state.gameId = game.id;
        state.menuError = "";
        state.best = loadBestScore(game.id);
        menuView = null;
        render();
      });
      grid.append(card);
    }

    const loading = document.createElement("p");
    loading.className = "muted";
    const error = document.createElement("p");
    error.className = "error";

    wrap.append(top, intro, grid, loading, error);
    screenEl.replaceChildren(wrap);
    menuView = { kind: "picker", loading, error };
    updateMenu();
  }

  function renderMenu() {
    if (!state.gameId) {
      renderPicker();
      return;
    }
    stopMatchLayout();
    playView = null;
    const game = placeGame(state.gameId);
    const wrap = document.createElement("div");
    wrap.className = "games-panel games-panel-menu";

    const top = document.createElement("div");
    top.className = "games-top";
    const heading = document.createElement("h2");
    heading.id = "games-title";
    heading.textContent = game.label;
    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "btn";
    backBtn.textContent = "Games";
    backBtn.addEventListener("click", () => {
      state.gameId = null;
      state.menuError = "";
      menuView = null;
      leaveMapGame();
      render();
    });
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "btn";
    closeBtn.textContent = "Back to map";
    closeBtn.addEventListener("click", close);
    top.append(heading, backBtn, closeBtn);

    const intro = document.createElement("p");
    intro.className = "game-intro";
    intro.textContent = game.hint;
    const best = document.createElement("p");
    best.className = "game-best-banner";
    best.hidden = state.best < 1;
    best.textContent = state.best > 0 ? `Best score: ${state.best}` : "";

    const options = document.createElement("div");
    options.className = "game-options";
    if (state.gameId === "sentence") {
      options.append(
        optionSelect({
          id: "game-verb",
          label: "Verb",
          value: state.verbId,
          options: GAME_VERBS.map((verb) => ({ value: verb.id, label: verb.label })),
          onChange: (value) => {
            state.verbId = value;
            state.menuError = "";
            updateMenu();
          },
        }),
        optionSelect({
          id: "game-tense",
          label: "Tense",
          value: state.tense,
          options: GAME_TENSES.map((tense) => ({ value: tense.id, label: tense.label })),
          onChange: (value) => {
            state.tense = value;
            state.menuError = "";
            updateMenu();
          },
        }),
        optionSelect({
          id: "game-places",
          label: "Places",
          value: state.placeSet,
          options: [
            { value: "pictures", label: "Places with pictures" },
            { value: "all", label: "All places" },
          ],
          onChange: (value) => {
            state.placeSet = value;
            state.menuError = "";
            updateMenu();
          },
        })
      );
    }
    options.append(
      optionSelect({
        id: "game-place-type",
        label: "Place type",
        value: state.selectedTags[0] || "",
        options: [{ value: "", label: "Any place type" }].concat(
          availableTags().map((tag) => ({ value: tag, label: tag }))
        ),
        onChange: (value) => {
          state.selectedTags = value ? [value] : [];
          state.menuError = "";
          updateMenu();
        },
      })
    );

    const loading = document.createElement("p");
    loading.className = "muted";
    const error = document.createElement("p");
    error.className = "error";
    const startBtn = document.createElement("button");
    startBtn.type = "button";
    startBtn.className = "btn btn-primary game-start";
    startBtn.textContent = "Start";
    startBtn.addEventListener("click", () => {
      try {
        startGame();
      } catch (err) {
        state.menuError = err.message;
        updateMenu();
      }
    });

    wrap.append(top, intro, best, options, loading, error, startBtn);
    screenEl.replaceChildren(wrap);
    menuView = { kind: "setup", startBtn, loading, error, best };
    updateMenu();
  }

  function enableDrag(tileEl, tile) {
    let dragged = false;
    tileEl.addEventListener("dragstart", (event) => {
      if (state.checked) {
        event.preventDefault();
        return;
      }
      dragged = true;
      event.dataTransfer.setData("text/plain", tile.id);
      event.dataTransfer.effectAllowed = "move";
      tileEl.classList.add("is-dragging");
    });
    tileEl.addEventListener("dragend", () => {
      tileEl.classList.remove("is-dragging");
    });
    tileEl.addEventListener("click", () => {
      if (state.checked || dragged) {
        dragged = false;
        return;
      }
      playTileAudio(tile);
      state.selectedTileId = state.selectedTileId === tile.id ? null : tile.id;
      if (usesDirectionBoard()) {
        updateDirectionPlay({ rebuildBank: false });
        return;
      }
      updatePlay({ rebuildBank: false });
    });
  }

  function enableSlotDrop(slotEl, slotIndex) {
    slotEl.addEventListener("dragover", (event) => {
      if (state.checked) {
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      slotEl.classList.add("is-over");
    });
    slotEl.addEventListener("dragleave", () => {
      slotEl.classList.remove("is-over");
    });
    slotEl.addEventListener("drop", (event) => {
      event.preventDefault();
      slotEl.classList.remove("is-over");
      const tileId = event.dataTransfer.getData("text/plain");
      const question = currentQuestion();
      const tile = question?.tiles.find((item) => item.id === tileId);
      if (tile) {
        placeTileInSlot(tile, slotIndex);
      }
    });
  }

  function renderPlaceCue(question) {
    const cue = document.createElement("div");
    cue.className = "game-place-cue";
    const photoUrl = photoUrlFor(question.placeId);
    const hasAudio = clipsForPlace(audioIndex, question.placeId).length > 0;
    const hearLabel = hasAudio
      ? `Hear ${question.placeName}`
      : question.placeName;

    if (photoUrl) {
      const photoBtn = document.createElement("button");
      photoBtn.type = "button";
      photoBtn.className = "game-photo-btn";
      photoBtn.setAttribute("aria-label", hearLabel);
      const image = document.createElement("img");
      image.src = photoUrl;
      image.alt = question.englishName || question.placeName;
      photoBtn.append(image);
      photoBtn.addEventListener("click", () => playPlaceAudio(question.placeId));
      cue.append(photoBtn);
      return cue;
    }

    const nameBtn = document.createElement("button");
    nameBtn.type = "button";
    nameBtn.className = "game-place-name";
    nameBtn.lang = "mis";
    nameBtn.textContent = question.placeName;
    nameBtn.setAttribute("aria-label", hearLabel);
    nameBtn.addEventListener("click", () => playPlaceAudio(question.placeId));
    cue.append(nameBtn);

    return cue;
  }

  function fillSlot(slot, tile, emptyText = "Drop a word here") {
    slot.classList.toggle("is-filled", Boolean(tile));
    slot.classList.remove("is-over");
    slot.classList.toggle("is-place", tile?.kind === "place");
    slot.classList.toggle("is-verb", tile?.kind === "verb");
    slot.classList.toggle("is-direction", tile?.kind === "direction");
    if (tile) {
      slot.textContent = tile.text;
      slot.lang = "mis";
    } else {
      slot.textContent = emptyText;
      slot.removeAttribute("lang");
    }
  }

  function renderBank() {
    if (!playView) {
      return;
    }
    playView.bank.replaceChildren();
    for (const tile of bankTiles()) {
      const button = tileButton(tile);
      if (state.selectedTileId === tile.id) {
        button.classList.add("is-selected");
      }
      enableDrag(button, tile);
      playView.bank.append(button);
    }
  }

  function renderActions() {
    if (!playView) {
      return;
    }
    playView.actions.replaceChildren();
    const sentenceGame = !state.gameId || state.gameId === "sentence" || usesDirectionBoard();
    if (!state.checked) {
      if (!sentenceGame) {
        return;
      }
      const checkBtn = document.createElement("button");
      checkBtn.type = "button";
      checkBtn.className = "btn btn-primary";
      checkBtn.textContent = "Check sentence";
      checkBtn.disabled = state.slots.some((slot) => !slot);
      checkBtn.addEventListener("click", checkAnswer);
      playView.actions.append(checkBtn);
      return;
    }
    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "btn btn-primary";
    const last = state.index === state.questions.length - 1;
    nextBtn.textContent = last ? "See score" : sentenceGame ? "Next sentence" : state.gameId === "match" ? "Next board" : "Next";
    nextBtn.addEventListener("click", goNext);
    playView.actions.append(nextBtn);
    if (!state.correct && (!state.gameId || state.gameId === "sentence")) {
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "btn";
      retryBtn.textContent = "Have another go";
      retryBtn.addEventListener("click", () => {
        resetQuestionPlay({ keepAttempt: true });
        updatePlay();
      });
      playView.actions.append(retryBtn);
    }
    if (!state.correct && (state.gameId === "listen" || state.gameId === "photo")) {
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "btn";
      retryBtn.textContent = "Have another go";
      retryBtn.addEventListener("click", () => {
        resetQuestionPlay({ keepAttempt: true });
        updateChoicePlay();
        if (state.gameId === "listen") {
          playPlaceAudio(currentQuestion()?.placeId);
        }
      });
      playView.actions.append(retryBtn);
    }
    if (!state.correct && state.gameId === "map") {
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "btn";
      retryBtn.textContent = "Have another go";
      retryBtn.addEventListener("click", () => {
        resetQuestionPlay({ keepAttempt: true });
        updateMapPlay();
        playPlaceAudio(currentQuestion()?.placeId);
      });
      playView.actions.append(retryBtn);
    }
    if (!state.correct && usesDirectionBoard()) {
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "btn";
      retryBtn.textContent = "Have another go";
      retryBtn.addEventListener("click", () => {
        resetQuestionPlay({ keepAttempt: true });
        updateDirectionPlay();
      });
      playView.actions.append(retryBtn);
    }
  }

  function updateBankSelection() {
    if (!playView) {
      return;
    }
    for (const button of playView.bank.querySelectorAll(".game-tile")) {
      button.classList.toggle("is-selected", button.dataset.tileId === state.selectedTileId);
    }
  }

  function updatePlay({ rebuildBank = true } = {}) {
    const question = currentQuestion();
    if (!playView || !question || playView.questionId !== question.id) {
      renderPlay();
      return;
    }
    for (let i = 0; i < 2; i += 1) {
      fillSlot(playView.slots[i], state.slots[i]);
    }
    if (rebuildBank) {
      renderBank();
    } else {
      updateBankSelection();
    }
    if (playView.points) {
      playView.points.textContent = String(state.points);
      playView.streak.textContent = String(state.streak);
      playView.best.textContent = String(state.best);
      playView.progressLabel.textContent = `Sentence ${state.index + 1} of ${state.questions.length}`;
      const doneCount = state.index + (state.checked && state.correct ? 1 : 0);
      playView.progressFill.style.width = `${(doneCount / state.questions.length) * 100}%`;
    }
    playView.panel.classList.toggle("is-celebrating", Boolean(state.checked && state.correct));
    playView.status.className = "game-status";
    playView.status.textContent = "";
    if (state.checked && state.correct) {
      const cheer = state.firstTry
        ? lineFor(FIRST_TRY_CHEERS, state.index)
        : lineFor(RETRY_CHEERS, state.index);
      const streakText = state.streak > 1 ? ` Streak ${state.streak}.` : "";
      playView.status.textContent = `${cheer} +${state.earned} points.${streakText}`;
      playView.status.classList.add("is-correct");
    } else if (state.checked) {
      playView.status.textContent = `${lineFor(TRY_AGAIN_LINES, state.index)} One right answer is ${question.accepted[0]}.`;
      playView.status.classList.add("is-wrong");
    }
    renderActions();
  }

  function updateHud() {
    if (!playView?.points) {
      return;
    }
    playView.points.textContent = String(state.points);
    playView.streak.textContent = String(state.streak);
    playView.best.textContent = String(state.best);
    const total = state.gameId === "match" ? state.questions.length : state.questions.length;
    playView.progressLabel.textContent =
      state.gameId === "match"
        ? `Board ${state.index + 1} of ${state.questions.length}`
        : usesDirectionBoard()
          ? `Sentence ${state.index + 1} of ${state.questions.length}`
          : `Question ${state.index + 1} of ${state.questions.length}`;
    const doneCount = state.index + (state.checked && state.correct ? 1 : 0);
    playView.progressFill.style.width = `${(doneCount / total) * 100}%`;
    playView.panel.classList.toggle("is-celebrating", Boolean(state.checked && state.correct));
  }

  function choiceStatus(question) {
    playView.status.className = "game-status";
    playView.status.textContent = "";
    if (state.checked && state.correct) {
      const cheer = state.firstTry ? lineFor(PLACE_CHEERS, state.index) : lineFor(RETRY_CHEERS, state.index);
      const streakText = state.streak > 1 ? ` Streak ${state.streak}.` : "";
      playView.status.textContent = `${cheer} +${state.earned} points.${streakText}`;
      playView.status.classList.add("is-correct");
    } else if (state.checked) {
      playView.status.textContent = `${lineFor(TRY_AGAIN_LINES, state.index)} The place is ${question.placeName}.`;
      playView.status.classList.add("is-wrong");
    } else if (state.gameId === "match" && state.earned) {
      const streakText = state.streak > 1 ? ` Streak ${state.streak}.` : "";
      playView.status.textContent = `Yes! +${state.earned} points.${streakText}`;
      playView.status.classList.add("is-correct");
    } else if (state.gameId === "match" && state.missedIds.length && !state.selectedPhotoId && !state.selectedNameId) {
      playView.status.textContent = lineFor(TRY_AGAIN_LINES, state.index);
      playView.status.classList.add("is-wrong");
    }
  }

  function updateChoicePlay() {
    const question = currentQuestion();
    if (!playView || !question || playView.questionId !== question.id) {
      renderChoicePlay();
      return;
    }
    updateHud();
    for (const button of playView.choices) {
      const chosen = button.dataset.placeId === state.selectedPlaceId;
      button.classList.toggle("is-selected", chosen);
      button.classList.toggle("is-correct", state.checked && button.dataset.placeId === question.placeId);
      button.classList.toggle("is-wrong", state.checked && chosen && !state.correct);
      button.disabled = state.checked;
    }
    choiceStatus(question);
    renderActions();
  }

  function updateMatchPlay() {
    const question = currentQuestion();
    if (!playView || !question || playView.questionId !== question.id) {
      renderMatchPlay();
      return;
    }
    updateHud();
    for (const button of playView.photos) {
      const id = button.dataset.placeId;
      button.classList.toggle("is-selected", state.selectedPhotoId === id);
      button.classList.toggle("is-matched", state.matchedIds.includes(id));
      button.disabled = state.matchedIds.includes(id);
    }
    for (const button of playView.names) {
      const id = button.dataset.placeId;
      button.classList.toggle("is-selected", state.selectedNameId === id);
      button.classList.toggle("is-matched", state.matchedIds.includes(id));
      button.disabled = state.matchedIds.includes(id);
    }
    choiceStatus(question);
    renderActions();
  }

  function renderPlay() {
    const question = currentQuestion();
    const verb = gameVerb(state.verbId);
    menuView = null;
    const wrap = document.createElement("div");
    wrap.className = "games-panel games-panel-play";

    const top = document.createElement("div");
    top.className = "games-top";
    const heading = document.createElement("h2");
    heading.id = "games-title";
    heading.textContent = verb.label;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "btn";
    closeBtn.textContent = "Back to map";
    closeBtn.addEventListener("click", close);
    top.append(heading, closeBtn);

    const hud = document.createElement("div");
    hud.className = "game-hud";
    const points = statChip("Points", state.points);
    const streak = statChip("Streak", state.streak);
    const best = statChip("Best", state.best);
    hud.append(points.chip, streak.chip, best.chip);

    const progressWrap = document.createElement("div");
    progressWrap.className = "game-progress";
    const progressLabel = document.createElement("p");
    progressLabel.className = "game-progress-label";
    progressLabel.textContent = `Sentence ${state.index + 1} of ${state.questions.length}`;
    const progressTrack = document.createElement("div");
    progressTrack.className = "game-progress-track";
    progressTrack.setAttribute("aria-hidden", "true");
    const progressFill = document.createElement("div");
    progressFill.className = "game-progress-fill";
    progressTrack.append(progressFill);
    progressWrap.append(progressLabel, progressTrack);

    const prompt = document.createElement("p");
    prompt.className = "game-prompt";
    prompt.textContent = question.prompt;

    const help = document.createElement("p");
    help.className = "muted";
    help.textContent = "Drag the words into the sentence. Place then verb, or verb then place, are both right.";

    const sentence = document.createElement("div");
    sentence.className = "game-sentence";
    sentence.setAttribute("aria-label", "Sentence");
    const slots = [];
    for (let i = 0; i < 2; i += 1) {
      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "game-slot";
      slot.dataset.slot = String(i);
      slot.addEventListener("click", () => {
        if (state.checked) {
          return;
        }
        if (state.slots[i]) {
          returnSlot(i);
          return;
        }
        const selected = currentQuestion()?.tiles.find((item) => item.id === state.selectedTileId);
        if (selected) {
          placeTileInSlot(selected, i);
        }
      });
      enableSlotDrop(slot, i);
      sentence.append(slot);
      slots.push(slot);
    }

    const bankLabel = document.createElement("p");
    bankLabel.className = "game-bank-label";
    bankLabel.textContent = "Word bank";
    const bank = document.createElement("div");
    bank.className = "game-bank";

    const status = document.createElement("p");
    status.className = "game-status";
    status.setAttribute("aria-live", "polite");

    const actions = document.createElement("div");
    actions.className = "games-actions";

    wrap.append(
      top,
      hud,
      progressWrap,
      renderPlaceCue(question),
      prompt,
      help,
      sentence,
      bankLabel,
      bank,
      status,
      actions
    );
    screenEl.replaceChildren(wrap);
    playView = {
      questionId: question.id,
      panel: wrap,
      slots,
      bank,
      status,
      actions,
      points: points.valueEl,
      streak: streak.valueEl,
      best: best.valueEl,
      progressLabel,
      progressFill,
    };
    updatePlay();
  }

  function playHeader(title) {
    const top = document.createElement("div");
    top.className = "games-top";
    const heading = document.createElement("h2");
    heading.id = "games-title";
    heading.textContent = title;
    const gamesBtn = document.createElement("button");
    gamesBtn.type = "button";
    gamesBtn.className = "btn";
    gamesBtn.textContent = "Games";
    gamesBtn.addEventListener("click", () => {
      state.view = "menu";
      state.gameId = null;
      stopMatchLayout();
      playView = null;
      stopAudio();
      leaveMapGame();
      render();
    });
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "btn";
    closeBtn.textContent = "Back to map";
    closeBtn.addEventListener("click", close);
    top.append(heading, gamesBtn, closeBtn);
    return top;
  }

  function playHud() {
    const hud = document.createElement("div");
    hud.className = "game-hud";
    const points = statChip("Points", state.points);
    const streak = statChip("Streak", state.streak);
    const best = statChip("Best", state.best);
    hud.append(points.chip, streak.chip, best.chip);
    const progressWrap = document.createElement("div");
    progressWrap.className = "game-progress";
    const progressLabel = document.createElement("p");
    progressLabel.className = "game-progress-label";
    const progressTrack = document.createElement("div");
    progressTrack.className = "game-progress-track";
    progressTrack.setAttribute("aria-hidden", "true");
    const progressFill = document.createElement("div");
    progressFill.className = "game-progress-fill";
    progressTrack.append(progressFill);
    progressWrap.append(progressLabel, progressTrack);
    return { hud, progressWrap, points, streak, best, progressLabel, progressFill };
  }

  function renderChoicePlay() {
    const question = currentQuestion();
    const game = placeGame(state.gameId);
    menuView = null;
    const wrap = document.createElement("div");
    wrap.className = "games-panel games-panel-play";
    const chrome = playHud();
    const prompt = document.createElement("p");
    prompt.className = "game-prompt";
    prompt.textContent = state.gameId === "listen" ? "Which place did you hear?" : "Which place is this?";

    const cue = document.createElement("div");
    cue.className = "game-place-cue";
    if (state.gameId === "photo") {
      const photoUrl = photoUrlFor(question.placeId);
      if (photoUrl) {
        const photoBtn = document.createElement("button");
        photoBtn.type = "button";
        photoBtn.className = "game-photo-btn";
        photoBtn.setAttribute("aria-label", `Photograph of ${question.englishName || "this place"}`);
        const image = document.createElement("img");
        image.src = photoUrl;
        image.alt = "";
        photoBtn.append(image);
        cue.append(photoBtn);
      }
    } else {
      const hearBtn = document.createElement("button");
      hearBtn.type = "button";
      hearBtn.className = "btn btn-primary game-hear";
      hearBtn.textContent = "Hear the place";
      hearBtn.addEventListener("click", () => playPlaceAudio(question.placeId));
      cue.append(hearBtn);
    }

    const choices = document.createElement("div");
    choices.className = "game-choices";
    const choiceButtons = [];
    for (const choice of question.choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "game-tile game-tile-place";
      button.dataset.placeId = choice.placeId;
      button.lang = "mis";
      button.textContent = choice.placeName;
      button.addEventListener("click", () => choosePlace(choice.placeId));
      choices.append(button);
      choiceButtons.push(button);
    }

    const status = document.createElement("p");
    status.className = "game-status";
    status.setAttribute("aria-live", "polite");
    const actions = document.createElement("div");
    actions.className = "games-actions";

    wrap.append(playHeader(game.label), chrome.hud, chrome.progressWrap, cue, prompt, choices, status, actions);
    screenEl.replaceChildren(wrap);
    playView = {
      kind: "choice",
      questionId: question.id,
      panel: wrap,
      choices: choiceButtons,
      status,
      actions,
      points: chrome.points.valueEl,
      streak: chrome.streak.valueEl,
      best: chrome.best.valueEl,
      progressLabel: chrome.progressLabel,
      progressFill: chrome.progressFill,
    };
    updateChoicePlay();
    if (state.gameId === "listen") {
      playPlaceAudio(question.placeId);
    }
  }

  function layoutMatchBoard() {
    const board = playView?.board;
    if (!board || playView.kind !== "match") {
      return;
    }
    const width = board.clientWidth;
    const height = board.clientHeight;
    if (width < 80 || height < 80) {
      return;
    }
    if (
      Math.abs((playView.layoutWidth || 0) - width) < 2 &&
      Math.abs((playView.layoutHeight || 0) - height) < 2 &&
      board.classList.contains("is-laid-out")
    ) {
      return;
    }
    const buttons = [...board.children];
    const positions = scatterMatchTiles({
      width,
      height,
      count: buttons.length,
    });
    buttons.forEach((button, index) => {
      const position = positions[index];
      if (!position) {
        return;
      }
      button.style.width = `${position.width}px`;
      button.style.height = `${position.height}px`;
      button.style.left = `${position.x}px`;
      button.style.top = `${position.y}px`;
    });
    playView.layoutWidth = width;
    playView.layoutHeight = height;
    board.classList.add("is-laid-out");
  }

  function renderMatchPlay() {
    const question = currentQuestion();
    menuView = null;
    stopMatchLayout();
    const wrap = document.createElement("div");
    wrap.className = "games-panel games-panel-play games-panel-match";
    const chrome = playHud();
    const help = document.createElement("p");
    help.className = "muted";
    help.textContent = "Tap a photograph and a place name. You can start with either one.";

    const board = document.createElement("div");
    board.className = "game-match";
    const photoButtons = [];
    const nameButtons = [];
    const pairById = new Map(question.pairs.map((pair) => [pair.placeId, pair]));
    const cards =
      question.cards ||
      [
        ...question.photos.map((placeId) => ({ kind: "photo", placeId })),
        ...question.names.map((placeId) => ({ kind: "name", placeId })),
      ];

    for (const card of cards) {
      const pair = pairById.get(card.placeId);
      if (card.kind === "photo") {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "game-match-photo";
        button.dataset.placeId = card.placeId;
        button.setAttribute("aria-label", `Photograph of ${pair?.englishName || "a place"}`);
        const photoUrl = photoUrlFor(card.placeId);
        if (photoUrl) {
          const image = document.createElement("img");
          image.src = photoUrl;
          image.alt = "";
          button.append(image);
        }
        button.addEventListener("click", () => selectMatchPhoto(card.placeId));
        board.append(button);
        photoButtons.push(button);
        continue;
      }

      const button = document.createElement("button");
      button.type = "button";
      button.className = "game-tile game-tile-place";
      button.dataset.placeId = card.placeId;
      button.lang = "mis";
      button.textContent = pair?.placeName || "";
      button.addEventListener("click", () => selectMatchName(card.placeId));
      board.append(button);
      nameButtons.push(button);
    }
    const status = document.createElement("p");
    status.className = "game-status";
    status.setAttribute("aria-live", "polite");
    const actions = document.createElement("div");
    actions.className = "games-actions";

    wrap.append(playHeader("Match-up"), chrome.hud, chrome.progressWrap, help, board, status, actions);
    screenEl.replaceChildren(wrap);
    playView = {
      kind: "match",
      questionId: question.id,
      panel: wrap,
      board,
      photos: photoButtons,
      names: nameButtons,
      status,
      actions,
      points: chrome.points.valueEl,
      streak: chrome.streak.valueEl,
      best: chrome.best.valueEl,
      progressLabel: chrome.progressLabel,
      progressFill: chrome.progressFill,
      layoutWidth: 0,
      layoutHeight: 0,
      resizeObserver: null,
    };
    updateMatchPlay();
    layoutMatchBoard();
    if (typeof ResizeObserver === "function") {
      playView.resizeObserver = new ResizeObserver(() => layoutMatchBoard());
      playView.resizeObserver.observe(board);
    }
  }

  function enableMapNameDrag(tileEl) {
    tileEl.draggable = true;
    tileEl.addEventListener("dragstart", (event) => {
      if (state.checked) {
        event.preventDefault();
        return;
      }
      event.dataTransfer.setData("text/plain", "map-name");
      event.dataTransfer.effectAllowed = "move";
      tileEl.classList.add("is-dragging");
    });
    tileEl.addEventListener("dragend", () => {
      tileEl.classList.remove("is-dragging");
    });
    const stopWindowDrag = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
    };
    const onPointerMove = (event) => {
      if (!mapDrag || mapDrag.pointerId !== event.pointerId) {
        return;
      }
      const distance = Math.hypot(event.clientX - mapDrag.startX, event.clientY - mapDrag.startY);
      if (!mapDrag.moved && distance < 8) {
        return;
      }
      mapDrag.moved = true;
      tileEl.classList.add("is-dragging");
      if (!mapGhost) {
        mapGhost = tileEl.cloneNode(true);
        mapGhost.classList.add("map-game-ghost");
        mapGhost.classList.remove("is-selected", "is-dragging");
        document.body.append(mapGhost);
      }
      mapGhost.style.left = `${event.clientX}px`;
      mapGhost.style.top = `${event.clientY}px`;
    };
    const onPointerUp = (event) => {
      if (!mapDrag || mapDrag.pointerId !== event.pointerId) {
        return;
      }
      const moved = mapDrag.moved;
      tileEl.classList.remove("is-dragging");
      stopWindowDrag();
      clearMapGhost();
      if (state.checked) {
        return;
      }
      if (!moved) {
        playPlaceAudio(currentQuestion()?.placeId);
        state.selectedMapName = !state.selectedMapName;
        updateMapPlay();
        return;
      }
      const point = atlas?.clientPointToContainerPoint?.(event.clientX, event.clientY);
      const placeId = atlas?.nearestPlaceId?.(point);
      if (placeId) {
        placeNameOnMarker(placeId);
      }
    };
    const onPointerCancel = () => {
      tileEl.classList.remove("is-dragging");
      stopWindowDrag();
      clearMapGhost();
    };
    tileEl.addEventListener("pointerdown", (event) => {
      if (state.checked || (event.pointerType === "mouse" && event.button !== 0)) {
        return;
      }
      if (event.pointerType !== "mouse") {
        event.preventDefault();
      }
      mapDrag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
      };
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerCancel);
    });
  }

  function mapStatus(question) {
    playView.status.className = "game-status";
    playView.status.textContent = "";
    if (state.checked && state.correct) {
      const cheer = state.firstTry ? lineFor(PLACE_CHEERS, state.index) : lineFor(RETRY_CHEERS, state.index);
      const streakText = state.streak > 1 ? ` Streak ${state.streak}.` : "";
      playView.status.textContent = `${cheer} +${state.earned} points.${streakText}`;
      playView.status.classList.add("is-correct");
    } else if (state.checked) {
      playView.status.textContent = `${lineFor(TRY_AGAIN_LINES, state.index)} ${question.placeName} is marked on the map.`;
      playView.status.classList.add("is-wrong");
    } else if (state.selectedMapName) {
      playView.status.textContent = "Now tap the marker where this name belongs.";
    }
  }

  function updateMapPlay() {
    const question = currentQuestion();
    if (!playView || playView.kind !== "map" || !question || playView.questionId !== question.id) {
      renderMapPlay();
      return;
    }
    updateHud();
    if (playView.tile) {
      playView.tile.hidden = state.checked;
      playView.tile.classList.toggle("is-selected", state.selectedMapName && !state.checked);
      playView.tile.disabled = state.checked;
    }
    mapStatus(question);
    renderActions();
    showMapQuestion();
  }

  function renderMapPlay() {
    const question = currentQuestion();
    const game = placeGame(state.gameId);
    closeGamePlace();
    menuView = null;
    const wrap = document.createElement("div");
    wrap.className = "map-game-panel";
    const chrome = playHud();
    chrome.hud.classList.add("map-game-hud");
    chrome.progressWrap.classList.add("map-game-progress");

    const prompt = document.createElement("p");
    prompt.className = "game-prompt";
    prompt.textContent = "Put this name on the map.";

    const help = document.createElement("p");
    help.className = "muted";
    help.textContent = "Drag the name onto a marker, or tap the name and then tap a marker.";

    const cue = document.createElement("div");
    cue.className = "map-game-cue";
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "game-tile game-tile-place map-game-name";
    tile.lang = "mis";
    tile.textContent = question.placeName;
    tile.setAttribute("aria-label", `Place name ${question.placeName}`);
    enableMapNameDrag(tile);
    cue.append(tile);

    if (clipsForPlace(audioIndex, question.placeId).length) {
      const hearBtn = document.createElement("button");
      hearBtn.type = "button";
      hearBtn.className = "btn game-hear";
      hearBtn.textContent = "Hear the place";
      hearBtn.addEventListener("click", () => playPlaceAudio(question.placeId));
      cue.append(hearBtn);
    }

    const status = document.createElement("p");
    status.className = "game-status";
    status.setAttribute("aria-live", "polite");
    const actions = document.createElement("div");
    actions.className = "games-actions";

    wrap.append(playHeader(game.label), chrome.hud, chrome.progressWrap, prompt, help, cue, status, actions);
    screenEl.replaceChildren(wrap);
    playView = {
      kind: "map",
      questionId: question.id,
      panel: wrap,
      tile,
      status,
      actions,
      points: chrome.points.valueEl,
      streak: chrome.streak.valueEl,
      best: chrome.best.valueEl,
      progressLabel: chrome.progressLabel,
      progressFill: chrome.progressFill,
    };
    updateMapPlay();
    showMapQuestion({ fit: true });
    playPlaceAudio(question.placeId);
  }

  function directionTileButton(tile) {
    const button = tileButton(tile);
    button.classList.add("game-tile-direction");
    return button;
  }

  function renderDirectionBank() {
    if (!playView) {
      return;
    }
    playView.bank.replaceChildren();
    for (const tile of bankTiles()) {
      const button = directionTileButton(tile);
      if (state.selectedTileId === tile.id) {
        button.classList.add("is-selected");
      }
      enableDrag(button, tile);
      playView.bank.append(button);
    }
  }

  function showDirectionQuestion({ fit = false } = {}) {
    const question = currentQuestion();
    if (!atlas || !question || !usesDirectionBoard() || state.view !== "play") {
      return;
    }
    const placeIds = [question.main.placeId, question.reference.placeId];
    atlas.setGameBoard({
      boardIds: question.board.map((place) => place.placeId),
      labelledIds: placeIds,
      placedNames: {},
      labelPhotos: Object.fromEntries(placeIds.map((id) => [id, photoUrlFor(id)])),
      highlights: {
        [question.main.placeId]: "main",
        [question.reference.placeId]: "reference",
      },
    });
    if (fit) {
      atlas.fitPlaces(placeIds, mapGameFitPadding());
    }
  }

  function loadDirectionQuestionPhotos(question) {
    for (const { placeId } of [question.main, question.reference]) {
      const id = String(placeId);
      if (photoBlobs.has(id)) {
        continue;
      }
      ensurePlacePhoto(id).then(() => {
        if (photoBlobs.get(id) && state.open && usesDirectionBoard() &&
            state.view === "play" && currentQuestion() === question) {
          showDirectionQuestion();
        }
      }).catch(() => {
        // A missing or unavailable photograph does not interrupt the round.
      });
    }
  }

  function directionStatus(question) {
    playView.status.className = "game-status";
    playView.status.textContent = "";
    if (state.checked && state.correct) {
      const cheer = state.firstTry
        ? lineFor(FIRST_TRY_CHEERS, state.index)
        : lineFor(RETRY_CHEERS, state.index);
      const streakText = state.streak > 1 ? ` Streak ${state.streak}.` : "";
      playView.status.textContent = `${cheer} +${state.earned} points.${streakText}`;
      playView.status.classList.add("is-correct");
    } else if (state.checked) {
      playView.status.textContent = question.sentence;
      playView.status.classList.add("is-wrong");
    }
  }

  function updateDirectionPlay({ rebuildBank = true } = {}) {
    const question = currentQuestion();
    if (!playView || playView.kind !== "direction" || !question || playView.questionId !== question.id) {
      renderDirectionPlay();
      return;
    }
    updateHud();
    fillSlot(playView.slot, state.slots[0], "");
    playView.slot.setAttribute("aria-label", question.prompt);
    if (rebuildBank) {
      renderDirectionBank();
    } else {
      updateBankSelection();
    }
    directionStatus(question);
    renderActions();
    showDirectionQuestion();
  }

  function renderDirectionPlay() {
    const question = currentQuestion();
    const game = placeGame(state.gameId);
    closeGamePlace();
    menuView = null;
    const wrap = document.createElement("div");
    wrap.className = "map-game-panel direction-game-panel";
    const chrome = playHud();
    chrome.hud.classList.add("map-game-hud");
    chrome.progressWrap.classList.add("map-game-progress");

    const prompt = document.createElement("div");
    prompt.className = "game-sentence game-sentence-direction direction-question";
    prompt.lang = "mis";
    prompt.setAttribute("aria-label", question.prompt);

    const gama = document.createElement("span");
    gama.className = "direction-gama";
    gama.textContent = GAMA;

    const questionMain = placeWordButton(
      question.main.placeName,
      question.main.placeId,
      "game-fixed-main"
    );

    const questionReference = placeWordButton(
      question.referenceForm,
      question.reference.placeId,
      "game-fixed-reference"
    );

    const questionMark = document.createElement("span");
    questionMark.className = "direction-qmark";
    questionMark.textContent = "?";

    prompt.append(gama, questionMain, questionReference, questionMark);

    const sentence = document.createElement("div");
    sentence.className = "game-sentence game-sentence-direction";
    sentence.lang = "mis";
    sentence.setAttribute("aria-label", `${question.main.placeName} ${question.referenceForm}`);

    const mainWord = placeWordButton(
      question.main.placeName,
      question.main.placeId,
      "game-fixed-main"
    );

    const slot = document.createElement("button");
    slot.type = "button";
    slot.className = "game-slot";
    slot.dataset.slot = "0";
    slot.setAttribute("aria-label", question.prompt);
    slot.addEventListener("click", () => {
      if (state.checked) {
        return;
      }
      if (state.slots[0]) {
        returnSlot(0);
        return;
      }
      const selected = currentQuestion()?.tiles.find((item) => item.id === state.selectedTileId);
      if (selected) {
        placeTileInSlot(selected, 0);
      }
    });
    enableSlotDrop(slot, 0);

    const referenceWord = placeWordButton(
      question.referenceForm,
      question.reference.placeId,
      "game-fixed-reference"
    );

    sentence.append(mainWord, slot, referenceWord);

    const bank = document.createElement("div");
    bank.className = "game-bank direction-game-bank";

    const status = document.createElement("p");
    status.className = "game-status";
    status.setAttribute("aria-live", "polite");
    const actions = document.createElement("div");
    actions.className = "games-actions";

    wrap.append(playHeader(game.label), chrome.hud, chrome.progressWrap, prompt, sentence, bank, status, actions);
    screenEl.replaceChildren(wrap);
    playView = {
      kind: "direction",
      questionId: question.id,
      panel: wrap,
      slot,
      slots: [slot],
      bank,
      status,
      actions,
      points: chrome.points.valueEl,
      streak: chrome.streak.valueEl,
      best: chrome.best.valueEl,
      progressLabel: chrome.progressLabel,
      progressFill: chrome.progressFill,
    };
    updateDirectionPlay();
    showDirectionQuestion({ fit: true });
    loadDirectionQuestionPhotos(question);
  }

  function renderDone() {
    const wrap = document.createElement("div");
    wrap.className = "games-panel games-panel-done";
    const heading = document.createElement("h2");
    heading.id = "games-title";
    heading.textContent = placeGame(state.gameId || "sentence").label;
    const score = document.createElement("p");
    score.className = "game-final-score";
    score.textContent = `${state.points} points`;
    const total =
      state.gameId === "match"
        ? state.questions.reduce((sum, question) => sum + question.pairs.length, 0)
        : state.questions.length;
    const detail = document.createElement("p");
    detail.className = "game-prompt";
    detail.textContent =
      state.gameId === "sentence" || !state.gameId
        ? `You made ${state.score} of ${total} sentences.`
        : state.gameId === "match"
          ? `You matched ${state.score} of ${total} places.`
          : state.gameId === "map"
            ? `You placed ${state.score} of ${total} names.`
            : usesDirectionBoard()
              ? `You made ${state.score} of ${total} sentences.`
              : `You got ${state.score} of ${total} places.`;
    const best = document.createElement("p");
    best.className = "game-best-banner";
    best.textContent = state.newBest ? `New best score: ${state.best}` : `Best score: ${state.best}`;
    const cheer = document.createElement("p");
    cheer.className = "game-finish-cheer";
    cheer.textContent = finishMessage(
      state.score,
      total,
      state.newBest,
      state.gameId === "sentence" || usesDirectionBoard() || !state.gameId ? "sentence" : "place"
    );
    const actions = document.createElement("div");
    actions.className = "games-actions";
    const again = document.createElement("button");
    again.type = "button";
    again.className = "btn btn-primary";
    again.textContent = "Play again";
    again.addEventListener("click", () => {
      try {
        startGame();
      } catch (error) {
        state.menuError = error.message;
        state.view = "menu";
        render();
      }
    });
    const menu = document.createElement("button");
    menu.type = "button";
    menu.className = "btn";
    menu.textContent = "Games";
    menu.addEventListener("click", () => {
      state.view = "menu";
      state.gameId = null;
      leaveMapGame();
      render();
    });
    const mapBtn = document.createElement("button");
    mapBtn.type = "button";
    mapBtn.className = "btn";
    mapBtn.textContent = "Back to map";
    mapBtn.addEventListener("click", close);
    actions.append(again, menu, mapBtn);
    wrap.append(heading, score, detail, best, cheer, actions);
    stopMatchLayout();
    playView = null;
    menuView = null;
    screenEl.replaceChildren(wrap);
  }

  function render() {
    if (!state.open) {
      return;
    }
    if (state.view === "play") {
      const question = currentQuestion();
      if (state.gameId === "match") {
        if (playView?.kind === "match" && question && playView.questionId === question.id) {
          updateMatchPlay();
          return;
        }
        renderMatchPlay();
        return;
      }
      if (state.gameId === "listen" || state.gameId === "photo") {
        if (playView?.kind === "choice" && question && playView.questionId === question.id) {
          updateChoicePlay();
          return;
        }
        renderChoicePlay();
        return;
      }
      if (state.gameId === "map") {
        if (playView?.kind === "map" && question && playView.questionId === question.id) {
          updateMapPlay();
          return;
        }
        renderMapPlay();
        return;
      }
      if (usesDirectionBoard()) {
        if (playView?.kind === "direction" && question && playView.questionId === question.id) {
          updateDirectionPlay();
          return;
        }
        renderDirectionPlay();
        return;
      }
      if (playView && question && playView.questionId === question.id) {
        updatePlay();
        return;
      }
      renderPlay();
      return;
    }
    if (state.view === "done") {
      renderDone();
      return;
    }
    if (menuView?.kind === "picker" && screenEl.contains(menuView.loading)) {
      updateMenu();
      return;
    }
    if (menuView?.startBtn && screenEl.contains(menuView.startBtn)) {
      updateMenu();
      return;
    }
    renderMenu();
  }

  openBtn.addEventListener("click", open);

  return {
    open,
    close,
    isOpen: () => state.open,
    isMapGameActive: () =>
      state.open && state.view === "play" && (state.gameId === "map" || usesDirectionBoard()),
    canOpenPlaceView: (placeId) => {
      if (!(state.open && state.view === "play" && (state.gameId === "map" || usesDirectionBoard()))) {
        return true;
      }
      if (state.gameId === "map" && !state.checked && !atlas?.placeNameVisible?.(placeId)) {
        return false;
      }
      return true;
    },
  };
}
