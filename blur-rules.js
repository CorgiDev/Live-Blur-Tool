(function (root) {
  function parseLines(text) {
    return [...new Set(String(text || "").split(/\r?\n/).map(value => value.trim()).filter(Boolean))];
  }

  function escapeString(value) {
    return value.replace(/["\\\x00-\x1f\x7f]/g, character => {
      if (character === '"' || character === "\\") return "\\" + character;
      return "\\" + character.codePointAt(0).toString(16) + " ";
    });
  }

  function buildCSS(settings) {
    if (!settings.enabled) return "";
    const classes = parseLines(settings.classes);
    if (classes.some(value => /\s/.test(value))) {
      throw new Error("Each class must be a single class name, without spaces.");
    }
    const selectors = [
      ...classes.map(value => `[class~="${escapeString(value)}"]`),
      ...parseLines(settings.ids).map(value => `[id="${escapeString(value)}"]`)
    ];
    return selectors.length ? `${selectors.join(",\n")} { filter: blur(16px) !important; }` : "";
  }

  root.BlurRules = { parseLines, buildCSS };
  if (typeof module !== "undefined") module.exports = root.BlurRules;
})(globalThis);