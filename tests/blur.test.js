const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { parseLines, buildCSS } = require("../blur-rules.js");

test("multiline values are trimmed, deduplicated, and blank lines ignored", () => {
  assert.deepEqual(parseLines(" sub-text\r\n\r\nfield-value\nsub-text \n"), ["sub-text", "field-value"]);
});

test("matches each class token and exact ID independently", () => {
  assert.equal(buildCSS({ enabled: true, classes: "sub-text\nfield-value", ids: "private" }),
    '[class~="sub-text"],\n[class~="field-value"],\n[id="private"] { filter: blur(16px) !important; }');
});

test("literal special characters cannot introduce selectors or CSS declarations", () => {
  assert.equal(buildCSS({ enabled: true, classes: "md:text-xl", ids: 'a"],body{display:none}/*\\' }),
    '[class~="md:text-xl"],\n[id="a\\"],body{display:none}/*\\\\"] { filter: blur(16px) !important; }');
});

test("stop and reset produce no blur rules without changing the supplied inputs", () => {
  const settings = { enabled: false, classes: "secret", ids: "private" };
  assert.equal(buildCSS(settings), "");
  assert.equal(settings.classes, "secret");
  assert.equal(buildCSS({ enabled: false, classes: "", ids: "" }), "");
});

test("invalid class lists are rejected and empty lists produce no CSS", () => {
  assert.throws(() => buildCSS({ enabled: true, classes: "two classes" }), /single class name/);
  assert.equal(buildCSS({ enabled: true, classes: "\n", ids: "" }), "");
});

function createWorker(storage = {}) {
  let listener;
  let onRemoved;
  const calls = [];
  const chrome = {
    storage: { session: {
      get: async key => ({ [key]: storage[key] }),
      set: async values => Object.assign(storage, values),
      remove: async key => { delete storage[key]; }
    } },
    runtime: {
      getURL: file => `chrome-extension://test/${file}`,
      onMessage: { addListener: callback => { listener = callback; } }
    },
    scripting: {
      insertCSS: async options => { calls.push({ type: "insert", ...options }); },
      removeCSS: async options => { calls.push({ type: "remove", ...options }); }
    },
    tabs: {
      sendMessage: async () => ({ applied: true }),
      onRemoved: { addListener: callback => { onRemoved = callback; } },
      onReplaced: { addListener: () => {} }
    }
  };
  const context = vm.createContext({ chrome, importScripts: () => {}, BlurRules: { buildCSS } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../background.js"), "utf8"), context);
  return {
    calls,
    closeTab: tabId => onRemoved(tabId),
    request: (message, sender = { url: "chrome-extension://test/popup.html" }) =>
      new Promise(resolve => listener(message, sender, resolve))
  };
}

test("settings survive worker restart and navigation but remain isolated by tab", async () => {
  const storage = {};
  let worker = createWorker(storage);
  const settings = { classes: "secret\nprivate", ids: "account", enabled: true };
  assert.equal((await worker.request({ type: "set", tabId: 12, settings })).applied, true);
  worker = createWorker(storage);
  for (const documentId of ["original", "refreshed", "other-site"]) {
    const response = await worker.request({ type: "sync", previousCSS: "" }, { tab: { id: 12 }, documentId });
    assert.equal(response.css, buildCSS(settings));
    assert.equal(worker.calls.at(-1).target.documentIds[0], documentId);
    assert.equal(worker.calls.at(-1).origin, "USER");
  }
  const otherTab = await worker.request({ type: "sync", previousCSS: "" }, { tab: { id: 13 }, documentId: "other-tab" });
  assert.equal(otherTab.css, "");
  worker.closeTab(12);
  assert.equal(storage["tab:12"], undefined);
});

test("Stop preserves values and removes CSS; Reset clears values", async () => {
  const worker = createWorker();
  const settings = { classes: "secret", ids: "private", enabled: true };
  await worker.request({ type: "set", tabId: 12, settings });
  const originalCSS = buildCSS(settings);
  await worker.request({ type: "set", tabId: 12, settings: { ...settings, enabled: false } });
  const stopped = await worker.request({ type: "get", tabId: 12 });
  assert.equal(stopped.settings.classes, "secret");
  assert.equal(stopped.settings.ids, "private");
  const response = await worker.request({ type: "sync", previousCSS: originalCSS }, { tab: { id: 12 }, documentId: "page" });
  assert.equal(response.css, "");
  assert.equal(worker.calls.at(-1).type, "remove");
  assert.equal(worker.calls.at(-1).css, originalCSS);
  await worker.request({ type: "set", tabId: 12, settings: { classes: "", ids: "", enabled: false } });
  const reset = await worker.request({ type: "get", tabId: 12 });
  assert.equal(reset.settings.classes, "");
  assert.equal(reset.settings.ids, "");
  assert.equal(reset.settings.enabled, false);
});

test("unchanged rules do not accumulate and changed rules replace old CSS", async () => {
  const worker = createWorker();
  const settings = { classes: "secret", ids: "", enabled: true };
  await worker.request({ type: "set", tabId: 12, settings });
  const sender = { tab: { id: 12 }, documentId: "page" };
  const oldCSS = buildCSS(settings);
  await worker.request({ type: "sync", previousCSS: oldCSS }, sender);
  assert.equal(worker.calls.length, 0);
  await worker.request({ type: "set", tabId: 12, settings: { ...settings, ids: "account" } });
  await worker.request({ type: "sync", previousCSS: oldCSS }, sender);
  assert.deepEqual(worker.calls.map(call => call.type), ["remove", "insert"]);
});

test("page scripts cannot change tab settings", async () => {
  const worker = createWorker();
  const response = await worker.request({ type: "set", tabId: 12, settings: { enabled: true } },
    { tab: { id: 12 }, documentId: "page", url: "https://example.com/" });
  assert.equal(response.error, "Unsupported request.");
});