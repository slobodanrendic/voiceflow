"use strict";
// Text processing pipeline adapted from the desktop app, extended for code context.
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeFillWords = removeFillWords;
exports.capitalizeFirstSentence = capitalizeFirstSentence;
exports.addPunctuation = addPunctuation;
exports.handleVoiceCommands = handleVoiceCommands;
exports.looksLikeCode = looksLikeCode;
exports.processText = processText;
const FILL_WORDS = {
    de: ["äh", "ähm", "also", "halt", "sozusagen", "quasi", "irgendwie"],
    en: ["uh", "um", "like", "you know", "basically", "actually"],
};
const QUESTION_WORDS = {
    de: ["wer", "was", "wo", "wann", "warum", "wie", "wieso", "weshalb", "woher", "wohin", "welche", "welcher", "welches", "welchem", "welchen"],
    en: ["who", "what", "where", "when", "why", "how", "which", "whose", "whom"],
};
const DE_VERB_FIRST = ["ist", "sind", "hat", "hast", "haben", "kann", "kannst", "können", "wird", "wirst", "werden", "soll", "sollst", "sollen", "darf", "darfst", "dürfen", "muss", "musst", "müssen", "war", "warst", "waren", "hatte", "hattest", "hatten", "würde", "würdest", "würden", "möchte", "möchtest", "möchten"];
const EN_AUX_FIRST = ["is", "are", "am", "was", "were", "do", "does", "did", "has", "have", "had", "can", "could", "will", "would", "shall", "should", "may", "might", "must"];
function esc(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
// ── Core functions ─────────────────────────────────────────────────────────
function removeFillWords(text, lang) {
    let r = text;
    for (const w of FILL_WORDS[lang]) {
        r = w.includes(" ")
            ? r.replace(new RegExp(`(^|[.!?]\\s+)${esc(w)}\\s*`, "gi"), "$1")
            : r.replace(new RegExp(`(^|[.!?]\\s+)${esc(w)}\\b[,]?\\s*`, "gi"), "$1");
    }
    return r.replace(/ {2,}/g, " ").trim();
}
function capitalizeFirstSentence(text) {
    let r = text.replace(/([.!?]\s+)([a-zäöüéèêàáâ])/g, (_, s, c) => s + c.toUpperCase());
    return r.length > 0 ? r[0].toUpperCase() + r.slice(1) : r;
}
function addPunctuation(text, lang) {
    const qw = QUESTION_WORDS[lang];
    const aux = lang === "de" ? DE_VERB_FIRST : EN_AUX_FIRST;
    return text.split(/(?<=[.!?])\s+/).map((p) => {
        const t = p.trimEnd();
        if (/[.!?]$/.test(t) || !t)
            return p;
        const first = t.split(/\s+/)[0].toLowerCase().replace(/[,;:]$/, "");
        return (qw.includes(first) || aux.includes(first)) ? t + "?" : t + ".";
    }).join(" ");
}
// ── Voice commands (extended for code) ─────────────────────────────────────
function handleVoiceCommands(text) {
    let r = text;
    // Delete last word
    if (/lösche letztes wort|delete last word/i.test(r)) {
        r = r.replace(/\s*(?:lösche letztes wort|delete last word)\s*/gi, "");
        r = r.replace(/\s*\S+\s*$/, "");
    }
    // Structural
    r = r.replace(/\s*(?:neuer absatz|new paragraph)\s*/gi, "\n\n");
    r = r.replace(/\s*(?:neue zeile|new line|neue linie)\s*/gi, "\n");
    r = r.replace(/\s*(?:neuer block|new block)\s*/gi, "\n\n");
    // Punctuation
    r = r.replace(/\s*(?:ausrufezeichen|exclamation mark)\s*/gi, "! ");
    r = r.replace(/\s*(?:fragezeichen|question mark)\s*/gi, "? ");
    r = r.replace(/\s*(?:doppelpunkt|colon)\s*/gi, ": ");
    r = r.replace(/\s*(?:(?<=\s|^)semikolon(?=\s|$)|semicolon)\s*/gi, "; ");
    r = r.replace(/\s*(?:(?<=\s|^)punkt(?=\s|$)|period)\s*/gi, ". ");
    r = r.replace(/\s*(?:(?<=\s|^)komma(?=\s|$)|comma)\s*/gi, ", ");
    // Code-specific brackets & operators
    r = r.replace(/\s*(?:geschweifte klammer auf|open brace|curly open)\s*/gi, " { ");
    r = r.replace(/\s*(?:geschweifte klammer zu|close brace|curly close)\s*/gi, " } ");
    r = r.replace(/\s*(?:runde klammer auf|open paren|parenthesis open)\s*/gi, "(");
    r = r.replace(/\s*(?:runde klammer zu|close paren|parenthesis close)\s*/gi, ") ");
    r = r.replace(/\s*(?:eckige klammer auf|open bracket|square open)\s*/gi, "[");
    r = r.replace(/\s*(?:eckige klammer zu|close bracket|square close)\s*/gi, "] ");
    r = r.replace(/\s*(?:ist gleich|triple equals|strict equals)\s*/gi, " === ");
    r = r.replace(/\s*(?:(?<=\s|^)gleich(?=\s|$)|equals)\s*/gi, " = ");
    r = r.replace(/\s*(?:pfeil|arrow)\s*/gi, " => ");
    // Cleanup
    r = r.replace(/ +([.!?,;:\])])/g, "$1");
    r = r.replace(/ +\n/g, "\n");
    return r.trimEnd();
}
// ── Code detection ─────────────────────────────────────────────────────────
const CODE_KEYWORDS = /\b(if|else|for|while|do|switch|case|return|function|const|let|var|class|import|export|from|async|await|try|catch|finally|throw|new|this|super|extends|implements|interface|type|enum|def|print|self|lambda|yield|match|fn|pub|mod|use|struct|impl|trait|mut|loop|break|continue)\b/;
function looksLikeCode(text) {
    return CODE_KEYWORDS.test(text);
}
function processText(raw, language, opts) {
    if (!raw.trim())
        return raw;
    const lang = language.startsWith("de") ? "de" : "en";
    let t = raw;
    if (opts.voiceCommands)
        t = handleVoiceCommands(t);
    // Skip natural-language processing if it looks like code
    if (looksLikeCode(t))
        return t;
    if (opts.removeFillWords)
        t = removeFillWords(t, lang);
    t = addPunctuation(t, lang);
    if (opts.autoCapitalization)
        t = capitalizeFirstSentence(t);
    return t;
}
//# sourceMappingURL=textProcessor.js.map