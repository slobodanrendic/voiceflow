// Re-export from the shared package — single source of truth.
// esbuild bundles this at build time, so no runtime dependency on the monorepo.
export {
  processText,
  capitalizeFirstSentence,
  removeFillWords,
  addPunctuation,
  formatNumbers,
  handleVoiceCommands,
} from "../../../packages/shared/src/textProcessor";
export type { TextProcessorOptions } from "../../../packages/shared/src/types";
