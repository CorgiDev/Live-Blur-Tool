const classes = document.getElementById("classes");
const ids = document.getElementById("ids");
const status = document.getElementById("status");
const state = document.getElementById("state");
const buttons = [...document.querySelectorAll("button")];
let tabId;

function showStatus(text, error = false) {
  status.textContent = text;
  status.dataset.error = String(error);
}

function showState(settings) {
  state.textContent = settings.enabled ? "Blur on" : "Off";
  state.dataset.enabled = String(settings.enabled);
}

async function request(message) {
  const response = await chrome.runtime.sendMessage({ ...message, tabId });
  if (response.error) throw new Error(response.error);
  return response;
}

async function save(action) {
  buttons.forEach(button => { button.disabled = true; });
  try {
    const settings = {
      classes: action === "reset" ? "" : classes.value,
      ids: action === "reset" ? "" : ids.value,
      enabled: action === "submit"
    };
    if (settings.enabled && !BlurRules.parseLines(settings.classes).length && !BlurRules.parseLines(settings.ids).length) {
      throw new Error("Enter at least one class or ID.");
    }
    BlurRules.buildCSS(settings);
    const response = await request({ type: "set", settings });
    classes.value = response.settings.classes;
    ids.value = response.settings.ids;
    showState(response.settings);
    showStatus(response.applied
      ? (settings.enabled ? "Blur is active in this tab." : action === "reset" ? "Inputs cleared. Blur is off." : "Blur is off. Inputs kept.")
      : "Settings saved, but this page could not be updated. Check extension site access or try a regular webpage.", !response.applied);
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
}

document.getElementById("settings").addEventListener("submit", event => {
  event.preventDefault();
  save("submit");
});
document.getElementById("stop").addEventListener("click", () => save("stop"));
document.getElementById("reset").addEventListener("click", () => save("reset"));

(async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("No active tab is available.");
    tabId = tab.id;
    const { settings } = await request({ type: "get" });
    classes.value = settings.classes;
    ids.value = settings.ids;
    showState(settings);
    showStatus(settings.enabled ? "Blur is enabled for this tab." : "Blur is off.");
    buttons.forEach(button => { button.disabled = false; });
  } catch (error) {
    showStatus(error.message, true);
  }
})();