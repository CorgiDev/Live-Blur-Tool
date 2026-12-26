# Live Blur Tool

A Chrome Manifest V3 extension that blurs elements by class name or ID while you
present or record a tab. Clicking the extension icon opens a resizable-text-friendly popup with
multiline inputs and Submit, Stop Blur, and Reset controls.

## Install

1. Open `chrome://extensions` in Chrome (version 106 or newer).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this repository folder.
4. Pin **Live Blur Tool** from Chrome's Extensions menu.
5. Open an existing webpage and click Submit; no initial page refresh is needed.

No build step, package installation, or server is needed.

## Use

1. Open the webpage you want to blur and click the extension icon.
2. Enter class names in **Classes** and IDs in **IDs**, one value per line.
   - Use literal names without selector prefixes: `field-value`, not `.field-value`;
   - `customer-email`, not `#customer-email`. Names are case-sensitive.
3. Click **Submit**. Every matching element and its contents receive a 16px blur.
4. Click **Stop Blur** to remove the effect while keeping your inputs.
5. Click **Reset** to clear both inputs and remove the effect.

Submit installs the page controller if it is missing from an already-open tab,
then immediately applies your settings. The popup has an explicit wider layout
that grows with text size and scrolls vertically when necessary.

Blank lines are ignored, surrounding whitespace is trimmed, and duplicate entries
are removed when generating rules. A class line must contain one class token;
multiple classes on one line are rejected. IDs are matched exactly. For example,
put `sub-text` and `field-value` on separate lines in Classes.

Settings belong to the selected tab, not the website or every tab. They survive
popup closure, page refresh, navigation to other sites in that same tab, and
extension service-worker suspension. Newly added elements automatically match
the active CSS rules. Other tabs are unaffected. Settings are cleared when a tab
closes or Chrome restarts; Stop Blur preserves inputs for the current session.
Unsubmitted edits are not saved when the popup closes.

## Limitations And Privacy

- **Blur is not secure redaction.** Content remains in the page, DOM, clipboard,
  - and accessibility tree. Large text, images, or shapes may still be recognizable.
  - Confirm the result in your recording preview before sharing sensitive content.
- CSS is restored asynchronously after navigation. Sensitive content can appear
  - briefly before rules are applied. Do not rely on this for zero-exposure recordings.
- Chrome prevents extensions from modifying internal pages (`chrome://`), the
  - Chrome Web Store, and some built-in viewers. File pages require enabling
  - **Allow access to file URLs**; incognito requires separate permission.
- Accessible frames are supported. Shadow DOM internals, canvas-drawn text,
  - native browser UI, and content that lacks a matching class or ID cannot be
  - selected directly. Blurring a matching outer container may cover such content.
- The extension uses user-origin CSS so normal page styles and inline filters
  - do not override it. Blurring an element also temporarily overrides its own filter.
- The interface is Chrome's toolbar popup, which closes when focus leaves it;
  - it does not place an overlay inside the webpage.
- Broad website access is needed to restore blur after navigation across domains.
  - Rules are stored locally in Chrome session storage. No page content is collected
  - or transmitted, and there are no external services or dependencies.

## Development

Run the focused tests with Node.js 20 or newer:

```sh
node --test tests/*.test.js
```

After editing extension files, click **Reload** in `chrome://extensions` and reopen
the popup. Verify first Submit on an already-open tab without refreshing, larger
text sizes, multiple classes/IDs, dynamic content, refresh, same-tab
navigation, tab isolation, Stop Blur, and Reset before recording.
