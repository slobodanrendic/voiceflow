import * as vscode from "vscode";
import { registerCommands, createStatusBar, disposeServer } from "./commands";
import { WordCounter } from "./wordCounter";

const ONBOARDING_KEY = "voiceflow.onboardingDone";

export function activate(context: vscode.ExtensionContext) {
  console.log('VoiceFlow Extension aktiviert!');

  const wordCounter = new WordCounter(context.globalState);

  const statusBar = createStatusBar(wordCounter);
  context.subscriptions.push(statusBar);

  registerCommands(context, wordCounter);

  showOnboarding(context);
}

export function deactivate() {
  disposeServer();
}

async function showOnboarding(context: vscode.ExtensionContext) {
  if (context.globalState.get<boolean>(ONBOARDING_KEY)) return;

  const action = await vscode.window.showInformationMessage(
    "Willkommen bei VoiceFlow! Diktiere Text direkt in deinen Editor per Spracheingabe.",
    { modal: false },
    "Erste Schritte",
    "Nicht mehr anzeigen",
  );

  if (action === "Erste Schritte") {
    const steps = [
      "1/3: Drücke Alt+Y um die Aufnahme zu starten. Ein Browser-Fenster öffnet sich.",
      "2/3: Erlaube den Mikrofon-Zugriff im Browser und drücke nochmal Alt+Y.",
      "3/3: Diktiere Text — er wird automatisch in den Editor eingefügt. Sprachbefehle: \"Punkt\", \"Komma\", \"Neue Zeile\".",
    ];
    for (const step of steps) {
      const next = await vscode.window.showInformationMessage(step, "Weiter");
      if (!next) break;
    }
    await vscode.window.showInformationMessage(
      "Fertig! Sprache wechseln: Ctrl+Shift+P → \"VoiceFlow: Sprache wechseln\"",
    );
  }

  context.globalState.update(ONBOARDING_KEY, true);
}
