"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.SpeechServer = void 0;
const http = __importStar(require("http"));
const vscode = __importStar(require("vscode"));
const ws_1 = require("ws");
const PORT = 7890;
class SpeechServer {
    // ── Lifecycle ────────────────────────────────────────────────────────────
    static getInstance() {
        return SpeechServer.instance;
    }
    static create() {
        if (SpeechServer.instance)
            return SpeechServer.instance;
        SpeechServer.instance = new SpeechServer();
        return SpeechServer.instance;
    }
    constructor() {
        this.language = "de-DE";
        this.httpServer = http.createServer((_req, res) => {
            res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
            res.end(getPageHtml(this.language));
        });
        this.wss = new ws_1.WebSocketServer({ server: this.httpServer });
        this.wss.on("connection", (ws) => {
            this.client = ws;
            ws.on("message", (data) => {
                try {
                    const msg = JSON.parse(data.toString());
                    this.handleMessage(msg);
                }
                catch { /* ignore malformed messages */ }
            });
            ws.on("close", () => {
                if (this.client === ws)
                    this.client = undefined;
                this.onStatusCallback?.("stopped");
            });
        });
        this.httpServer.listen(PORT, "127.0.0.1", () => {
            console.log(`VoiceFlow speech server listening on http://127.0.0.1:${PORT}`);
        });
    }
    dispose() {
        this.client?.close();
        this.wss.close();
        this.httpServer.close();
        SpeechServer.instance = undefined;
    }
    // ── Browser interaction ─────────────────────────────────────────────────
    async openBrowser() {
        const uri = vscode.Uri.parse(`http://127.0.0.1:${PORT}`);
        await vscode.env.openExternal(uri);
    }
    get isClientConnected() {
        return this.client?.readyState === ws_1.WebSocket.OPEN;
    }
    // ── Extension → Browser ─────────────────────────────────────────────────
    startRecording() {
        this.send({ type: "startRecording" });
    }
    stopRecording() {
        this.send({ type: "stopRecording" });
    }
    setLanguage(language) {
        this.language = language;
        this.send({ type: "setLanguage", language });
    }
    send(msg) {
        if (this.client?.readyState === ws_1.WebSocket.OPEN) {
            this.client.send(JSON.stringify(msg));
        }
    }
    // ── Event handlers ───────────────────────────────────────────────────────
    onTranscript(cb) {
        this.onTranscriptCallback = cb;
    }
    onInterim(cb) {
        this.onInterimCallback = cb;
    }
    onStatus(cb) {
        this.onStatusCallback = cb;
    }
    onError(cb) {
        this.onErrorCallback = cb;
    }
    onLanguageChanged(cb) {
        this.onLanguageChangedCallback = cb;
    }
    handleMessage(msg) {
        switch (msg.type) {
            case "transcript":
                if (msg.text)
                    this.onTranscriptCallback?.(msg.text);
                break;
            case "interimTranscript":
                if (msg.text !== undefined)
                    this.onInterimCallback?.(msg.text);
                break;
            case "status":
                if (msg.status)
                    this.onStatusCallback?.(msg.status);
                break;
            case "error":
                if (msg.error)
                    this.onErrorCallback?.(msg.error);
                break;
            case "languageChanged":
                if (msg.language) {
                    this.language = msg.language;
                    this.onLanguageChangedCallback?.(msg.language);
                }
                break;
        }
    }
}
exports.SpeechServer = SpeechServer;
// ── Browser page HTML ──────────────────────────────────────────────────────
function getPageHtml(language) {
    return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
  <title>VoiceFlow - Diktat</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #1e1e2e; color: #cdd6f4;
      display: flex; justify-content: center; align-items: center;
      min-height: 100vh;
    }
    .container {
      text-align: center; padding: 2rem; max-width: 480px; width: 100%;
    }
    h1 { font-size: 1.4rem; margin-bottom: 0.5rem; color: #89b4fa; }
    .status {
      font-size: 0.9rem; margin-bottom: 1.5rem; color: #a6adc8;
      min-height: 1.4em;
    }
    .status.connected { color: #a6e3a1; }
    .status.error { color: #f38ba8; }
    .status.listening { color: #fab387; }

    /* ── Language flags ──────────────────────────────────────────────── */
    .lang-bar {
      display: flex; justify-content: center; gap: 6px;
      margin-bottom: 1.2rem; flex-wrap: wrap;
    }
    .lang-btn {
      background: #313244; border: 2px solid transparent;
      border-radius: 6px; padding: 4px 10px; cursor: pointer;
      font-size: 1rem; color: #a6adc8; transition: all 0.15s;
      display: flex; align-items: center; gap: 4px;
    }
    .lang-btn:hover { background: #45475a; border-color: #585b70; }
    .lang-btn.active { border-color: #89b4fa; color: #cdd6f4; background: #45475a; }
    .lang-btn .flag { font-size: 1.1rem; }
    .lang-btn .label { font-size: 0.75rem; }

    /* ── Mic button ──────────────────────────────────────────────────── */
    .mic-btn {
      width: 80px; height: 80px; border-radius: 50%;
      border: 3px solid #585b70; background: #313244;
      color: #cdd6f4; cursor: pointer;
      display: inline-flex; justify-content: center; align-items: center;
      transition: all 0.2s;
    }
    .mic-btn:hover { border-color: #89b4fa; background: #45475a; }
    .mic-btn:disabled { opacity: 0.4; cursor: not-allowed; }
    .mic-btn.recording {
      border-color: #f38ba8; background: #45475a;
      animation: pulse 1.5s ease-in-out infinite;
    }
    @keyframes pulse {
      0%, 100% { box-shadow: 0 0 0 0 rgba(243,139,168,0.4); }
      50% { box-shadow: 0 0 0 12px rgba(243,139,168,0); }
    }

    .transcript-area {
      margin-top: 1.5rem; padding: 1rem;
      background: #313244; border-radius: 8px;
      min-height: 60px; text-align: left;
      font-size: 0.95rem; line-height: 1.5;
    }
    .interim { color: #a6adc8; font-style: italic; }
    .final { color: #cdd6f4; }

    /* ── Error banner ────────────────────────────────────────────────── */
    .error-banner {
      display: none; margin-top: 1rem; padding: 0.8rem 1rem;
      background: #45475a; border: 1px solid #f38ba8; border-radius: 8px;
      color: #f38ba8; font-size: 0.85rem; text-align: left; line-height: 1.4;
    }
    .error-banner.visible { display: block; }
    .error-banner strong { display: block; margin-bottom: 0.3rem; }

    .hint {
      margin-top: 1.5rem; font-size: 0.8rem; color: #585b70;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>VoiceFlow</h1>
    <div id="status" class="status">Verbinde mit VS Code...</div>

    <!-- Language quick-switch -->
    <div class="lang-bar" id="lang-bar">
      <button class="lang-btn" data-lang="de-DE"><span class="flag">&#127465;&#127466;</span><span class="label">DE</span></button>
      <button class="lang-btn" data-lang="en-US"><span class="flag">&#127482;&#127480;</span><span class="label">EN</span></button>
      <button class="lang-btn" data-lang="en-GB"><span class="flag">&#127468;&#127463;</span><span class="label">GB</span></button>
      <button class="lang-btn" data-lang="fr-FR"><span class="flag">&#127467;&#127479;</span><span class="label">FR</span></button>
      <button class="lang-btn" data-lang="es-ES"><span class="flag">&#127466;&#127480;</span><span class="label">ES</span></button>
      <button class="lang-btn" data-lang="it-IT"><span class="flag">&#127470;&#127481;</span><span class="label">IT</span></button>
    </div>

    <button id="mic-btn" class="mic-btn" disabled title="Aufnahme starten/stoppen">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
           stroke="currentColor" stroke-width="2" stroke-linecap="round"
           stroke-linejoin="round" width="32" height="32">
        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
        <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
        <line x1="12" y1="19" x2="12" y2="22"/>
      </svg>
    </button>

    <div id="transcript-area" class="transcript-area" style="display:none;">
      <span id="final" class="final"></span>
      <span id="interim" class="interim"></span>
    </div>

    <div id="error-banner" class="error-banner"></div>

    <p class="hint">Dieses Fenster kann offen bleiben. Text wird an VS Code gesendet.</p>
  </div>

<script>
(function() {
  const micBtn = document.getElementById("mic-btn");
  const statusEl = document.getElementById("status");
  const transcriptArea = document.getElementById("transcript-area");
  const finalEl = document.getElementById("final");
  const interimEl = document.getElementById("interim");
  const errorBanner = document.getElementById("error-banner");
  const langBar = document.getElementById("lang-bar");

  let ws;
  let recognition;
  let isRecording = false;
  let language = ${JSON.stringify(language)};

  // ── Language bar ────────────────────────────────────────────────────────

  function updateLangBar() {
    langBar.querySelectorAll(".lang-btn").forEach(function(btn) {
      btn.classList.toggle("active", btn.dataset.lang === language);
    });
  }
  updateLangBar();

  langBar.addEventListener("click", function(e) {
    var btn = e.target.closest(".lang-btn");
    if (!btn) return;
    language = btn.dataset.lang;
    updateLangBar();
    send({ type: "languageChanged", language: language });
    // Restart recognition with new language if recording
    if (isRecording) {
      try { recognition.stop(); } catch(ex) {}
      // onend handler will auto-restart with new language
    }
  });

  // ── Error handling ──────────────────────────────────────────────────────

  function showError(title, detail) {
    errorBanner.innerHTML = "<strong>" + title + "</strong>" + detail;
    errorBanner.classList.add("visible");
  }

  function hideError() {
    errorBanner.classList.remove("visible");
  }

  // ── Check microphone availability ───────────────────────────────────────

  function checkMicrophone() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    navigator.mediaDevices.enumerateDevices().then(function(devices) {
      var hasMic = devices.some(function(d) { return d.kind === "audioinput"; });
      if (!hasMic) {
        showError("Kein Mikrofon gefunden",
          "Bitte schlie\\u00dfe ein Mikrofon an und lade diese Seite neu.");
        send({ type: "error", error: "no-mic" });
        micBtn.disabled = true;
      }
    });
  }

  // ── WebSocket ───────────────────────────────────────────────────────────

  function connect() {
    ws = new WebSocket("ws://" + location.host);

    ws.onopen = function() {
      statusEl.textContent = "Verbunden mit VS Code";
      statusEl.className = "status connected";
      micBtn.disabled = false;
      checkMicrophone();
    };

    ws.onclose = function() {
      statusEl.textContent = "Verbindung getrennt \\u2014 Seite neu laden";
      statusEl.className = "status error";
      micBtn.disabled = true;
      if (isRecording) stopRecording();
    };

    ws.onmessage = function(e) {
      try {
        var msg = JSON.parse(e.data);
        if (msg.type === "startRecording") startRecording();
        else if (msg.type === "stopRecording") stopRecording();
        else if (msg.type === "setLanguage") {
          language = msg.language;
          updateLangBar();
        }
      } catch(ex) {}
    };
  }

  function send(msg) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  // ── Speech Recognition ──────────────────────────────────────────────────

  var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    statusEl.textContent = "Web Speech API nicht verf\\u00fcgbar";
    statusEl.className = "status error";
    showError("Browser nicht unterst\\u00fctzt",
      "Die Web Speech API ist in diesem Browser nicht verf\\u00fcgbar. Bitte verwende <strong>Google Chrome</strong>.");
    // Notify VS Code
    setTimeout(function() { send({ type: "error", error: "no-speech-api" }); }, 500);
    return;
  }

  function createRecognition() {
    recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = function(event) {
      var interimText = "";
      var finalText = "";

      for (var i = event.resultIndex; i < event.results.length; i++) {
        var transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += transcript;
        } else {
          interimText += transcript;
        }
      }

      if (finalText) {
        send({ type: "transcript", text: finalText });
        finalEl.textContent += finalText + " ";
      }
      interimEl.textContent = interimText;
      send({ type: "interimTranscript", text: interimText });

      transcriptArea.style.display = "block";
      hideError();
    };

    recognition.onerror = function(event) {
      if (event.error === "not-allowed") {
        showError("Mikrofon-Zugriff verweigert",
          "Klicke auf das Schloss-Symbol in der Adressleiste und erlaube den Mikrofon-Zugriff. Dann lade die Seite neu.");
        send({ type: "error", error: "not-allowed" });
        isRecording = false;
        micBtn.classList.remove("recording");
        statusEl.textContent = "Mikrofon verweigert";
        statusEl.className = "status error";
      } else if (event.error === "audio-capture") {
        showError("Kein Mikrofon verf\\u00fcgbar",
          "Es konnte kein Mikrofon gefunden werden. Bitte schlie\\u00dfe eines an und lade die Seite neu.");
        send({ type: "error", error: "no-mic" });
        isRecording = false;
        micBtn.classList.remove("recording");
        statusEl.textContent = "Kein Mikrofon";
        statusEl.className = "status error";
      } else if (event.error !== "aborted" && event.error !== "no-speech") {
        send({ type: "error", error: event.error });
      }
    };

    recognition.onend = function() {
      if (isRecording) {
        // Auto-restart if still supposed to be recording
        try { createRecognition(); recognition.start(); } catch(ex) {}
      }
    };
  }

  function startRecording() {
    if (isRecording) return;
    isRecording = true;
    finalEl.textContent = "";
    interimEl.textContent = "";
    hideError();

    createRecognition();
    try { recognition.start(); } catch(ex) {}

    micBtn.classList.add("recording");
    statusEl.textContent = "Aufnahme l\\u00e4uft...";
    statusEl.className = "status listening";
    send({ type: "status", status: "listening" });
  }

  function stopRecording() {
    if (!isRecording) return;
    isRecording = false;

    if (recognition) {
      try { recognition.stop(); } catch(ex) {}
      recognition = null;
    }

    micBtn.classList.remove("recording");
    statusEl.textContent = "Aufnahme beendet";
    statusEl.className = "status connected";
    send({ type: "status", status: "stopped" });
  }

  // ── UI ──────────────────────────────────────────────────────────────────

  micBtn.addEventListener("click", function() {
    if (isRecording) stopRecording();
    else startRecording();
  });

  connect();
})();
</script>
</body>
</html>`;
}
//# sourceMappingURL=speechServer.js.map