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
exports.createStatusBar = createStatusBar;
exports.registerCommands = registerCommands;
exports.disposeServer = disposeServer;
const vscode = __importStar(require("vscode"));
const speechServer_1 = require("./speechServer");
const textProcessor_1 = require("./textProcessor");
const textInserter_1 = require("./textInserter");
// ── State ──────────────────────────────────────────────────────────────────
let isRecording = false;
let statusBarItem;
let interimDecoration;
let server;
let lastInsertAction = null;
let wordCounter;
// ── Status bar ─────────────────────────────────────────────────────────────
function createStatusBar(counter) {
    wordCounter = counter;
    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    statusBarItem.command = "voiceflow.toggleRecording";
    updateStatusBar();
    if (vscode.workspace.getConfiguration("voiceflow").get("showStatusBar", true)) {
        statusBarItem.show();
    }
    return statusBarItem;
}
function updateStatusBar() {
    const lang = vscode.workspace.getConfiguration("voiceflow").get("language", "de-DE");
    const todayWords = wordCounter.getTodayCount();
    const wordSuffix = todayWords > 0 ? ` | ${todayWords} Wörter heute` : "";
    if (isRecording) {
        statusBarItem.text = "$(debug-stop) VoiceFlow - Aufnahme läuft...";
        statusBarItem.backgroundColor = new vscode.ThemeColor("statusBarItem.errorBackground");
        statusBarItem.tooltip = `VoiceFlow — Aufnahme läuft (${lang})${wordSuffix}`;
    }
    else {
        statusBarItem.text = `$(mic) VoiceFlow${todayWords > 0 ? " (" + todayWords + ")" : ""}`;
        statusBarItem.color = undefined;
        statusBarItem.backgroundColor = undefined;
        statusBarItem.tooltip = `VoiceFlow — Bereit (${lang})${wordSuffix}`;
    }
}
// ── Floating interim decoration ────────────────────────────────────────────
function showInterimText(text) {
    const show = vscode.workspace.getConfiguration("voiceflow").get("showFloatingWidget", true);
    if (!show)
        return;
    const editor = vscode.window.activeTextEditor;
    if (!editor)
        return;
    if (interimDecoration)
        interimDecoration.dispose();
    if (!text)
        return;
    interimDecoration = vscode.window.createTextEditorDecorationType({
        after: {
            contentText: ` ${text}`,
            color: new vscode.ThemeColor("editorGhostText.foreground"),
            fontStyle: "italic",
        },
    });
    const pos = editor.selection.active;
    editor.setDecorations(interimDecoration, [new vscode.Range(pos, pos)]);
}
function clearInterimText() {
    if (interimDecoration) {
        interimDecoration.dispose();
        interimDecoration = undefined;
    }
}
// ── Processing helper ──────────────────────────────────────────────────────
function getProcessingOptions() {
    const config = vscode.workspace.getConfiguration("voiceflow");
    return {
        removeFillWords: config.get("removeFillWords", true),
        autoCapitalization: config.get("autoCapitalize", true),
        voiceCommands: config.get("voiceCommands", true),
    };
}
function getLanguage() {
    return vscode.workspace.getConfiguration("voiceflow").get("language", "de-DE");
}
// ── Editor detection ──────────────────────────────────────────────────────
function isUsableTextEditor(editor) {
    if (!editor)
        return false;
    const scheme = editor.document.uri.scheme;
    return scheme === "file" || scheme === "untitled";
}
function ensureServer(insertMode = "smart") {
    if (!server) {
        server = speechServer_1.SpeechServer.create();
    }
    server.onTranscript((raw) => {
        const text = (0, textProcessor_1.processText)(raw, getLanguage(), getProcessingOptions());
        clearInterimText();
        wordCounter.add(text);
        updateStatusBar();
        if (insertMode === "clipboard") {
            vscode.env.clipboard.writeText(text).then(() => {
                vscode.window.showInformationMessage("Text in Zwischenablage kopiert (Ctrl+V zum Einfügen)");
            });
            lastInsertAction = "clipboard";
            return;
        }
        const editor = vscode.window.activeTextEditor;
        if (insertMode === "smart" && !isUsableTextEditor(editor)) {
            vscode.env.clipboard.writeText(text).then(() => {
                vscode.window.showInformationMessage("Text in Zwischenablage kopiert (Ctrl+V zum Einfügen)");
            });
            lastInsertAction = "clipboard";
            return;
        }
        if (!editor)
            return;
        switch (insertMode) {
            case "comment":
                (0, textInserter_1.insertAsComment)(editor, text);
                break;
            case "docstring":
                (0, textInserter_1.insertAsDocstring)(editor, text);
                break;
            default:
                (0, textInserter_1.smartInsert)(editor, text);
                break;
        }
        lastInsertAction = "editor";
    });
    server.onInterim((text) => {
        showInterimText(text);
    });
    server.onStatus((status) => {
        isRecording = status === "listening";
        updateStatusBar();
        if (status === "listening") {
            lastInsertAction = null;
            vscode.window.showInformationMessage("Aufnahme gestartet");
        }
        else {
            clearInterimText();
            if (lastInsertAction === "editor") {
                vscode.window.showInformationMessage("Aufnahme beendet — Text eingefügt");
            }
            else if (lastInsertAction !== "clipboard") {
                vscode.window.showInformationMessage("Aufnahme beendet");
            }
            lastInsertAction = null;
        }
    });
    server.onLanguageChanged((lang) => {
        vscode.workspace.getConfiguration("voiceflow").update("language", lang, vscode.ConfigurationTarget.Global);
        updateStatusBar();
    });
    server.onError((error) => {
        isRecording = false;
        updateStatusBar();
        clearInterimText();
        switch (error) {
            case "not-allowed":
                vscode.window.showErrorMessage("VoiceFlow: Mikrofon-Zugriff verweigert. Bitte erlaube den Zugriff in den Browser-Einstellungen und lade die Seite neu.", "Browser öffnen").then((action) => {
                    if (action === "Browser öffnen")
                        server?.openBrowser();
                });
                break;
            case "no-mic":
                vscode.window.showErrorMessage("VoiceFlow: Kein Mikrofon gefunden. Bitte schließe ein Mikrofon an und versuche es erneut.");
                break;
            case "no-speech-api":
                vscode.window.showErrorMessage("VoiceFlow: Web Speech API nicht verfügbar. Bitte verwende Google Chrome.");
                break;
            default:
                vscode.window.showErrorMessage(`VoiceFlow: Fehler bei der Spracherkennung (${error})`);
        }
    });
}
// ── Commands ───────────────────────────────────────────────────────────────
function registerCommands(context, counter) {
    wordCounter = counter;
    context.subscriptions.push(vscode.commands.registerCommand("voiceflow.toggleRecording", async () => {
        ensureServer("smart");
        if (!server.isClientConnected) {
            await server.openBrowser();
            vscode.window.showInformationMessage("Browser-Fenster geöffnet — dort Mikrofon erlauben, dann erneut Alt+Y drücken.");
            return;
        }
        if (isRecording) {
            server.stopRecording();
        }
        else {
            server.startRecording();
        }
    }), vscode.commands.registerCommand("voiceflow.openPanel", async () => {
        ensureServer("smart");
        await server.openBrowser();
    }), vscode.commands.registerCommand("voiceflow.insertAsComment", async () => {
        ensureServer("comment");
        if (!server.isClientConnected) {
            await server.openBrowser();
            return;
        }
        if (!isRecording) {
            server.startRecording();
        }
    }), vscode.commands.registerCommand("voiceflow.insertAsDocstring", async () => {
        ensureServer("docstring");
        if (!server.isClientConnected) {
            await server.openBrowser();
            return;
        }
        if (!isRecording) {
            server.startRecording();
        }
    }), vscode.commands.registerCommand("voiceflow.dictateToClipboard", async () => {
        ensureServer("clipboard");
        if (!server.isClientConnected) {
            await server.openBrowser();
            return;
        }
        if (!isRecording) {
            server.startRecording();
        }
    }), vscode.commands.registerCommand("voiceflow.changeLanguage", async () => {
        const languages = [
            { label: "$(globe) Deutsch", description: "de-DE", picked: getLanguage() === "de-DE" },
            { label: "$(globe) English US", description: "en-US", picked: getLanguage() === "en-US" },
            { label: "$(globe) English UK", description: "en-GB", picked: getLanguage() === "en-GB" },
            { label: "$(globe) Français", description: "fr-FR", picked: getLanguage() === "fr-FR" },
            { label: "$(globe) Español", description: "es-ES", picked: getLanguage() === "es-ES" },
            { label: "$(globe) Italiano", description: "it-IT", picked: getLanguage() === "it-IT" },
        ];
        const picked = await vscode.window.showQuickPick(languages, {
            placeHolder: "Sprache auswählen",
        });
        if (picked) {
            await vscode.workspace.getConfiguration("voiceflow").update("language", picked.description, vscode.ConfigurationTarget.Global);
            server?.setLanguage(picked.description);
            updateStatusBar();
            vscode.window.showInformationMessage(`VoiceFlow: Sprache auf ${picked.label.replace("$(globe) ", "")} geändert`);
        }
    }));
    // React to config changes
    context.subscriptions.push(vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration("voiceflow.showStatusBar")) {
            const show = vscode.workspace.getConfiguration("voiceflow").get("showStatusBar", true);
            show ? statusBarItem.show() : statusBarItem.hide();
        }
        if (e.affectsConfiguration("voiceflow.language")) {
            server?.setLanguage(getLanguage());
            updateStatusBar();
        }
    }));
}
function disposeServer() {
    server?.dispose();
    server = undefined;
}
//# sourceMappingURL=commands.js.map