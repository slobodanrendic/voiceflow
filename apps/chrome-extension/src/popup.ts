// ── Settings interface ──────────────────────────────────────────────────────

interface Settings {
  enabled: boolean;
  language: string;
  removeFillWords: boolean;
  autoCapitalization: boolean;
  voiceCommands: boolean;
  autoNumberFormatting: boolean;
  dictationMode: "text" | "terminal";
}

const DEFAULTS: Settings = {
  enabled: true,
  language: "de-DE",
  removeFillWords: true,
  autoCapitalization: true,
  voiceCommands: true,
  autoNumberFormatting: true,
  dictationMode: "text",
};

// ── DOM refs ───────────────────────────────────────────────────────────────

const enabledToggle = document.getElementById("enabled") as HTMLInputElement;
const languageSelect = document.getElementById("language") as HTMLSelectElement;
const fillWordsToggle = document.getElementById("fillWords") as HTMLInputElement;
const capitalizationToggle = document.getElementById("capitalization") as HTMLInputElement;
const voiceCommandsToggle = document.getElementById("voiceCommands") as HTMLInputElement;
const numberFormattingToggle = document.getElementById("numberFormatting") as HTMLInputElement;
const statusDot = document.getElementById("statusDot") as HTMLSpanElement;
const statusText = document.getElementById("statusText") as HTMLSpanElement;
const modeToggle = document.getElementById("modeToggle") as HTMLDivElement;
const openDictationBtn = document.getElementById("openDictation") as HTMLButtonElement;

// ── Load & save settings ───────────────────────────────────────────────────

function loadSettings() {
  chrome.storage.sync.get(DEFAULTS, (items) => {
    const s = items as Settings;
    enabledToggle.checked = s.enabled;
    languageSelect.value = s.language;
    fillWordsToggle.checked = s.removeFillWords;
    capitalizationToggle.checked = s.autoCapitalization;
    voiceCommandsToggle.checked = s.voiceCommands;
    numberFormattingToggle.checked = s.autoNumberFormatting;
    updateEnabledState(s.enabled);
    updateModeUI(s.dictationMode);
  });
}

function saveSettings() {
  const s: Settings = {
    enabled: enabledToggle.checked,
    language: languageSelect.value,
    removeFillWords: fillWordsToggle.checked,
    autoCapitalization: capitalizationToggle.checked,
    voiceCommands: voiceCommandsToggle.checked,
    autoNumberFormatting: numberFormattingToggle.checked,
    dictationMode: getActiveMode(),
  };
  chrome.storage.sync.set(s, () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, { type: "settings-updated" });
      }
    });
  });
}

function updateEnabledState(enabled: boolean) {
  statusDot.className = enabled ? "status-dot status-dot--on" : "status-dot";
  statusText.textContent = enabled ? "Aktiv" : "Deaktiviert";
}

// ── Mode toggle ───────────────────────────────────────────────────────────

function getActiveMode(): "text" | "terminal" {
  const active = modeToggle.querySelector<HTMLButtonElement>(".mode-btn.active");
  return (active?.dataset.mode as "text" | "terminal") ?? "text";
}

function updateModeUI(mode: "text" | "terminal") {
  modeToggle.querySelectorAll<HTMLButtonElement>(".mode-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === mode);
  });
}

modeToggle.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".mode-btn");
  if (!btn || !btn.dataset.mode) return;
  updateModeUI(btn.dataset.mode as "text" | "terminal");
  saveSettings();
});

// ── Dictation window ──────────────────────────────────────────────────────

openDictationBtn.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "open-dictation-window" });
  window.close();
});

// ── Check recording status ─────────────────────────────────────────────────

function checkStatus() {
  chrome.runtime.sendMessage({ type: "get-status" }, (response) => {
    if (response?.isListening) {
      statusDot.className = "status-dot status-dot--recording";
      statusText.textContent = "Aufnahme läuft";
    }
  });
}

// ── Event listeners ────────────────────────────────────────────────────────

enabledToggle.addEventListener("change", () => {
  updateEnabledState(enabledToggle.checked);
  saveSettings();
});
languageSelect.addEventListener("change", saveSettings);
fillWordsToggle.addEventListener("change", saveSettings);
capitalizationToggle.addEventListener("change", saveSettings);
voiceCommandsToggle.addEventListener("change", saveSettings);
numberFormattingToggle.addEventListener("change", saveSettings);

// ── Init ───────────────────────────────────────────────────────────────────

loadSettings();
checkStatus();
