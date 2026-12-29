const AUDIO_EXTENSIONS = new Set(["mp3", "wav", "ogg", "m4a", "aac", "webm"]);
const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export function audioFileUrl(fileName) {
  return `${import.meta.env.BASE_URL}audio/${encodeURIComponent(fileName)}`;
}

export function verbAudioFileUrl(fileName) {
  return `${import.meta.env.BASE_URL}audio/forms/${encodeURIComponent(fileName)}`;
}

export function isSafeAudioFile(fileName) {
  if (typeof fileName !== "string" || !FILE_NAME.test(fileName)) {
    return false;
  }
  if (fileName.includes("..") || fileName.includes("/") || fileName.includes("\\")) {
    return false;
  }
  const extension = fileName.split(".").pop()?.toLowerCase();
  return AUDIO_EXTENSIONS.has(extension);
}

export function clipsForPlace(index, placeId) {
  const clips = index?.[String(placeId)];
  return Array.isArray(clips) ? clips : [];
}

export function placeHasAudio(index, placeId) {
  return clipsForPlace(index, placeId).length > 0;
}

export async function loadPlaceAudioIndex() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}audio/places.json`);
    if (!response.ok) {
      return {};
    }
    const data = await response.json();
    return sanitizeAudioIndex(data);
  } catch {
    return {};
  }
}

export function sanitizeAudioIndex(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return {};
  }
  const index = {};
  for (const [placeId, value] of Object.entries(data)) {
    if (!/^\d+$/.test(placeId)) {
      continue;
    }
    const entries = Array.isArray(value) ? value : [value];
    const clips = [];
    for (const entry of entries) {
      const file = typeof entry === "string" ? entry : entry?.file;
      const label = typeof entry === "string" ? "" : String(entry?.label || "").trim();
      if (!isSafeAudioFile(file)) {
        continue;
      }
      clips.push({ file, label });
    }
    if (clips.length) {
      index[placeId] = clips;
    }
  }
  return index;
}

export function renderPlaceAudio(container, { placeId, placeName, index }) {
  stopPlaceAudio(container);
  container.replaceChildren();
  const clips = clipsForPlace(index, placeId);
  if (!clips.length) {
    container.hidden = true;
    return;
  }

  container.hidden = false;
  for (const clip of clips) {
    const block = document.createElement("div");
    block.className = "place-audio-clip";

    if (clip.label) {
      const caption = document.createElement("p");
      caption.className = "place-audio-label";
      caption.textContent = clip.label;
      block.append(caption);
    }

    const audio = document.createElement("audio");
    audio.controls = true;
    audio.preload = "metadata";
    audio.src = audioFileUrl(clip.file);
    const spokenName = placeName ? `Recording of ${placeName}` : "Place recording";
    audio.setAttribute("aria-label", clip.label ? `${spokenName}: ${clip.label}` : spokenName);
    block.append(audio);
    container.append(block);
  }
}

export function stopPlaceAudio(container) {
  if (!container) {
    return;
  }
  for (const audio of container.querySelectorAll("audio")) {
    audio.pause();
  }
}
