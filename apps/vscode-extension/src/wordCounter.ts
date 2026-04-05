import * as vscode from "vscode";

const KEY = "voiceflow.wordCount";

interface DayCount {
  date: string;
  words: number;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export class WordCounter {
  private state: vscode.Memento;

  constructor(globalState: vscode.Memento) {
    this.state = globalState;
  }

  add(text: string): void {
    const count = text.trim().split(/\s+/).filter(Boolean).length;
    if (count === 0) return;

    const current = this.getTodayCount();
    const entry: DayCount = { date: today(), words: current + count };
    this.state.update(KEY, entry);
  }

  getTodayCount(): number {
    const entry = this.state.get<DayCount>(KEY);
    if (!entry || entry.date !== today()) return 0;
    return entry.words;
  }
}
