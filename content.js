(() => {
  if (globalThis.liveBlurContentInstalled) return;
  globalThis.liveBlurContentInstalled = true;

  let previousCSS = "";
  let pending = Promise.resolve();

  function sync() {
    pending = pending.catch(() => {}).then(async () => {
      const response = await chrome.runtime.sendMessage({ type: "sync", previousCSS });
      if (response.error) throw new Error(response.error);
      previousCSS = response.css;
    });
    return pending;
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type !== "refresh") return;
    sync().then(() => sendResponse({ applied: true }), error => sendResponse({ error: error.message }));
    return true;
  });

  window.addEventListener("pageshow", event => {
    if (event.persisted) sync().catch(() => {});
  });

  sync().catch(() => {});
})();