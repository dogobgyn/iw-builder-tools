# script/ — IW-Builder Toolkit userscript

One userscript for Infinite Worlds (infiniteworlds.app and IW's opt-in beta interface), installed with Tampermonkey or Violentmonkey from [the install page](https://iw-builder.github.io/script/). An **IW** button at the bottom left opens its panel: a switch per feature, grouped under Story Mode and Editor Mode (kept in the browser's localStorage under `iw-builder-toolkit`) and the exporters.

| Feature | What it does |
| --- | --- |
| Override Display Mode | Off by default. Replaces IW's colors on every page with the mode picked under the switch: **Light**, **Dim** or **High Contrast**, each a set of color variables read by one themed stylesheet that restyles IW's own classes (Anvil hashes its color variables per page load, so they can't be set directly); pictures and videos keep their real colors. **Inverted** is the earlier light mode (the whole page inverted with hues kept, pictures, videos and color emoji turned back), kept for pages the themes don't cover yet and for the old interface |
| Reading layout | The turn's picture and video fit the window below IW's top bar (measured, so the bottom is never cut off); drag the corner at the bottom right of the picture up to make it smaller (down to 30% of the window, kept in this browser; double-click the corner or press **Full size** in the panel for full size); wider page (2000 px), dialogs (90%) and Illustration details |
| Text size | Panel row under Story Mode: **Normal** (IW's 16 px), **Large** (18 px) or **Larger** (20 px) for the story text, the action you took and the option buttons; kept in this browser |
| Picture follows the text | Moves the picture (and video) down beside the text as you scroll, held back where it would push the footer down |
| Keyboard shortcuts | `1`-`3` options, `4` action box, `5` AI box, `a`/`s` previous/next image, `e` image instructions, `g` generate images, arrows page Community Worlds, `Esc` closes a one-button dialog or leaves a text box; ignored while typing or with Ctrl, Alt or Cmd |
| Enter to submit | On (the default): Enter in the action box or the storyteller box presses **Take action**; Shift+Enter is a new line. Off: Enter is a new line in both boxes, and only the button sends. Either way IW's own Enter handling (which sent only from the action box) is kept from seeing the key |
| Always show secret info | Presses Reveal secret information (Storyteller mode) whenever it appears |
| Close the Discord popup | Presses the close button of IW's Discord invitation |
| Record offered options | Every 1.5 s, once a turn waits for your action, stores `{key, world, character, turn, options, seenAt}` in IndexedDB `iw-options-log` (store `turns`, key `world|character|turn`). Read only. The panel's **Options (n)** downloads them as JSON |
| Wider editor fields | World editor: every Name box (blocks, characters, tracked items, triggers) fills its row, with the button column beside it shrunk to its buttons and the hint below on its own line; the Description and Updating Instructions boxes of a Modify tracked item details effect can be dragged wider as well as taller (400 px to start, up to the row's width). Boxes are recognised by their label and marked with `iwtk-*` classes as the page changes |
| Drag to reorder | World editor: a ⠿ grip on every entry in a list that has up/down arrows (for an entry with a Name: header, a strip down its left edge as far as the hint under the name, dots level with "Name:"; for a condition or effect, a small grip in its top left corner) (keyword blocks, characters, other characters, tracked items and their fields, triggers, a trigger's conditions and effects). Drag it with the mouse or a finger (pointer events, with auto-scroll near the window's edges); a line shows where it will land, Esc cancels. On drop the toolkit presses that entry's own arrow once per place, waiting each time until IW has redrawn the list and the entry shows up one place on (IW redraws the whole list per click: about 0.3 s a step for triggers, several seconds for tracked items). A note shows progress, and the move stops with a message if the list changes underneath it |
| Debug export | Runs [debug/](../debug/)'s exporter |
| Cost export | Runs [cost/](../cost/)'s exporter (Credit activity must be open) |

`window.IWToolkit` gives the same from the console: `on(name)`, `set(name, bool)`, `debugExport()`, `costExport()`, `options.list()`, `options.clear()`.

## Files

- `src/toolkit.js`: the features and the panel. Its opening comment is a module map: which sections each feature needs and which parts are shared, for anyone taking one feature out to use on its own; each section heading names its feature(s).
- `build.mjs`: writes `IW-Builder-Toolkit.user.js` from `src/toolkit.js` and the two exporters' readable sources (`debug/IW-Debug-Exporter-bookmarklet.js`, `cost/IW-Cost-Exporter-bookmarklet.js`), so the bookmarklets and the userscript run the same code. `node script/build.mjs` from the repo root; no dependencies. The `Build userscript` workflow runs it when any source changes and commits the result.
- `IW-Builder-Toolkit.user.js`: the built script (do not edit). Its `@version` is `VERSION` in `build.mjs`, set by hand: raise it with any change users should get, since Tampermonkey's update check (`@updateURL`) installs only a higher version. The `// Updated:` line under the header is the UTC time of the newest commit that touched a source.
- `index.html`: the install page.

## How it works

- Runs at `document-start` in the page itself (`@grant none`), because the debug exporter needs IW's own WebSocket: the script notes the socket (`window.__iwSocket`) the first time IW's page sends on `/_/ws/`, and the debug exporter uses it instead of waiting for the next keep-alive. Nothing is sent or changed by watching.
- The exporters are wrapped unchanged (minus their opening comment) as `IW_EXPORTERS.debug` and `IW_EXPORTERS.cost` and run only from the panel.
- Styles are one `<style>` element per feature, removed when it is switched off, plus one for the text size; the picture height limit is a CSS variable (`--iwtk-pic-max`) set from the top bar's height and the chosen size. The secret-info and Discord checks run on page changes (once per animation frame at most); the picture check every 200 ms.

## Credits and licence

MIT License (the repository's). The reading layout, picture positioning, keyboard shortcuts and Discord-popup closer are adapted from "Infinite Worlds tweaks" by HiEv (MIT License; his copyright notice is kept in the built script). Always showing secret info and the wider page and dialogs are reimplemented from "Thug's IW Display Tweaks" by Thug. The Light, Dim and High Contrast display modes are by ReggieDeane.
