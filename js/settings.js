const STORAGE_KEY = "miriwoong-atlas-settings";

export const DEFAULT_SETTINGS = {
  textScale: 1,
  backgroundOpacity: 1,
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalise(raw) {
  const textScale = Number(raw?.textScale);
  const backgroundOpacity = Number(raw?.backgroundOpacity);
  return {
    textScale: Number.isFinite(textScale) ? clamp(textScale, 0.8, 1.8) : DEFAULT_SETTINGS.textScale,
    backgroundOpacity: Number.isFinite(backgroundOpacity)
      ? clamp(backgroundOpacity, 0, 1)
      : DEFAULT_SETTINGS.backgroundOpacity,
  };
}

export function loadSettings() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? normalise(JSON.parse(stored)) : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  const next = normalise(settings);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private browsing can block storage; the current session still uses the chosen values.
  }
  return next;
}

export function applySettings(settings) {
  const next = normalise(settings);
  const root = document.documentElement;
  root.style.setProperty("--text-scale", String(next.textScale));
  root.style.setProperty("--bg-opacity", String(next.backgroundOpacity));
  return next;
}

function percent(value) {
  return `${Math.round(value * 100)}%`;
}

export function createSettingsController() {
  const dialog = document.getElementById("settings-dialog");
  const openBtn = document.getElementById("settings-btn");
  const textInput = document.getElementById("text-size-input");
  const textValue = document.getElementById("text-size-value");
  const opacityInput = document.getElementById("bg-opacity-input");
  const opacityValue = document.getElementById("bg-opacity-value");
  const resetBtn = document.getElementById("settings-reset");
  const closeBtn = document.getElementById("settings-close");

  let settings = applySettings(loadSettings());

  function syncControls() {
    textInput.value = String(Math.round(settings.textScale * 100));
    opacityInput.value = String(Math.round(settings.backgroundOpacity * 100));
    textValue.textContent = percent(settings.textScale);
    opacityValue.textContent = percent(settings.backgroundOpacity);
    textInput.setAttribute("aria-valuetext", percent(settings.textScale));
    opacityInput.setAttribute("aria-valuetext", percent(settings.backgroundOpacity));
  }

  function update(partial) {
    settings = saveSettings({ ...settings, ...partial });
    applySettings(settings);
    syncControls();
  }

  syncControls();

  openBtn.addEventListener("click", () => {
    syncControls();
    dialog.showModal();
  });
  closeBtn.addEventListener("click", () => dialog.close());
  resetBtn.addEventListener("click", () => update(DEFAULT_SETTINGS));
  textInput.addEventListener("input", () => {
    update({ textScale: Number(textInput.value) / 100 });
  });
  opacityInput.addEventListener("input", () => {
    update({ backgroundOpacity: Number(opacityInput.value) / 100 });
  });

  return {
    getSettings() {
      return { ...settings };
    },
  };
}
