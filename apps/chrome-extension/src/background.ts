// Service worker — handles keyboard shortcut, messaging, and dictation window

let dictationWindowId: number | undefined;

// ── Onboarding on first install ──────────────────────────────────────────────

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    chrome.tabs.create({ url: chrome.runtime.getURL("onboarding.html") });
  }
});

function isScriptableTab(tab: chrome.tabs.Tab): boolean {
  return !!tab.url && /^https?:\/\//.test(tab.url);
}

function safeSendMessage(
  tabId: number,
  msg: unknown,
  callback?: (response: any) => void,
) {
  try {
    chrome.tabs.sendMessage(tabId, msg, (response) => {
      if (chrome.runtime.lastError) {
        callback?.(undefined);
        return;
      }
      callback?.(response);
    });
  } catch {
    callback?.(undefined);
  }
}

// ── Dictation window management ───────────────────────────────────────────

function isDictationWindowOpen(): Promise<boolean> {
  if (dictationWindowId === undefined) return Promise.resolve(false);
  return new Promise((resolve) => {
    chrome.windows.get(dictationWindowId!, (win) => {
      if (chrome.runtime.lastError || !win) {
        dictationWindowId = undefined;
        resolve(false);
      } else {
        resolve(true);
      }
    });
  });
}

function openDictationWindow(): Promise<void> {
  return new Promise(async (resolve) => {
    const isOpen = await isDictationWindowOpen();
    if (isOpen) {
      chrome.windows.update(dictationWindowId!, { focused: true });
      resolve();
      return;
    }
    chrome.windows.create(
      {
        url: chrome.runtime.getURL("dictation.html"),
        type: "popup",
        width: 400,
        height: 280,
        focused: true,
        top: 50,
        left: 50,
      },
      (win) => {
        dictationWindowId = win?.id;
        resolve();
      },
    );
  });
}

function sendToDictationWindow(msg: unknown) {
  if (dictationWindowId === undefined) return;
  chrome.windows.get(dictationWindowId, { populate: true }, (win) => {
    if (chrome.runtime.lastError || !win?.tabs) return;
    for (const tab of win.tabs) {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, msg, () => {
          // Ignore errors — tab may not be ready yet
          if (chrome.runtime.lastError) { /* noop */ }
        });
      }
    }
  });
}

// ── Track dictation window closure ────────────────────────────────────────

chrome.windows.onRemoved.addListener((windowId) => {
  if (windowId === dictationWindowId) {
    dictationWindowId = undefined;
  }
});

// ── Keyboard shortcut ─────────────────────────────────────────────────────

chrome.commands.onCommand.addListener(async (command) => {
  if (command === "toggle-recording") {
    const dictOpen = await isDictationWindowOpen();
    if (dictOpen) {
      // Forward to dictation window
      sendToDictationWindow({ type: "toggle-recording" });
    } else {
      // Forward to active tab content script
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs[0];
        if (tab?.id && isScriptableTab(tab)) {
          safeSendMessage(tab.id, { type: "toggle-recording" });
        }
      });
    }
  }
});

// ── Message handling ──────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "get-status") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      if (tab?.id && isScriptableTab(tab)) {
        safeSendMessage(tab.id, { type: "get-status" }, (response) => {
          sendResponse(response ?? { isListening: false });
        });
      } else {
        sendResponse({ isListening: false });
      }
    });
    return true; // async response
  }

  if (msg.type === "open-dictation-window") {
    openDictationWindow().then(() => sendResponse({ ok: true }));
    return true;
  }
});
