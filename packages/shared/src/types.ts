export interface TranscriptionResult {
  text: string;
  timestamp: number;
  isFinal: boolean;
}

export interface TextProcessorOptions {
  removeFillWords: boolean;
  autoCapitalization: boolean;
  voiceCommands: boolean;
  autoNumberFormatting: boolean;
  autoPunctuation: boolean;
  terminalMode: boolean;
}
