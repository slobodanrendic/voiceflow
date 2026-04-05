import * as vscode from "vscode";
import { looksLikeCode } from "./textProcessor";

// ── Comment syntax per language ────────────────────────────────────────────

interface CommentSyntax {
  line: string;
  blockStart?: string;
  blockEnd?: string;
}

const COMMENT_MAP: Record<string, CommentSyntax> = {
  javascript:  { line: "//", blockStart: "/*", blockEnd: "*/" },
  typescript:  { line: "//", blockStart: "/*", blockEnd: "*/" },
  javascriptreact:  { line: "//", blockStart: "/*", blockEnd: "*/" },
  typescriptreact:  { line: "//", blockStart: "/*", blockEnd: "*/" },
  java:        { line: "//", blockStart: "/*", blockEnd: "*/" },
  c:           { line: "//", blockStart: "/*", blockEnd: "*/" },
  cpp:         { line: "//", blockStart: "/*", blockEnd: "*/" },
  csharp:      { line: "//", blockStart: "/*", blockEnd: "*/" },
  go:          { line: "//", blockStart: "/*", blockEnd: "*/" },
  rust:        { line: "//", blockStart: "/*", blockEnd: "*/" },
  swift:       { line: "//", blockStart: "/*", blockEnd: "*/" },
  kotlin:      { line: "//", blockStart: "/*", blockEnd: "*/" },
  php:         { line: "//", blockStart: "/*", blockEnd: "*/" },
  python:      { line: "#" },
  ruby:        { line: "#" },
  shellscript: { line: "#" },
  yaml:        { line: "#" },
  perl:        { line: "#" },
  r:           { line: "#" },
  html:        { line: "", blockStart: "<!--", blockEnd: "-->" },
  xml:         { line: "", blockStart: "<!--", blockEnd: "-->" },
  css:         { line: "", blockStart: "/*", blockEnd: "*/" },
  scss:        { line: "//", blockStart: "/*", blockEnd: "*/" },
  less:        { line: "//", blockStart: "/*", blockEnd: "*/" },
  sql:         { line: "--", blockStart: "/*", blockEnd: "*/" },
  lua:         { line: "--", blockStart: "--[[", blockEnd: "]]" },
};

function getCommentSyntax(languageId: string): CommentSyntax {
  return COMMENT_MAP[languageId] ?? { line: "//", blockStart: "/*", blockEnd: "*/" };
}

// ── Docstring syntax per language ──────────────────────────────────────────

interface DocSyntax {
  start: string;
  prefix: string;
  end: string;
  paramTag: string;
  returnTag: string;
}

const DOC_MAP: Record<string, DocSyntax> = {
  javascript:      { start: "/**", prefix: " * ", end: " */", paramTag: "@param", returnTag: "@returns" },
  typescript:      { start: "/**", prefix: " * ", end: " */", paramTag: "@param", returnTag: "@returns" },
  javascriptreact: { start: "/**", prefix: " * ", end: " */", paramTag: "@param", returnTag: "@returns" },
  typescriptreact: { start: "/**", prefix: " * ", end: " */", paramTag: "@param", returnTag: "@returns" },
  java:            { start: "/**", prefix: " * ", end: " */", paramTag: "@param", returnTag: "@return" },
  python:          { start: '"""', prefix: "", end: '"""', paramTag: ":param", returnTag: ":return:" },
  rust:            { start: "", prefix: "/// ", end: "", paramTag: "* `", returnTag: "Returns" },
};

function getDocSyntax(languageId: string): DocSyntax {
  return DOC_MAP[languageId] ?? DOC_MAP.javascript;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function getIndentation(line: string): string {
  const match = line.match(/^(\s*)/);
  return match ? match[1] : "";
}

/** Try to extract parameter names from the line below the cursor (function signature). */
function extractParams(document: vscode.TextDocument, line: number): string[] {
  // Look at the next few lines for a function signature
  for (let i = line; i < Math.min(line + 3, document.lineCount); i++) {
    const text = document.lineAt(i).text;
    const match = text.match(/\(([^)]*)\)/);
    if (match) {
      return match[1]
        .split(",")
        .map((p) => p.trim().split(/[\s:=]/)[0].replace(/[*&]/g, ""))
        .filter((p) => p && p !== "self" && p !== "this");
    }
  }
  return [];
}

function isInsideComment(document: vscode.TextDocument, position: vscode.Position): boolean {
  const line = document.lineAt(position.line).text;
  const syntax = getCommentSyntax(document.languageId);
  const before = line.slice(0, position.character);

  if (syntax.line && before.trimStart().startsWith(syntax.line)) return true;
  if (syntax.blockStart) {
    // Simple heuristic: check if we're between block comment delimiters
    const textBefore = document.getText(new vscode.Range(0, 0, position.line, position.character));
    const opens = (textBefore.match(new RegExp(escRe(syntax.blockStart), "g")) ?? []).length;
    const closes = (textBefore.match(new RegExp(escRe(syntax.blockEnd!), "g")) ?? []).length;
    if (opens > closes) return true;
  }
  return false;
}

function isInsideString(document: vscode.TextDocument, position: vscode.Position): boolean {
  const line = document.lineAt(position.line).text;
  const before = line.slice(0, position.character);
  let inSingle = false, inDouble = false, inBacktick = false;
  for (let i = 0; i < before.length; i++) {
    const ch = before[i];
    if (ch === "'" && !inDouble && !inBacktick && before[i - 1] !== "\\") inSingle = !inSingle;
    else if (ch === '"' && !inSingle && !inBacktick && before[i - 1] !== "\\") inDouble = !inDouble;
    else if (ch === "`" && !inSingle && !inDouble) inBacktick = !inBacktick;
  }
  return inSingle || inDouble || inBacktick;
}

function isEmptyLineAfterFunction(document: vscode.TextDocument, position: vscode.Position): boolean {
  const currentLine = document.lineAt(position.line).text.trim();
  if (currentLine !== "") return false;
  // Check previous non-empty line
  for (let i = position.line - 1; i >= 0; i--) {
    const text = document.lineAt(i).text.trim();
    if (!text) continue;
    return /(?:function |def |fn |pub fn |class |interface |type )/.test(text) ||
      /\)\s*[:{]?\s*$/.test(text);
  }
  return false;
}

function escRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ── Public API ─────────────────────────────────────────────────────────────

export function insertAtCursor(editor: vscode.TextEditor, text: string): Thenable<boolean> {
  const mode = vscode.workspace.getConfiguration("voiceflow").get<string>("insertMode", "cursor");

  return editor.edit((editBuilder) => {
    if (mode === "replace" && !editor.selection.isEmpty) {
      editBuilder.replace(editor.selection, text);
    } else if (mode === "newLine") {
      const line = editor.selection.active.line;
      const lineEnd = editor.document.lineAt(line).range.end;
      const indent = getIndentation(editor.document.lineAt(line).text);
      editBuilder.insert(lineEnd, "\n" + indent + text);
    } else {
      editBuilder.insert(editor.selection.active, text);
    }
  });
}

export function insertAsComment(editor: vscode.TextEditor, text: string): Thenable<boolean> {
  const syntax = getCommentSyntax(editor.document.languageId);
  const indent = getIndentation(editor.document.lineAt(editor.selection.active.line).text);
  const lines = text.split("\n");

  let formatted: string;
  if (lines.length === 1 && syntax.line) {
    formatted = `${indent}${syntax.line} ${text}`;
  } else if (syntax.blockStart && syntax.blockEnd) {
    const inner = lines.map((l) => `${indent} * ${l}`).join("\n");
    formatted = `${indent}${syntax.blockStart}\n${inner}\n${indent} ${syntax.blockEnd}`;
  } else {
    formatted = lines.map((l) => `${indent}${syntax.line} ${l}`).join("\n");
  }

  return editor.edit((eb) => {
    const pos = editor.selection.active;
    const lineStart = new vscode.Position(pos.line, 0);
    const lineEnd = editor.document.lineAt(pos.line).range.end;
    const currentLine = editor.document.lineAt(pos.line).text.trim();
    if (currentLine === "") {
      eb.replace(new vscode.Range(lineStart, lineEnd), formatted);
    } else {
      eb.insert(lineEnd, "\n" + formatted);
    }
  });
}

export function insertAsDocstring(editor: vscode.TextEditor, text: string): Thenable<boolean> {
  const doc = getDocSyntax(editor.document.languageId);
  const pos = editor.selection.active;
  const indent = getIndentation(editor.document.lineAt(pos.line).text);
  const params = extractParams(editor.document, pos.line);

  const parts: string[] = [];

  if (doc.start) parts.push(`${indent}${doc.start}`);
  for (const line of text.split("\n")) {
    parts.push(`${indent}${doc.prefix}${line}`);
  }
  if (params.length > 0) {
    parts.push(`${indent}${doc.prefix}`);
    for (const p of params) {
      if (editor.document.languageId === "python") {
        parts.push(`${indent}${doc.prefix}${doc.paramTag} ${p}: `);
      } else if (editor.document.languageId === "rust") {
        parts.push(`${indent}${doc.prefix}${doc.paramTag}${p}\` - `);
      } else {
        parts.push(`${indent}${doc.prefix}${doc.paramTag} {*} ${p} `);
      }
    }
  }
  if (doc.end) parts.push(`${indent}${doc.end}`);

  const formatted = parts.join("\n");

  return editor.edit((eb) => {
    const lineStart = new vscode.Position(pos.line, 0);
    const currentLine = editor.document.lineAt(pos.line).text.trim();
    if (currentLine === "") {
      eb.insert(lineStart, formatted + "\n");
    } else {
      eb.insert(lineStart, formatted + "\n");
    }
  });
}

export function smartInsert(editor: vscode.TextEditor, text: string): Thenable<boolean> {
  const doc = editor.document;
  const pos = editor.selection.active;

  if (looksLikeCode(text)) {
    return insertAtCursor(editor, text);
  }
  if (isInsideComment(doc, pos)) {
    return insertAtCursor(editor, text);
  }
  if (isInsideString(doc, pos)) {
    return insertAtCursor(editor, text);
  }
  if (isEmptyLineAfterFunction(doc, pos)) {
    return insertAsDocstring(editor, text);
  }
  return insertAtCursor(editor, text);
}
