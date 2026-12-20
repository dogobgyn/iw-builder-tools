// Builds script/IW-Builder-Toolkit.user.js from script/src/toolkit.js and the two exporters' readable sources
// (debug/IW-Debug-Exporter-bookmarklet.js, cost/IW-Cost-Exporter-bookmarklet.js), so the bookmarklets and the
// userscript run the same code. No dependencies: node script/build.mjs from the repo root.
// VERSION is set by hand: raise it with any change users should get, because Tampermonkey installs an update only
// when the number goes up. The date line under the header is the newest commit that touched a source.
import {readFileSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const SOURCES = ['script/src/toolkit.js', 'script/build.mjs', 'debug/IW-Debug-Exporter-bookmarklet.js', 'cost/IW-Cost-Exporter-bookmarklet.js'];
const OUT = 'script/IW-Builder-Toolkit.user.js';
const URL = 'https://iw-builder.github.io/' + OUT;

const VERSION = '1.6.1';

let updated = '';
try { updated = execFileSync('git', ['log', '-1', '--format=%cd', '--date=format-local:%Y-%m-%d %H:%M', '--', ...SOURCES], {encoding: 'utf8', env: {...process.env, TZ: 'UTC'}}).trim(); } catch { /* not a git checkout */ }
if (!updated) updated = new Date().toISOString().slice(0, 16).replace('T', ' ');
const version = VERSION;

// An exporter's source minus its opening comment (the bookmarklet notes), as the body of a function.
const exporter = path => {
  const src = readFileSync(path, 'utf8').replace(/^\/\*[\s\S]*?\*\/\s*/, '');
  new Function(src);
  return '() => {\n' + src.trimEnd().split('\n').map(l => l && '    ' + l).join('\n') + '\n  }';
};
const toolkit = readFileSync('script/src/toolkit.js', 'utf8').replace(/^(\/\/.*\n)+\n?/, '');

const out = `// ==UserScript==
// @name         IW-Builder Toolkit
// @namespace    https://iw-builder.github.io/
// @version      ${version}
// @description  Infinite Worlds reading tweaks (optional display modes: Light, Dim, High Contrast, Inverted; picture beside the text, wider page, keyboard shortcuts, secret info always shown, Discord popup closed), a recorder for each turn's offered options, and the IW-Builder debug and cost exporters. Every feature can be switched off from the IW button. Reading tweaks adapted from "Infinite Worlds tweaks" by HiEv and "Thug's IW Display Tweaks" by Thug.
// @author       UhhWeForgotDre
// @license      MIT
// @match        https://infiniteworlds.app/*
// @match        https://ui-open-beta.infinite-worlds.enterprise.anvil.app/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=infiniteworlds.app
// @run-at       document-start
// @grant        none
// @homepageURL  https://iw-builder.github.io/script/
// @updateURL    ${URL}
// @downloadURL  ${URL}
// ==/UserScript==
// Updated: ${updated} UTC

/* Built by script/build.mjs from script/src/toolkit.js, debug/IW-Debug-Exporter-bookmarklet.js and
 * cost/IW-Cost-Exporter-bookmarklet.js (https://iw-builder.github.io/script/). Edit those, not this file.
 *
 * Credits: the reading layout, picture positioning, keyboard shortcuts and Discord-popup closer are adapted
 * from "Infinite Worlds tweaks" by HiEv (MIT License, below). Always showing secret info and the wider page
 * and dialogs are reimplemented from "Thug's IW Display Tweaks" by Thug. The Light, Dim and High Contrast display
 * modes are by ReggieDeane.
 *
 * MIT License
 *
 * Copyright (c) 2026 IW-Builder
 * Portions copyright (c) HiEv ("Infinite Worlds tweaks")
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without
 * limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the
 * Software, and to permit persons to whom the Software is furnished to do so, subject to the following
 * conditions:
 *
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions
 * of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED
 * TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
 * THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
 * CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
 * DEALINGS IN THE SOFTWARE.
 */

const IW_TOOLKIT_VERSION = '${version}';
// The exporters, each started from the toolkit panel. Their sources are the bookmarklets' (debug/, cost/).
const IW_EXPORTERS = {
  debug: ${exporter('debug/IW-Debug-Exporter-bookmarklet.js')},
  cost: ${exporter('cost/IW-Cost-Exporter-bookmarklet.js')},
};

${toolkit}`;
new Function(out);
writeFileSync(OUT, out);
console.log(OUT + ' ' + version + ' (' + updated + ' UTC), ' + out.length + ' chars');
