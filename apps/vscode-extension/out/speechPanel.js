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
exports.SpeechPanel = void 0;
const vscode = __importStar(require("vscode"));
class SpeechPanel {
    // ── Lifecycle ────────────────────────────────────────────────────────────
    static createOrShow(extensionUri) {
        const column = vscode.ViewColumn.Beside;
        if (SpeechPanel.instance) {
            SpeechPanel.instance.panel.reveal(column);
            return SpeechPanel.instance;
        }
        const panel = vscode.window.createWebviewPanel(SpeechPanel.viewType, "VoiceFlow", column, {
            enableScripts: true,
            retainContextWhenHidden: true,
            localResourceRoots: [vscode.Uri.joinPath(extensionUri, "media")],
        });
        SpeechPanel.instance = new SpeechPanel(panel, extensionUri);
        return SpeechPanel.instance;
    }
    static getInstance() {
        return SpeechPanel.instance;
    }
    constructor(panel, extensionUri) {
        this.disposables = [];
        this.panel = panel;
        this.extensionUri = extensionUri;
        this.panel.webview.html = this.getHtmlContent();
        this.panel.webview.onDidReceiveMessage((msg) => this.handleMessage(msg), null, this.disposables);
        this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
    }
    dispose() {
        SpeechPanel.instance = undefined;
        this.panel.dispose();
        for (const d of this.disposables)
            d.dispose();
        this.disposables = [];
    }
    // ── Extension → WebView ──────────────────────────────────────────────────
    startRecording() {
        this.panel.webview.postMessage({ type: "startRecording" });
    }
    stopRecording() {
        this.panel.webview.postMessage({ type: "stopRecording" });
    }
    setLanguage(language) {
        this.panel.webview.postMessage({ type: "setLanguage", language });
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
        }
    }
    // ── WebView HTML ─────────────────────────────────────────────────────────
    getMediaUri(file) {
        return this.panel.webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, "media", file));
    }
    getHtmlContent() {
        const cssUri = this.getMediaUri("panel.css");
        const jsUri = this.getMediaUri("panel.js");
        const nonce = getNonce();
        return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${this.panel.webview.cspSource}; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="stylesheet" href="${cssUri}">
  <title>VoiceFlow</title>
</head>
<body>
  <div class="container">
    <h2 class="title">VoiceFlow</h2>
    <div id="language-badge" class="language-badge">de-DE</div>

    <div id="transcript-area" class="transcript-area">
      <p id="transcript" class="transcript-text"></p>
      <p id="interim" class="interim-text"></p>
      <p id="placeholder" class="placeholder">Klicke den Mikrofon-Button um zu beginnen...</p>
    </div>

    <div class="controls">
      <button id="mic-btn" class="mic-btn" title="Aufnahme starten/stoppen">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="24" height="24">
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
          <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
          <line x1="12" y1="19" x2="12" y2="22"/>
        </svg>
      </button>
      <button id="insert-btn" class="action-btn" title="In Editor einfügen">In Editor einfügen</button>
    </div>

    <p id="status" class="status">Bereit</p>
  </div>

  <script nonce="${nonce}" src="${jsUri}"></script>
</body>
</html>`;
    }
}
exports.SpeechPanel = SpeechPanel;
SpeechPanel.viewType = "voiceflow.panel";
function getNonce() {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let result = "";
    for (let i = 0; i < 32; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}
//# sourceMappingURL=speechPanel.js.map