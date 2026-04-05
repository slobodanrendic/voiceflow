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
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const commands_1 = require("./commands");
const wordCounter_1 = require("./wordCounter");
const ONBOARDING_KEY = "voiceflow.onboardingDone";
function activate(context) {
    console.log('VoiceFlow Extension aktiviert!');
    const wordCounter = new wordCounter_1.WordCounter(context.globalState);
    const statusBar = (0, commands_1.createStatusBar)(wordCounter);
    context.subscriptions.push(statusBar);
    (0, commands_1.registerCommands)(context, wordCounter);
    showOnboarding(context);
}
function deactivate() {
    (0, commands_1.disposeServer)();
}
async function showOnboarding(context) {
    if (context.globalState.get(ONBOARDING_KEY))
        return;
    const action = await vscode.window.showInformationMessage("Willkommen bei VoiceFlow! Diktiere Text direkt in deinen Editor per Spracheingabe.", { modal: false }, "Erste Schritte", "Nicht mehr anzeigen");
    if (action === "Erste Schritte") {
        const steps = [
            "1/3: Drücke Alt+Y um die Aufnahme zu starten. Ein Browser-Fenster öffnet sich.",
            "2/3: Erlaube den Mikrofon-Zugriff im Browser und drücke nochmal Alt+Y.",
            "3/3: Diktiere Text — er wird automatisch in den Editor eingefügt. Sprachbefehle: \"Punkt\", \"Komma\", \"Neue Zeile\".",
        ];
        for (const step of steps) {
            const next = await vscode.window.showInformationMessage(step, "Weiter");
            if (!next)
                break;
        }
        await vscode.window.showInformationMessage("Fertig! Sprache wechseln: Ctrl+Shift+P → \"VoiceFlow: Sprache wechseln\"");
    }
    context.globalState.update(ONBOARDING_KEY, true);
}
//# sourceMappingURL=extension.js.map