import { describe, it, expect } from "vitest";
import {
  handleVoiceCommands,
  looksLikeCode,
  processText,
  removeFillWords,
  capitalizeFirstSentence,
  addPunctuation,
} from "../textProcessor";

describe("handleVoiceCommands — code extensions", () => {
  it("converts 'geschweifte Klammer auf' to '{'", () => {
    expect(handleVoiceCommands("function geschweifte klammer auf")).toContain("{");
  });

  it("converts 'geschweifte Klammer zu' to '}'", () => {
    expect(handleVoiceCommands("geschweifte klammer zu")).toContain("}");
  });

  it("converts 'runde Klammer auf' to '('", () => {
    expect(handleVoiceCommands("runde klammer auf")).toBe("(");
  });

  it("converts 'runde Klammer zu' to ')'", () => {
    expect(handleVoiceCommands("runde klammer zu")).toContain(")");
  });

  it("converts 'eckige Klammer auf' to '['", () => {
    expect(handleVoiceCommands("eckige klammer auf")).toBe("[");
  });

  it("converts 'gleich' to '='", () => {
    expect(handleVoiceCommands("x gleich 5")).toBe("x = 5");
  });

  it("converts 'ist gleich' to '==='", () => {
    expect(handleVoiceCommands("x ist gleich y")).toBe("x === y");
  });

  it("converts 'Pfeil' to '=>'", () => {
    expect(handleVoiceCommands("x pfeil y")).toBe("x => y");
  });

  it("converts 'Semikolon' to ';'", () => {
    expect(handleVoiceCommands("return x Semikolon")).toBe("return x;");
  });

  it("converts 'neuer Block' to double newline", () => {
    expect(handleVoiceCommands("code neuer Block more")).toBe("code\n\nmore");
  });

  // Original voice commands still work
  it("inserts period for 'Punkt'", () => {
    expect(handleVoiceCommands("das ist gut Punkt")).toBe("das ist gut.");
  });

  it("inserts comma for 'Komma'", () => {
    expect(handleVoiceCommands("erstens Komma zweitens")).toBe("erstens, zweitens");
  });

  it("inserts newline for 'neue Zeile'", () => {
    expect(handleVoiceCommands("eins neue Zeile zwei")).toBe("eins\nzwei");
  });

  it("deletes last word", () => {
    expect(handleVoiceCommands("hallo welt lösche letztes Wort")).toBe("hallo");
  });
});

describe("looksLikeCode", () => {
  it("detects 'function'", () => {
    expect(looksLikeCode("function hello")).toBe(true);
  });

  it("detects 'const'", () => {
    expect(looksLikeCode("const x = 5")).toBe(true);
  });

  it("detects 'if'", () => {
    expect(looksLikeCode("if x > 0")).toBe(true);
  });

  it("detects Python 'def'", () => {
    expect(looksLikeCode("def hello():")).toBe(true);
  });

  it("detects Rust 'fn'", () => {
    expect(looksLikeCode("fn main()")).toBe(true);
  });

  it("does not flag natural language", () => {
    expect(looksLikeCode("das ist ein Test")).toBe(false);
  });

  it("does not flag simple text", () => {
    expect(looksLikeCode("hello world")).toBe(false);
  });
});

describe("processText", () => {
  const opts = { removeFillWords: true, autoCapitalization: true, voiceCommands: true };

  it("processes German text with fill words", () => {
    expect(processText("äh wie heißt du", "de-DE", opts)).toBe("Wie heißt du?");
  });

  it("skips NLP processing for code-like text", () => {
    const result = processText("const x gleich 5", "en-US", opts);
    // Voice command 'gleich' → '=' applied, but no capitalization/punctuation
    expect(result).toBe("const x = 5");
  });

  it("applies voice commands before code detection", () => {
    const result = processText("function hello runde klammer auf runde klammer zu geschweifte klammer auf", "en-US", opts);
    expect(result).toContain("function");
    expect(result).toContain("(");
    expect(result).toContain("{");
  });
});

describe("removeFillWords", () => {
  it("removes German fill words at sentence start", () => {
    expect(removeFillWords("ähm das ist gut", "de")).toBe("das ist gut");
  });

  it("does not remove fill words mid-sentence", () => {
    expect(removeFillWords("das ist halt so", "de")).toBe("das ist halt so");
  });

  it("removes English fill words at start", () => {
    expect(removeFillWords("um I think", "en")).toBe("I think");
  });
});

describe("capitalizeFirstSentence", () => {
  it("capitalizes first character", () => {
    expect(capitalizeFirstSentence("hello")).toBe("Hello");
  });

  it("capitalizes after period", () => {
    expect(capitalizeFirstSentence("one. two")).toBe("One. Two");
  });
});

describe("addPunctuation", () => {
  it("adds period to statement", () => {
    expect(addPunctuation("das ist gut", "de")).toBe("das ist gut.");
  });

  it("adds question mark for question words", () => {
    expect(addPunctuation("what is this", "en")).toBe("what is this?");
  });
});
