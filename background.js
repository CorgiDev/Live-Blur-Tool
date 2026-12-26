importScripts("blur-rules.js");

const emptySettings = { classes: "", ids: "", enabled: false };
const tabKey = tabId => `tab:${tabId}`;

async function getSettings(tabId) {
  const key = tabKey(tabId);
  return (await chrome.storage.session.get(key))[key] || { ...emptySettings };
}

async function handleMessage(message, sender) {
  if (message.type === "sync") {
    if (!sender.tab || !sender.documentId) throw new Error("No page document is available.");
    const settings = await getSettings(sender.tab.id);
    const css = BlurRules.buildCSS(settings);
    const target = { tabId: sender.tab.id, documentIds: [sender.documentId] };
    if (message.previousCSS && message.previousCSS !== css) {
      await chrome.scripting.removeCSS({ target, css: message.previousCSS, origin: "USER" });
    }
    if (css && css !== message.previousCSS) {
      await chrome.scripting.insertCSS({ target, css, origin: "USER" });
    }
    return { css };
  }

  if (sender.url !== chrome.runtime.getURL("popup.html")) throw new Error("Unsupported request.");
  if (!Number.isInteger(message.tabId)) throw new Error("No active tab is available.");
  if (message.type === "get") return { settings: await getSettings(message.tabId) };
  if (message.type !== "set") throw new Error("Unsupported request.");

  const settings = {
    classes: String(message.settings.classes || ""),
    ids: String(message.settings.ids || ""),
    enabled: Boolean(message.settings.enabled)
  };
  BlurRules.buildCSS(settings);
  await chrome.storage.session.set({ [tabKey(message.tabId)]: settings });
  try {
    let response;
    try {
      response = await chrome.tabs.sendMessage(message.tabId, { type: "refresh" });
    } catch (error) {
      await chrome.scripting.executeScript({
        target: { tabId: message.tabId, allFrames: true },
        files: ["content.js"]
      });
      response = await chrome.tabs.sendMessage(message.tabId, { type: "refresh" });
    }
    if (!response?.applied) throw new Error(response?.error || "The page did not confirm the update.");
    if (response?.error) throw new Error(response.error);
    return { settings, applied: true };
  } catch (error) {
    return { settings, applied: false };
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender).then(sendResponse, error => sendResponse({ error: error.message }));
  return true;
});

chrome.tabs.onRemoved.addListener(tabId => {
  chrome.storage.session.remove(tabKey(tabId));
});

chrome.tabs.onReplaced.addListener(async (addedTabId, removedTabId) => {
  const settings = await getSettings(removedTabId);
  await chrome.storage.session.set({ [tabKey(addedTabId)]: settings });
  await chrome.storage.session.remove(tabKey(removedTabId));
  chrome.tabs.sendMessage(addedTabId, { type: "refresh" }).catch(() => {});
});