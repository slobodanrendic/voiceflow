"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WordCounter = void 0;
const KEY = "voiceflow.wordCount";
function today() {
    return new Date().toISOString().slice(0, 10);
}
class WordCounter {
    constructor(globalState) {
        this.state = globalState;
    }
    add(text) {
        const count = text.trim().split(/\s+/).filter(Boolean).length;
        if (count === 0)
            return;
        const current = this.getTodayCount();
        const entry = { date: today(), words: current + count };
        this.state.update(KEY, entry);
    }
    getTodayCount() {
        const entry = this.state.get(KEY);
        if (!entry || entry.date !== today())
            return 0;
        return entry.words;
    }
}
exports.WordCounter = WordCounter;
//# sourceMappingURL=wordCounter.js.map