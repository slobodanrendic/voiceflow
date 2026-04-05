# VoiceFlow

## Projektbeschreibung
VoiceFlow ist eine kostenlose, lokale Spracheingabe-App ähnlich Wispr Flow.
Sie wandelt Sprache in Echtzeit in Text um und fügt ihn in beliebige Anwendungen ein.
Das Projekt besteht aus zwei Teilen:
1. Chrome Extension (Hauptprodukt)
2. VS Code Extension

## Tech Stack
- **Chrome Extension:** Manifest V3, TypeScript, esbuild, Shadow DOM
- **VS Code Extension:** TypeScript, VS Code Extension API, WebView Panel
- **Speech-to-Text:** Web Speech API (kostenlos, browserbasiert, benötigt Internet)
- **Textverarbeitung:** Lokale Regex/Rule-basierte Pipeline (kein LLM, keine API-Kosten)
- **Shared Code:** packages/shared/ (textProcessor, Typen)
- **Package Manager:** pnpm

## Projektstruktur
voiceflow/                    → Monorepo Root
├── CLAUDE.md                 → Diese Datei
├── README.md                 → Projektdokumentation
├── apps/
│   ├── chrome-extension/     → Chrome Extension (Hauptprodukt)
│   │   ├── src/
│   │   │   ├── content.ts    → Content Script (Textfeld-Erkennung, Shadow DOM, Speech API)
│   │   │   ├── background.ts → Service Worker (Shortcut-Handling, Messaging)
│   │   │   ├── popup.ts      → Popup UI Logik (Settings, Sprachauswahl)
│   │   │   └── textProcessor.ts → Re-Export aus packages/shared/
│   │   ├── dist/             → Kompilierte JS-Dateien (esbuild Output)
│   │   ├── icons/            → Extension Icons (16/48/128px)
│   │   ├── popup.html        → Popup HTML
│   │   ├── popup.css         → Popup Styling
│   │   ├── manifest.json     → Manifest V3
│   │   ├── build.mjs         → esbuild Build-Script
│   │   └── package.json
│   └── vscode-extension/     → VS Code Extension
│       ├── src/
│       │   ├── extension.ts      → Entry Point
│       │   ├── speechPanel.ts    → WebView Panel
│       │   ├── textInserter.ts   → Kontextbewusste Einfügung
│       │   ├── textProcessor.ts  → Textverarbeitung (erweitert für Code)
│       │   └── commands.ts       → Command Registrierung
│       ├── media/                → WebView Assets (CSS, JS, Icon)
│       └── package.json          → Extension Manifest
└── packages/
    └── shared/               → Geteilter Code
        ├── src/
        │   ├── index.ts      → Public API
        │   ├── textProcessor.ts → Textverarbeitung (autoritative Quelle)
        │   └── types.ts      → TypeScript Typen
        └── package.json

## Architektur-Prinzipien
- **Keine laufenden Kosten:** Ausschließlich kostenlose APIs und lokale Verarbeitung
- **Offline-Fähigkeit vorbereiten:** Web Speech API benötigt Internet, aber die Architektur
  soll den späteren Austausch durch Whisper ermöglichen (STT als austauschbare Schicht)
- **Shared Code:** textProcessor und Typen in packages/shared/, von beiden Extensions genutzt
  (Chrome Extension importiert und esbuild bündelt beim Build)
- **Privacy First:** Kein Tracking, keine Telemetrie, Audio wird nicht gespeichert
- **Shadow DOM:** Chrome Extension injiziert UI in geschlossenem Shadow DOM
  (kein CSS-Konflikt mit Host-Seiten)

## Konventionen
- **Sprache:** Code und Kommentare auf Englisch, UI-Texte auf Deutsch (mit i18n-Vorbereitung)
- **Formatting:** Prettier mit Standardkonfig, 2 Spaces Einrückung
- **Naming:** camelCase für Variablen/Funktionen, PascalCase für Komponenten/Typen
- **Tests:** Vitest für Unit Tests, Testdateien neben dem Source Code (__tests__/)
- **Error Handling:** Explizite Fehlerbehandlung, kein stilles Verschlucken

## Wichtige Features
1. Echtzeit-Transkription mit Web Speech API
2. Mikrofon-Button neben fokussierten Textfeldern (Chrome Extension)
3. Globaler Shortcut: Ctrl+Shift+Space für Start/Stop
4. Interim-Text als Overlay über dem Textfeld
5. Lokale Textverbesserung (Füllwörter, Interpunktion, Sprachbefehle, Zahlenformatierung)
6. Shadow DOM für CSS-Isolation
7. Popup mit Einstellungen und Sprachauswahl
8. Chrome Storage Sync für Settings-Persistenz
9. VS Code Extension mit kontextbewusster Einfügung
10. Inline Ghost Text Vorschau in VS Code

## Commands
- `cd apps/chrome-extension && pnpm build` → Chrome Extension bauen
- `cd apps/chrome-extension && pnpm watch` → Chrome Extension Watch-Modus
- `cd apps/vscode-extension && pnpm compile` → VS Code Extension kompilieren
- `cd apps/vscode-extension && pnpm test` → VS Code Extension Tests
- Chrome: chrome://extensions → "Entpackte Erweiterung laden" → apps/chrome-extension/
- VS Code: F5 → Extension im Extension Development Host testen

## Bekannte Einschränkungen
- Web Speech API funktioniert nur in Chromium-basierten Browsern
- Web Speech API benötigt eine Internetverbindung
- Chrome Extension Content Script kann nicht auf chrome:// oder about:// Seiten injizieren
- VS Code WebView hat eingeschränkten Zugriff auf System-APIs
