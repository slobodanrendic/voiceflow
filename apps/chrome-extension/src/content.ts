import { processText } from "./textProcessor";
import type { TextProcessorOptions } from "./textProcessor";

// ── Types ──────────────────────────────────────────────────────────────────

interface Settings {
  enabled: boolean;
  language: string;
  removeFillWords: boolean;
  autoCapitalization: boolean;
  voiceCommands: boolean;
  autoNumberFormatting: boolean;
  dictationMode: "text" | "terminal";
}

const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  language: "de-DE",
  removeFillWords: true,
  autoCapitalization: true,
  voiceCommands: true,
  autoNumberFormatting: true,
  dictationMode: "text",
};

// ── State ──────────────────────────────────────────────────────────────────

let settings: Settings = { ...DEFAULT_SETTINGS };
let recognition: SpeechRecognition | null = null;
let isListening = false;
let activeInput: HTMLElement | null = null;

// Session accumulator: all final text collected during one recording session
let sessionText = "";

// ── Shadow DOM host ────────────────────────────────────────────────────────

const HOST_ID = "voiceflow-host";
let hostEl: HTMLDivElement | null = null;
let shadow: ShadowRoot | null = null;
let micBtn: HTMLButtonElement | null = null;
let overlay: HTMLDivElement | null = null;

function ensureShadowHost(): ShadowRoot {
  if (shadow) return shadow;

  hostEl = document.createElement("div");
  hostEl.id = HOST_ID;
  hostEl.style.cssText = "position:absolute;top:0;left:0;z-index:2147483647;pointer-events:none;";
  document.documentElement.appendChild(hostEl);

  shadow = hostEl.attachShadow({ mode: "closed" });

  const style = document.createElement("style");
  style.textContent = INJECTED_CSS;
  shadow.appendChild(style);

  micBtn = document.createElement("button");
  micBtn.className = "vf-mic";
  micBtn.innerHTML = MIC_SVG;
  micBtn.style.display = "none";
  micBtn.addEventListener("click", toggleRecording);
  shadow.appendChild(micBtn);

  overlay = document.createElement("div");
  overlay.className = "vf-overlay";
  overlay.style.display = "none";
  shadow.appendChild(overlay);

  return shadow;
}

// ── Positioning ────────────────────────────────────────────────────────────

function positionMicButton(el: HTMLElement) {
  if (!micBtn) return;
  const rect = el.getBoundingClientRect();
  micBtn.style.display = "flex";
  micBtn.style.top = `${rect.top + window.scrollY + (rect.height - 28) / 2}px`;
  micBtn.style.left = `${rect.right + window.scrollX + 4}px`;
}

function positionOverlay(el: HTMLElement) {
  if (!overlay) return;
  const rect = el.getBoundingClientRect();
  overlay.style.top = `${rect.top + window.scrollY - 24}px`;
  overlay.style.left = `${rect.left + window.scrollX}px`;
}

function hideMicButton() {
  if (micBtn) micBtn.style.display = "none";
}

function showStatusIndicator(text: string) {
  if (!overlay || !activeInput) return;
  positionOverlay(activeInput);
  overlay.style.display = "block";
  overlay.textContent = text;
}

function hideStatusIndicator() {
  if (overlay) {
    overlay.style.display = "none";
    overlay.textContent = "";
  }
}

// ── Input detection ─────────────────────────────────────────────���──────────

function isTextInput(el: EventTarget | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === "TEXTAREA") return true;
  if (tag === "INPUT") {
    const type = (el as HTMLInputElement).type.toLowerCase();
    return ["text", "search", "url", "email", ""].includes(type);
  }
  if (el.isContentEditable) return true;
  return false;
}

// ── Paste text into focused element ────────────────────────────────────────

function pasteIntoActiveElement(text: string) {
  const el = activeInput || document.activeElement;
  if (!el) return;

  // Try execCommand('insertText') first — works for input, textarea, contentEditable
  if (isTextInput(el)) {
    (el as HTMLElement).focus();
    document.execCommand("insertText", false, text);
    return;
  }

  // Fallback: set value directly for input/textarea
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    el.value = el.value.slice(0, start) + text + el.value.slice(end);
    el.selectionStart = el.selectionEnd = start + text.length;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

// ── Speech recognition ──────────────────────────────────────────────���──────

function getSpeechRecognition(): SpeechRecognition | null {
  const Ctor =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition;
  if (!Ctor) return null;
  return new Ctor();
}

function getProcessingOpts(): Partial<TextProcessorOptions> {
  const isTerminal = settings.dictationMode === "terminal";
  return {
    removeFillWords: settings.removeFillWords,
    autoCapitalization: isTerminal ? false : settings.autoCapitalization,
    voiceCommands: !isTerminal ? settings.voiceCommands : false,
    autoNumberFormatting: isTerminal ? false : settings.autoNumberFormatting,
    autoPunctuation: !isTerminal,
    terminalMode: isTerminal,
  };
}

function startRecording() {
  if (isListening || !activeInput) return;

  const rec = getSpeechRecognition();
  if (!rec) {
    showStatusIndicator("Speech API nicht verfügbar");
    setTimeout(hideStatusIndicator, 2000);
    return;
  }

  recognition = rec;
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  rec.lang = settings.language;

  // Reset session accumulator
  sessionText = "";

  rec.onresult = (event: SpeechRecognitionEvent) => {
    let interim = "";
    let finalChunk = "";

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (result.isFinal) {
        finalChunk += result[0].transcript;
      } else {
        interim += result[0].transcript;
      }
    }

    // Final text → process and accumulate
    if (finalChunk) {
      const processed = processText(finalChunk, settings.language, getProcessingOpts());
      sessionText += (sessionText && processed ? " " : "") + processed;
      showStatusIndicator(sessionText);
    }

    // Show interim as overlay
    if (interim) {
      const preview = sessionText ? sessionText + " " + interim : interim;
      showStatusIndicator(preview);
    }
  };

  rec.onerror = (event: SpeechRecognitionErrorEvent) => {
    if (event.error === "no-speech" || event.error === "aborted") return;
    showStatusIndicator(`Fehler: ${event.error}`);
    setTimeout(hideStatusIndicator, 2000);
  };

  rec.onend = () => {
    if (isListening) {
      try {
        rec.start();
      } catch {
        finishRecording();
      }
    }
  };

  try {
    rec.start();
    isListening = true;
    updateMicState();
    showStatusIndicator("Höre zu...");
  } catch {
    showStatusIndicator("Konnte Aufnahme nicht starten");
    setTimeout(hideStatusIndicator, 2000);
  }
}

function finishRecording() {
  isListening = false;
  if (recognition) {
    try { recognition.abort(); } catch { /* ignore */ }
    recognition = null;
  }

  hideStatusIndicator();
  updateMicState();

  if (!sessionText) return;

  // 1. Copy accumulated text to clipboard
  navigator.clipboard.writeText(sessionText).catch(() => { /* ignore */ });

  // 2. Paste into the active text field
  pasteIntoActiveElement(sessionText);

  sessionText = "";
}

function toggleRecording() {
  if (isListening) {
    finishRecording();
  } else {
    startRecording();
  }
}

function updateMicState() {
  if (!micBtn) return;
  micBtn.classList.toggle("vf-mic--active", isListening);
}

// ── Event listeners ────────────────────────────────────────────────────────

function onFocusIn(e: FocusEvent) {
  if (!settings.enabled) return;
  if (!isTextInput(e.target)) return;

  ensureShadowHost();
  activeInput = e.target;
  positionMicButton(activeInput);
}

function onFocusOut() {
  setTimeout(() => {
    if (!isListening) {
      hideMicButton();
      activeInput = null;
    }
  }, 200);
}

document.addEventListener("focusin", onFocusIn, true);
document.addEventListener("focusout", onFocusOut, true);

window.addEventListener("scroll", () => {
  if (activeInput) positionMicButton(activeInput);
}, { passive: true });
window.addEventListener("resize", () => {
  if (activeInput) positionMicButton(activeInput);
}, { passive: true });

// ── Chrome messaging ───────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "toggle-recording") {
    if (!activeInput) {
      const focused = document.activeElement;
      if (isTextInput(focused)) {
        ensureShadowHost();
        activeInput = focused;
        positionMicButton(activeInput);
      }
    }
    if (activeInput) {
      toggleRecording();
    }
    sendResponse({ ok: true });
  } else if (msg.type === "get-status") {
    sendResponse({ isListening });
  } else if (msg.type === "settings-updated") {
    loadSettings();
    sendResponse({ ok: true });
  }
});

// ── Settings ───────────────────────────────────────────────────────────────

function loadSettings() {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
    settings = items as Settings;
    if (!settings.enabled && isListening) {
      finishRecording();
    }
  });
}

loadSettings();

// ── Injected CSS ───────────────────────────────────────────────────────────

const MIC_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`;

const INJECTED_CSS = `
  * { box-sizing: border-box; }

  .vf-mic {
    position: absolute;
    pointer-events: auto;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: none;
    background: #2d2d4e;
    color: #a0a0c0;
    cursor: pointer;
    transition: all 0.15s ease;
    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    z-index: 1;
  }
  .vf-mic:hover {
    background: #3d3d5e;
    color: #d0d0e0;
    transform: scale(1.1);
  }
  .vf-mic--active {
    background: #ef4444;
    color: #fff;
    box-shadow: 0 0 0 3px rgba(239,68,68,0.3), 0 2px 8px rgba(0,0,0,0.3);
    animation: vf-pulse 1.5s ease-in-out infinite;
  }
  .vf-mic--active:hover {
    background: #dc2626;
    color: #fff;
  }

  @keyframes vf-pulse {
    0%, 100% { box-shadow: 0 0 0 3px rgba(239,68,68,0.3), 0 2px 8px rgba(0,0,0,0.3); }
    50% { box-shadow: 0 0 0 6px rgba(239,68,68,0.15), 0 2px 8px rgba(0,0,0,0.3); }
  }

  .vf-overlay {
    position: absolute;
    pointer-events: none;
    background: rgba(139,92,246,0.9);
    color: #fff;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 10px;
    font-weight: 500;
    padding: 2px 8px;
    border-radius: 4px;
    white-space: nowrap;
    max-width: 400px;
    overflow: hidden;
    text-overflow: ellipsis;
    z-index: 1;
  }
`;
