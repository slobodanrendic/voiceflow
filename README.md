# VoiceFlow

Kostenlose Spracheingabe fuer jeden Textfeld-Kontext — als Chrome Extension und VS Code Extension.

**Keine Cloud-Kosten. Keine Datensammlung. Kein Account.**

## Produkte

### Chrome Extension (Hauptprodukt)
Funktioniert auf jeder Website in jedem Textfeld:
- Mikrofon-Button erscheint neben fokussierten Textfeldern
- Echtzeit-Transkription mit Interim-Anzeige
- Globaler Shortcut: `Ctrl+Shift+Space`
- Textverarbeitung: Fuellwoerter, Interpunktion, Sprachbefehle, Zahlenformatierung
- Shadow DOM — kein CSS-Konflikt mit Websites
- Settings ueber Popup synchronisiert via Chrome Storage

### VS Code Extension
Kontextbewusste Spracheingabe direkt im Editor:
- Erkennt ob Code oder natuerliche Sprache diktiert wird
- Fuegt als Kommentar, Docstring oder Code ein — je nach Cursor-Position
- StatusBar Integration mit Live-Status
- Ghost-Text Vorschau waehrend des Diktierens
- Unterstuetzt 22+ Programmiersprachen fuer Kommentar-Syntax

## Installation

### Chrome Extension
```bash
cd apps/chrome-extension
pnpm install
pnpm build
```
Dann in Chrome:
1. `chrome://extensions` oeffnen
2. "Entwicklermodus" aktivieren (oben rechts)
3. "Entpackte Erweiterung laden" klicken
4. Den Ordner `apps/chrome-extension/` auswaehlen

### VS Code Extension
```bash
cd apps/vscode-extension
pnpm install
pnpm compile
```
Dann in VS Code: `F5` druecken um den Extension Development Host zu starten.

## Shortcuts

| Shortcut | Chrome Extension | VS Code Extension |
|---|---|---|
| `Ctrl+Shift+Space` | Aufnahme starten/stoppen | Aufnahme starten/stoppen |
| `Ctrl+Shift+Alt+Space` | — | Als Kommentar diktieren |

## Sprachbefehle

| Befehl | Ergebnis |
|---|---|
| "neuer Absatz" / "new paragraph" | Absatzumbruch |
| "neue Zeile" / "new line" | Zeilenumbruch |
| "Punkt" / "period" | `.` |
| "Komma" / "comma" | `,` |
| "Fragezeichen" / "question mark" | `?` |
| "Ausrufezeichen" / "exclamation mark" | `!` |
| "loesche letztes Wort" / "delete last word" | Letztes Wort entfernen |

Zusaetzlich in der VS Code Extension: "geschweifte Klammer auf/zu", "gleich", "ist gleich", "Pfeil" (`=>`), "Semikolon".

## Unterstuetzte Sprachen

Deutsch, Englisch (US/UK), Franzoesisch, Spanisch, Italienisch

## Tech Stack

| Komponente | Technologie |
|---|---|
| Chrome Extension | Manifest V3, TypeScript, esbuild, Shadow DOM |
| VS Code Extension | TypeScript, VS Code Extension API, WebView Panel |
| Speech-to-Text | Web Speech API (browserbasiert) |
| Textverarbeitung | Lokale Regex/Rule-Pipeline (packages/shared/) |
| Package Manager | pnpm (Monorepo) |

## Projektstruktur

```
voiceflow/
├── apps/
│   ├── chrome-extension/     Chrome Extension (Hauptprodukt)
│   │   ├── src/              TypeScript Source
│   │   ├── dist/             Kompilierte JS (esbuild)
│   │   ├── manifest.json     Manifest V3
│   │   └── popup.html/css    Popup UI
│   └── vscode-extension/     VS Code Extension
│       ├── src/              TypeScript Source
│       ├── out/              Kompilierte JS (tsc)
│       └── media/            WebView Assets
└── packages/
    └── shared/               Geteilter Code
        └── src/              textProcessor, Typen
```

## Development

### Voraussetzungen
- [Node.js](https://nodejs.org/) >= 18
- [pnpm](https://pnpm.io/) >= 8

### Chrome Extension entwickeln
```bash
cd apps/chrome-extension
pnpm install
pnpm watch        # Watch-Modus — rebuild bei Aenderungen
```
Nach jeder Aenderung: In `chrome://extensions` auf den Refresh-Button der Extension klicken.

### VS Code Extension entwickeln
```bash
cd apps/vscode-extension
pnpm install
pnpm watch        # Watch-Modus
```
`F5` in VS Code startet den Extension Development Host.

### Tests
```bash
cd apps/vscode-extension && pnpm test
```

## Bekannte Einschraenkungen

- Web Speech API funktioniert nur in Chromium-basierten Browsern (Chrome, Edge)
- Web Speech API benoetigt eine Internetverbindung
- Chrome Extension kann nicht auf `chrome://` oder `about://` Seiten injizieren
- Die Architektur ist vorbereitet fuer einen spaeteren Wechsel zu lokaler Spracherkennung (Whisper)

## Lizenz

MIT
