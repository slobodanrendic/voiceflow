// Full text processing pipeline — no external API, no LLM, pure regex/rules.
// Authoritative source: packages/shared/. Used by Chrome Extension + VS Code Extension.

import type { TextProcessorOptions } from "./types";

type Language = "de" | "en";

// ── Fill-word lists ────────────────────────────────────────────────────────

const FILL_WORDS: Record<Language, string[]> = {
  de: ["äh", "ähm", "also", "halt", "sozusagen", "quasi", "irgendwie"],
  en: ["uh", "um", "like", "you know", "basically", "actually"],
};

// ── Question-word lists ────────────────────────────────────────────────────

const QUESTION_WORDS: Record<Language, string[]> = {
  de: ["wer", "was", "wo", "wann", "warum", "wie", "wieso", "weshalb", "woher", "wohin", "welche", "welcher", "welches", "welchem", "welchen"],
  en: ["who", "what", "where", "when", "why", "how", "which", "whose", "whom"],
};

const DE_VERB_FIRST = ["ist", "sind", "hat", "hast", "haben", "kann", "kannst", "können", "wird", "wirst", "werden", "soll", "sollst", "sollen", "darf", "darfst", "dürfen", "muss", "musst", "müssen", "war", "warst", "waren", "hatte", "hattest", "hatten", "würde", "würdest", "würden", "möchte", "möchtest", "möchten"];
const EN_AUX_FIRST = ["is", "are", "am", "was", "were", "do", "does", "did", "has", "have", "had", "can", "could", "will", "would", "shall", "should", "may", "might", "must"];

// ── Number words → digits ──────────────────────────────────────────────────

const DE_ONES: Record<string, number> = {
  null: 0, eins: 1, ein: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fünf: 5,
  sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12,
  dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17,
  achtzehn: 18, neunzehn: 19, zwanzig: 20, dreißig: 30, vierzig: 40,
  fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90,
};

const DE_COMPOUND_RE =
  /\b((?:(?:ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun)und)?(?:zwanzig|dreißig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig))\b/gi;

function parseDeCompound(word: string): number | null {
  const lower = word.toLowerCase();
  if (DE_ONES[lower] !== undefined) return DE_ONES[lower];
  const m = lower.match(/^(\w+)und(\w+)$/);
  if (m) {
    const ones = DE_ONES[m[1]];
    const tens = DE_ONES[m[2]];
    if (ones !== undefined && tens !== undefined) return tens + ones;
  }
  return null;
}

const DE_ORDINALS: Record<string, string> = {
  erste: "1.", ersten: "1.", erster: "1.", erstes: "1.",
  zweite: "2.", zweiten: "2.", zweiter: "2.", zweites: "2.",
  dritte: "3.", dritten: "3.", dritter: "3.", drittes: "3.",
  vierte: "4.", vierten: "4.", vierter: "4.", viertes: "4.",
  fünfte: "5.", fünften: "5.", fünfter: "5.", fünftes: "5.",
  sechste: "6.", sechsten: "6.", siebte: "7.", siebten: "7.",
  achte: "8.", achten: "8.", neunte: "9.", neunten: "9.",
  zehnte: "10.", zehnten: "10.",
};

// ── Helpers ────────────────────────────────────────────────────────────────

function esc(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ── Exported functions ─────────────────────────────────────────────────────

export function capitalizeFirstSentence(text: string): string {
  let r = text.replace(
    /([.!?]\s+)([a-zäöüéèêàáâ])/g,
    (_, sep, ch: string) => sep + ch.toUpperCase(),
  );
  if (r.length > 0) r = r[0].toUpperCase() + r.slice(1);
  return r;
}

export function removeFillWords(text: string, language: Language): string {
  const words = FILL_WORDS[language];
  let r = text;
  for (const w of words) {
    r = w.includes(" ")
      ? r.replace(new RegExp(`(^|[.!?]\\s+)${esc(w)}\\s*`, "gi"), "$1")
      : r.replace(new RegExp(`(^|[.!?]\\s+)${esc(w)}\\b[,]?\\s*`, "gi"), "$1");
  }
  return r.replace(/ {2,}/g, " ").trim();
}

export function addPunctuation(text: string, language: Language): string {
  const qw = QUESTION_WORDS[language];
  const aux = language === "de" ? DE_VERB_FIRST : EN_AUX_FIRST;
  return text.split(/(?<=[.!?])\s+/).map((p) => {
    const t = p.trimEnd();
    if (/[.!?]$/.test(t) || !t) return p;
    const first = t.split(/\s+/)[0].toLowerCase().replace(/[,;:]$/, "");
    return (qw.includes(first) || aux.includes(first)) ? t + "?" : t + ".";
  }).join(" ");
}

export function formatNumbers(text: string): string {
  let r = text;

  // Percentage: "fünf komma drei prozent" → "5,3%"
  r = r.replace(
    /\b([^\s]+)\s+komma\s+([^\s]+)\s+prozent\b/gi,
    (match, whole: string, frac: string) => {
      const w = parseDeCompound(whole);
      const f = parseDeCompound(frac);
      return w !== null && f !== null ? `${w},${f}%` : match;
    },
  );

  // Compound numbers
  r = r.replace(DE_COMPOUND_RE, (match) => {
    const n = parseDeCompound(match);
    return n !== null ? String(n) : match;
  });

  // Simple number words (skip "ein"/"eine" — article ambiguity)
  const simpleRe = new RegExp(`\\b(${Object.keys(DE_ONES).join("|")})\\b`, "gi");
  r = r.replace(simpleRe, (match) => {
    const lower = match.toLowerCase();
    if (lower === "ein" || lower === "eine") return match;
    const n = DE_ONES[lower];
    return n !== undefined ? String(n) : match;
  });

  // Ordinals at line start
  const ordKeys = Object.keys(DE_ORDINALS).join("|");
  r = r.replace(new RegExp(`(^|\\n)\\s*(${ordKeys})\\b`, "gi"), (full, pre: string, word: string) => {
    const repl = DE_ORDINALS[word.toLowerCase()];
    return repl ? pre + repl : full;
  });

  return r;
}

export function handleVoiceCommands(text: string): string {
  let r = text;

  // Delete last word
  if (/lösche letztes wort|delete last word/i.test(r)) {
    r = r.replace(/\s*(?:lösche letztes wort|delete last word)\s*/gi, "");
    r = r.replace(/\s*\S+\s*$/, "");
  }

  // Structural
  r = r.replace(/\s*(?:neuer absatz|new paragraph)\s*/gi, "\n\n");
  r = r.replace(/\s*(?:neue zeile|new line)\s*/gi, "\n");

  // Punctuation
  r = r.replace(/\s*(?:ausrufezeichen|exclamation mark)\s*/gi, "! ");
  r = r.replace(/\s*(?:fragezeichen|question mark)\s*/gi, "? ");
  r = r.replace(/\s*(?:doppelpunkt|colon)\s*/gi, ": ");
  r = r.replace(/\s*(?:(?<=\s|^)semikolon(?=\s|$)|semicolon)\s*/gi, "; ");
  r = r.replace(/\s*(?:(?<=\s|^)punkt(?=\s|$)|period)\s*/gi, ". ");
  r = r.replace(/\s*(?:(?<=\s|^)komma(?=\s|$)|comma)\s*/gi, ", ");

  // Cleanup
  r = r.replace(/ +([.!?,;:])/g, "$1");
  r = r.replace(/ +\n/g, "\n");
  return r.trimEnd();
}

// ── Terminal-specific voice commands ──────────────────────────────────────

export function handleTerminalVoiceCommands(text: string): string {
  let r = text;

  // Flags: "strich strich help" → "--help", "minus r" → "-r"
  r = r.replace(/\b(?:strich strich|double dash|doppel strich)\s*/gi, "--");
  r = r.replace(/\b(?:(?<=\s|^)minus|(?<=\s|^)strich|single dash)\s*/gi, "-");

  // Operators & symbols
  r = r.replace(/\s*(?:pipe|senkrechter strich)\s*/gi, " | ");
  r = r.replace(/\s*(?:größer als|greater than|pfeil rechts)\s*/gi, " > ");
  r = r.replace(/\s*(?:kleiner als|less than|pfeil links)\s*/gi, " < ");
  r = r.replace(/\s*(?:doppel größer|append|anhängen)\s*/gi, " >> ");
  r = r.replace(/\s*(?:backslash|rückstrich)\s*/gi, "\\");
  r = r.replace(/\s*(?:(?<=\s|^)slash(?=\s|$)|schrägstrich)\s*/gi, "/");
  r = r.replace(/\s*(?:(?<=\s|^)tilde(?=\s|$))\s*/gi, "~");
  r = r.replace(/\s*(?:(?<=\s|^)punkt punkt(?=\s|$)|dot dot)\s*/gi, "..");
  r = r.replace(/\s*(?:(?<=\s|^)punkt(?=\s|$)|(?<=\s|^)dot(?=\s|$))\s*/gi, ".");
  r = r.replace(/\s*(?:(?<=\s|^)stern(?=\s|$)|(?<=\s|^)star(?=\s|$))\s*/gi, "*");
  r = r.replace(/\s*(?:gleichzeichen|equals)\s*/gi, "=");
  r = r.replace(/\s*(?:(?<=\s|^)at zeichen(?=\s|$)|(?<=\s|^)at(?=\s|$))\s*/gi, "@");
  r = r.replace(/\s*(?:(?<=\s|^)und zeichen(?=\s|$)|ampersand)\s*/gi, " & ");
  r = r.replace(/\s*(?:doppel und|double ampersand)\s*/gi, " && ");
  r = r.replace(/\s*(?:(?<=\s|^)leerzeichen(?=\s|$)|(?<=\s|^)space(?=\s|$))\s*/gi, " ");

  // Structural
  r = r.replace(/\s*(?:neue zeile|new line|enter)\s*/gi, "\n");

  // Common words used in voice: clean up multiple spaces around operators
  r = r.replace(/ {2,}/g, " ");
  r = r.replace(/ +([/\\|><=&])/g, "$1");
  r = r.replace(/([/\\])(?! ) +/g, "$1");

  return r.trim();
}

/**
 * Full processing pipeline.
 * 1. Voice commands 2. Fill words 3. Numbers 4. Punctuation 5. Capitalization
 */
export function processText(rawText: string, language: string, options?: Partial<TextProcessorOptions>): string {
  if (!rawText.trim()) return rawText;

  const lang: Language = language.startsWith("de") ? "de" : "en";
  const opts: TextProcessorOptions = {
    removeFillWords: true,
    autoCapitalization: true,
    voiceCommands: true,
    autoNumberFormatting: true,
    autoPunctuation: true,
    terminalMode: false,
    ...options,
  };

  // Terminal mode: special pipeline
  if (opts.terminalMode) {
    let t = rawText;
    if (opts.removeFillWords) t = removeFillWords(t, lang);
    t = handleTerminalVoiceCommands(t);
    return t.toLowerCase();
  }

  let t = rawText;
  if (opts.voiceCommands) t = handleVoiceCommands(t);
  if (opts.removeFillWords) t = removeFillWords(t, lang);
  if (opts.autoNumberFormatting) t = formatNumbers(t);
  if (opts.autoPunctuation) t = addPunctuation(t, lang);
  if (opts.autoCapitalization) t = capitalizeFirstSentence(t);
  return t;
}
