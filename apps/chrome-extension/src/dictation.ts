import { processText } from "./textProcessor";

// ── Settings ──────────────────────────────────────────────────────────────

interface Settings {
  language: string;
  removeFillWords: boolean;
  autoCapitalization: boolean;
  voiceCommands: boolean;
  autoNumberFormatting: boolean;
  dictationMode: "text" | "terminal";
  autoPasteDelay: number; // 0 = disabled, otherwise seconds
}

const DEFAULTS: Settings = {
  language: "de-DE",
  removeFillWords: true,
  autoCapitalization: true,
  voiceCommands: true,
  autoNumberFormatting: true,
  dictationMode: "text",
  autoPasteDelay: 0,
};

let settings: Settings = { ...DEFAULTS };

// ── DOM ───────────────────────────────────────────────────────────────────

const micBtn = document.getElementById("micBtn") as HTMLButtonElement;
const statusText = document.getElementById("statusText") as HTMLDivElement;
const copiedFlash = document.getElementById("copiedFlash") as HTMLDivElement;
const langBar = document.getElementById("langBar") as HTMLDivElement;
const historyList = document.getElementById("historyList") as HTMLDivElement;
const sessionPreview = document.getElementById("sessionPreview") as HTMLDivElement;
const autoPasteSelect = document.getElementById("autoPasteDelay") as HTMLSelectElement;
const countdownEl = document.getElementById("countdown") as HTMLDivElement;
const hintText = document.getElementById("hintText") as HTMLDivElement;

// ── State ─────────────────────────────────────────────────────────────────

let isRecording = false;
let recognition: SpeechRecognition | null = null;
let history: { text: string; time: number }[] = [];
let flashTimer: ReturnType<typeof setTimeout> | undefined;
let countdownTimer: ReturnType<typeof setInterval> | undefined;

// Session accumulator
let sessionText = "";

// ── Load settings & history ───────────────────────────────────────────────

function loadSettings() {
  chrome.storage.sync.get(DEFAULTS, (items) => {
    settings = items as Settings;
    updateLangBar();
    applyMode();
    autoPasteSelect.value = String(settings.autoPasteDelay);
  });
}

function applyMode() {
  document.body.classList.toggle("terminal-mode", settings.dictationMode === "terminal");
}

function loadHistory() {
  chrome.storage.local.get({ clipboardHistory: [] }, (items) => {
    history = items.clipboardHistory;
    renderHistory();
  });
}

function saveHistory() {
  chrome.storage.local.set({ clipboardHistory: history });
}

// ── Language bar ──────────────────────────────────────────────────────────

function updateLangBar() {
  langBar.querySelectorAll<HTMLButtonElement>(".lang-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.lang === settings.language);
  });
}

langBar.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".lang-btn");
  if (!btn || !btn.dataset.lang) return;
  settings.language = btn.dataset.lang;
  updateLangBar();
  chrome.storage.sync.set({ language: settings.language });
  if (isRecording) {
    try { recognition?.stop(); } catch { /* will auto-restart in onend */ }
  }
});

// ── Auto-paste delay setting ──────────────────────────────────────────────

autoPasteSelect.addEventListener("change", () => {
  settings.autoPasteDelay = Number(autoPasteSelect.value);
  chrome.storage.sync.set({ autoPasteDelay: settings.autoPasteDelay });
});

// ── Speech Recognition ────────────────────────────────────────────────────

const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

function createRecognition() {
  recognition = new SpeechRecognition();
  recognition!.lang = settings.language;
  recognition!.continuous = true;
  recognition!.interimResults = true;

  recognition!.onresult = (event: SpeechRecognitionEvent) => {
    let finalText = "";
    let interimText = "";

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalText += transcript;
      } else {
        interimText += transcript;
      }
    }

    if (finalText) {
      const isTerminal = settings.dictationMode === "terminal";
      const processed = processText(finalText, settings.language, {
        removeFillWords: settings.removeFillWords,
        autoCapitalization: isTerminal ? false : settings.autoCapitalization,
        voiceCommands: !isTerminal ? settings.voiceCommands : false,
        autoNumberFormatting: isTerminal ? false : settings.autoNumberFormatting,
        autoPunctuation: !isTerminal,
        terminalMode: isTerminal,
      });
      sessionText += (sessionText && processed ? " " : "") + processed;
      updateSessionPreview();
    }

    if (interimText) {
      statusText.textContent = interimText;
    }
  };

  recognition!.onerror = (event: SpeechRecognitionErrorEvent) => {
    if (event.error === "not-allowed") {
      statusText.textContent = "Mikrofon verweigert — bitte erlauben";
      finishRecording();
    } else if (event.error === "audio-capture") {
      statusText.textContent = "Kein Mikrofon gefunden";
      finishRecording();
    } else if (event.error !== "aborted" && event.error !== "no-speech") {
      statusText.textContent = `Fehler: ${event.error}`;
    }
  };

  recognition!.onend = () => {
    if (isRecording) {
      try { createRecognition(); recognition!.start(); } catch { /* ignore */ }
    }
  };
}

function startRecording() {
  if (isRecording) return;
  isRecording = true;
  sessionText = "";
  updateSessionPreview();
  clearCountdown();

  createRecognition();
  try { recognition!.start(); } catch { /* ignore */ }

  micBtn.classList.add("recording");
  statusText.textContent = "Aufnahme läuft…";
  hintText.textContent = "Alt+Y zum Stoppen und Einfügen";
}

function finishRecording() {
  if (!isRecording) return;
  isRecording = false;

  if (recognition) {
    try { recognition.stop(); } catch { /* ignore */ }
    recognition = null;
  }

  micBtn.classList.remove("recording");

  if (sessionText) {
    copyToClipboard(sessionText);
    addToHistory(sessionText);

    if (settings.autoPasteDelay > 0) {
      startCountdown(settings.autoPasteDelay);
    } else {
      statusText.textContent = "Kopiert! Wechsle zum Ziel und drücke Ctrl+V";
    }
  } else {
    statusText.textContent = "Bereit";
  }

  hintText.textContent = "Alt+Y zum Starten";
  sessionText = "";
  updateSessionPreview();
}

function toggleRecording() {
  if (isRecording) {
    finishRecording();
  } else {
    startRecording();
  }
}

// ── Session preview ───────────────────────────────────────────────────────

function updateSessionPreview() {
  if (sessionText) {
    sessionPreview.textContent = sessionText;
    sessionPreview.style.display = "block";
  } else {
    sessionPreview.textContent = "";
    sessionPreview.style.display = "none";
  }
}

// ── Countdown ─────────────────────────────────────────────────────────────

function startCountdown(seconds: number) {
  let remaining = seconds;
  countdownEl.style.display = "block";
  countdownEl.textContent = `Ctrl+V in ${remaining}s — wechsle jetzt zum Ziel-Fenster!`;
  statusText.textContent = "Kopiert! Wechsle jetzt zum Ziel-Fenster...";

  countdownTimer = setInterval(() => {
    remaining--;
    if (remaining <= 0) {
      clearCountdown();
      statusText.textContent = "Fertig — Text ist in der Zwischenablage (Ctrl+V)";
    } else {
      countdownEl.textContent = `Ctrl+V in ${remaining}s — wechsle jetzt zum Ziel-Fenster!`;
    }
  }, 1000);
}

function clearCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = undefined;
  }
  countdownEl.style.display = "none";
}

// ── Clipboard ─────────────────────────────────────────────────────────────

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text).then(() => {
    showFlash();
  });
}

function showFlash() {
  if (flashTimer) clearTimeout(flashTimer);
  copiedFlash.classList.add("visible");
  flashTimer = setTimeout(() => copiedFlash.classList.remove("visible"), 1500);
}

// ── History ───────────────────────────────────────────────────────────────

function addToHistory(text: string) {
  history.unshift({ text, time: Date.now() });
  if (history.length > 10) history = history.slice(0, 10);
  saveHistory();
  renderHistory();
}

function renderHistory() {
  historyList.innerHTML = "";
  for (const entry of history) {
    const el = document.createElement("div");
    el.className = "history-item";
    const timeStr = new Date(entry.time).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    el.innerHTML = `<span>${escapeHtml(entry.text)}</span><span class="time">${timeStr}</span>`;
    el.addEventListener("click", () => {
      navigator.clipboard.writeText(entry.text).then(() => showFlash());
    });
    historyList.appendChild(el);
  }
}

function escapeHtml(s: string): string {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}

// ── UI events ─────────────────────────────────────────────────────────────

micBtn.addEventListener("click", toggleRecording);

// Listen for toggle-recording from background (Alt+Y shortcut)
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "toggle-recording") {
    toggleRecording();
  }
});

// Listen for settings changes
chrome.storage.onChanged.addListener((changes) => {
  if (changes.language) settings.language = changes.language.newValue;
  if (changes.removeFillWords) settings.removeFillWords = changes.removeFillWords.newValue;
  if (changes.autoCapitalization) settings.autoCapitalization = changes.autoCapitalization.newValue;
  if (changes.voiceCommands) settings.voiceCommands = changes.voiceCommands.newValue;
  if (changes.autoNumberFormatting) settings.autoNumberFormatting = changes.autoNumberFormatting.newValue;
  if (changes.dictationMode) {
    settings.dictationMode = changes.dictationMode.newValue;
    applyMode();
  }
  if (changes.autoPasteDelay) {
    settings.autoPasteDelay = changes.autoPasteDelay.newValue;
    autoPasteSelect.value = String(settings.autoPasteDelay);
  }
  updateLangBar();
});

// ── Init ──────────────────────────────────────────────────────────────────

loadSettings();
loadHistory();
