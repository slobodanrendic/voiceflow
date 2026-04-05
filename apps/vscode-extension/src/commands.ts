import * as vscode from "vscode";
import { SpeechServer } from "./speechServer";
import { processText, type ProcessingOptions } from "./textProcessor";
import { insertAtCursor, insertAsComment, insertAsDocstring, smartInsert } from "./textInserter";
import { WordCounter } from "./wordCounter";

// ── State ──────────────────────────────────────────────────────────────────

let isRecording = false;
let statusBarItem: vscode.StatusBarItem;
let interimDecoration: vscode.TextEditorDecorationType | undefined;
let server: SpeechServer | undefined;
let lastInsertAction: "editor" | "clipboard" | null = null;
let wordCounter: WordCounter;

// ── Status bar ─────────────────────────────────────────────────────────────

export function createStatusBar(counter: WordCounter): vscode.StatusBarItem {
  wordCounter = counter;
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBarItem.command = "voiceflow.toggleRecording";
  updateStatusBar();
  if (vscode.workspace.getConfiguration("voiceflow").get<boolean>("showStatusBar", true)) {
    statusBarItem.show();
  }
  return statusBarItem;
}

function updateStatusBar() {
  const lang = vscode.workspace.getConfiguration("voiceflow").get<string>("language", "de-DE");
  const todayWords = wordCounter.getTodayCount();
  const wordSuffix = todayWords > 0 ? ` | ${todayWords} Wörter heute` : "";

  if (isRecording) {
    statusBarItem.text = "$(debug-stop) VoiceFlow - Aufnahme läuft...";
    statusBarItem.backgroundColor = new vscode.ThemeColor("statusBarItem.errorBackground");
    statusBarItem.tooltip = `VoiceFlow — Aufnahme läuft (${lang})${wordSuffix}`;
  } else {
    statusBarItem.text = `$(mic) VoiceFlow${todayWords > 0 ? " (" + todayWords + ")" : ""}`;
    statusBarItem.color = undefined;
    statusBarItem.backgroundColor = undefined;
    statusBarItem.tooltip = `VoiceFlow — Bereit (${lang})${wordSuffix}`;
  }
}

// ── Floating interim decoration ────────────────────────────────────────────

function showInterimText(text: string) {
  const show = vscode.workspace.getConfiguration("voiceflow").get<boolean>("showFloatingWidget", true);
  if (!show) return;

  const editor = vscode.window.activeTextEditor;
  if (!editor) return;

  if (interimDecoration) interimDecoration.dispose();
  if (!text) return;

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

function getProcessingOptions(): ProcessingOptions {
  const config = vscode.workspace.getConfiguration("voiceflow");
  return {
    removeFillWords: config.get<boolean>("removeFillWords", true),
    autoCapitalization: config.get<boolean>("autoCapitalize", true),
    voiceCommands: config.get<boolean>("voiceCommands", true),
  };
}

function getLanguage(): string {
  return vscode.workspace.getConfiguration("voiceflow").get<string>("language", "de-DE");
}

// ── Editor detection ──────────────────────────────────────────────────────

function isUsableTextEditor(editor: vscode.TextEditor | undefined): boolean {
  if (!editor) return false;
  const scheme = editor.document.uri.scheme;
  return scheme === "file" || scheme === "untitled";
}

// ── Ensure server + wire callbacks ────────────────────────────────────────

type InsertMode = "smart" | "comment" | "docstring" | "clipboard";

function ensureServer(insertMode: InsertMode = "smart") {
  if (!server) {
    server = SpeechServer.create();
  }

  server.onTranscript((raw) => {
    const text = processText(raw, getLanguage(), getProcessingOptions());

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

    if (!editor) return;

    switch (insertMode) {
      case "comment":
        insertAsComment(editor, text);
        break;
      case "docstring":
        insertAsDocstring(editor, text);
        break;
      default:
        smartInsert(editor, text);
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
    } else {
      clearInterimText();
      if (lastInsertAction === "editor") {
        vscode.window.showInformationMessage("Aufnahme beendet — Text eingefügt");
      } else if (lastInsertAction !== "clipboard") {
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
        vscode.window.showErrorMessage(
          "VoiceFlow: Mikrofon-Zugriff verweigert. Bitte erlaube den Zugriff in den Browser-Einstellungen und lade die Seite neu.",
          "Browser öffnen",
        ).then((action) => {
          if (action === "Browser öffnen") server?.openBrowser();
        });
        break;
      case "no-mic":
        vscode.window.showErrorMessage(
          "VoiceFlow: Kein Mikrofon gefunden. Bitte schließe ein Mikrofon an und versuche es erneut.",
        );
        break;
      case "no-speech-api":
        vscode.window.showErrorMessage(
          "VoiceFlow: Web Speech API nicht verfügbar. Bitte verwende Google Chrome.",
        );
        break;
      default:
        vscode.window.showErrorMessage(`VoiceFlow: Fehler bei der Spracherkennung (${error})`);
    }
  });
}

// ── Commands ───────────────────────────────────────────────────────────────

export function registerCommands(context: vscode.ExtensionContext, counter: WordCounter): void {
  wordCounter = counter;

  context.subscriptions.push(
    vscode.commands.registerCommand("voiceflow.toggleRecording", async () => {
      ensureServer("smart");
      if (!server!.isClientConnected) {
        await server!.openBrowser();
        vscode.window.showInformationMessage("Browser-Fenster geöffnet — dort Mikrofon erlauben, dann erneut Alt+Y drücken.");
        return;
      }
      if (isRecording) {
        server!.stopRecording();
      } else {
        server!.startRecording();
      }
    }),

    vscode.commands.registerCommand("voiceflow.openPanel", async () => {
      ensureServer("smart");
      await server!.openBrowser();
    }),

    vscode.commands.registerCommand("voiceflow.insertAsComment", async () => {
      ensureServer("comment");
      if (!server!.isClientConnected) {
        await server!.openBrowser();
        return;
      }
      if (!isRecording) {
        server!.startRecording();
      }
    }),

    vscode.commands.registerCommand("voiceflow.insertAsDocstring", async () => {
      ensureServer("docstring");
      if (!server!.isClientConnected) {
        await server!.openBrowser();
        return;
      }
      if (!isRecording) {
        server!.startRecording();
      }
    }),

    vscode.commands.registerCommand("voiceflow.dictateToClipboard", async () => {
      ensureServer("clipboard");
      if (!server!.isClientConnected) {
        await server!.openBrowser();
        return;
      }
      if (!isRecording) {
        server!.startRecording();
      }
    }),

    vscode.commands.registerCommand("voiceflow.changeLanguage", async () => {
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
        await vscode.workspace.getConfiguration("voiceflow").update(
          "language",
          picked.description,
          vscode.ConfigurationTarget.Global,
        );
        server?.setLanguage(picked.description!);
        updateStatusBar();
        vscode.window.showInformationMessage(`VoiceFlow: Sprache auf ${picked.label.replace("$(globe) ", "")} geändert`);
      }
    }),
  );

  // React to config changes
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("voiceflow.showStatusBar")) {
        const show = vscode.workspace.getConfiguration("voiceflow").get<boolean>("showStatusBar", true);
        show ? statusBarItem.show() : statusBarItem.hide();
      }
      if (e.affectsConfiguration("voiceflow.language")) {
        server?.setLanguage(getLanguage());
        updateStatusBar();
      }
    }),
  );
}

export function disposeServer() {
  server?.dispose();
  server = undefined;
}
