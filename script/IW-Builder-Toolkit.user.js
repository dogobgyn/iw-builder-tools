// ==UserScript==
// @name         IW-Builder Toolkit
// @namespace    https://iw-builder.github.io/
// @version      1.6.1
// @description  Infinite Worlds reading tweaks (optional display modes: Light, Dim, High Contrast, Inverted; picture beside the text, wider page, keyboard shortcuts, secret info always shown, Discord popup closed), a recorder for each turn's offered options, and the IW-Builder debug and cost exporters. Every feature can be switched off from the IW button. Reading tweaks adapted from "Infinite Worlds tweaks" by HiEv and "Thug's IW Display Tweaks" by Thug.
// @author       UhhWeForgotDre
// @license      MIT
// @match        https://infiniteworlds.app/*
// @match        https://ui-open-beta.infinite-worlds.enterprise.anvil.app/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=infiniteworlds.app
// @run-at       document-start
// @grant        none
// @homepageURL  https://iw-builder.github.io/script/
// @updateURL    https://iw-builder.github.io/script/IW-Builder-Toolkit.user.js
// @downloadURL  https://iw-builder.github.io/script/IW-Builder-Toolkit.user.js
// ==/UserScript==
// Updated: 2026-12-20 14:04 UTC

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

const IW_TOOLKIT_VERSION = '1.6.1';
// The exporters, each started from the toolkit panel. Their sources are the bookmarklets' (debug/, cost/).
const IW_EXPORTERS = {
  debug: () => {
    (() => {
      if (window.__iwDebugRunning) { alert('IW Debug Exporter is already running.'); return; }
      if (!/(^|\.)infiniteworlds\.app$|\.infinite-worlds\.enterprise\.anvil\.app$/.test(location.hostname)) { alert('Open Infinite Worlds first (infiniteworlds.app or its beta interface), then click the bookmark.'); return; }
      window.__iwDebugRunning = true;
      // Phones and tablets: bigger buttons, and the files are saved by a tap
      // (Share, Save TXT, Save JSON), since mobile browsers block or ask about
      // downloads that don't come from a tap.
      const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;

      // Status box
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;z-index:2147483647;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));max-width:min(340px,calc(100vw - 24px));box-sizing:border-box;padding:12px 14px;border-radius:10px;background:#1b1830;color:#eee;font:14px/1.4 system-ui,sans-serif;box-shadow:0 4px 20px rgba(0,0,0,.5);border:1px solid #6b5fb5';
      const text = document.createElement('div');
      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px';
      const button = label => {
        const b = document.createElement('button');
        b.textContent = label;
        b.style.cssText = 'padding:' + (touch ? '9px 14px;font:15px system-ui,sans-serif' : '3px 10px') + ';border-radius:6px;border:1px solid #888;background:#2a2645;color:#eee;cursor:pointer';
        return b;
      };
      const close = button('Stop and save');
      bar.append(close);
      box.append(text, bar);
      document.body.appendChild(box);
      const say = msg => { text.textContent = 'IW Debug Exporter: ' + msg; };

      // Keep the screen on while it runs: a locked screen or another app in front
      // suspends the tab, and IW's connection drops.
      let lock = null, wentHidden = false;
      function keepAwake() {
        if (stopped || !navigator.wakeLock || document.visibilityState !== 'visible') return;
        navigator.wakeLock.request('screen').then(l => { if (stopped) l.release(); else lock = l; }, () => {});
      }
      function onVisibility() { if (document.hidden) { if (!stopped) wentHidden = true; } else keepAwake(); }
      document.addEventListener('visibilitychange', onVisibility);

      const originalSend = WebSocket.prototype.send;
      const pending = new Map(), late = new Set();
      let socket = null, stopped = false, wrapped = null, original = null, gotSocket;
      const socketReady = new Promise(r => { gotSocket = r; });
      const turns = [];
      let meta = {};

      function finish(msg) {
        stopped = true;
        if (WebSocket.prototype.send === hookedSend) WebSocket.prototype.send = originalSend;
        if (socket && wrapped && socket.onmessage === wrapped) socket.onmessage = original;
        for (const w of pending.values()) clearTimeout(w.timer);
        pending.clear();
        delete window.__iwDebugRunning;
        document.removeEventListener('visibilitychange', onVisibility);
        if (lock) lock.release().catch(() => {});
        lock = null;
        say(msg);
        close.textContent = 'Close';
        close.onclick = () => box.remove();
      }
      close.onclick = () => { if (!stopped) stopRequested = true; };
      let stopRequested = false;

      // Consume replies to our own requests so the IW page never sees them.
      function receive(data) {
        if (typeof data !== 'string' || !(pending.size || late.size)) return false;
        let m; try { m = JSON.parse(data); } catch { return false; }
        if (late.delete(m.id)) return true;
        const w = pending.get(m.id);
        if (!w) return false;
        pending.delete(m.id); clearTimeout(w.timer);
        if (m.response != null) w.resolve(m.response);
        else w.reject(new Error('IW returned an error: ' + JSON.stringify(m.error || m).slice(0, 200)));
        return true;
      }
      function wrap(ws) {
        if (ws.onmessage === wrapped && wrapped) return;
        original = ws.onmessage;
        wrapped = function (e) { if (receive(e.data)) return; if (typeof original === 'function') return original.call(this, e); };
        ws.onmessage = wrapped;
      }
      // Borrow IW's own connection: the next message the page sends (a keep-alive
      // goes out about every 30 seconds) tells us which socket to use.
      function hookedSend(data) {
        if (!socket && this instanceof WebSocket) { socket = this; wrap(this); gotSocket(); }
        return originalSend.call(this, data);
      }
      WebSocket.prototype.send = hookedSend;
      // The IW-Builder Toolkit userscript watches IW's connection from page load and leaves it here, so there is no wait.
      { const known = window.__iwSocket; if (known && known.readyState === WebSocket.OPEN) { socket = known; wrap(known); gotSocket(); } }

      // get_ui_info is what the "Previous turn" / "Next turn" buttons call.
      // change_to_turns_ago is relative to the turn the server is showing:
      // 1 = one turn back, -1 = one turn forward, 0 = stay.
      function call(command, kwargs) {
        return new Promise((resolve, reject) => {
          if (socket.readyState !== WebSocket.OPEN) return reject(new Error('Connection to IW closed. Reload the page and try again.'));
          wrap(socket);
          const id = crypto.randomUUID();
          const timer = setTimeout(() => { pending.delete(id); late.add(id); reject(new Error('IW did not answer in time.')); }, 45000);
          pending.set(id, {resolve, reject, timer});
          originalSend.call(socket, JSON.stringify({type: 'CALL', id, v: 8, args: [], vt_global: [], objects: [], command, kwargs}));
        });
      }
      function step(turnsAgo) {
        return call('get_ui_info', {change_to_turns_ago: turnsAgo, getting_alt_image: false, images_only_just_made: false});
      }

      // Long term memory: what World debug tools > Long term memory shows. The panel
      // asks for it separately (get_turn_long_term_memory), by game id and turn.
      // Games started before IW's memory system have none; one failure stops asking.
      let memoryOff = null;
      async function memory(gameUuid, turn) {
        if (memoryOff) return {available: false, note: memoryOff};
        if (!gameUuid) { memoryOff = 'no game id in the turn view'; return {available: false, note: memoryOff}; }
        try {
          const r = await call('get_turn_long_term_memory', {game_uuid: gameUuid, turn_number: turn});
          if (!r || typeof r !== 'object' || !r.available || !r.summary) {
            memoryOff = 'IW has no long term memory for this game (games started before the memory system have none)';
            return {available: false, note: memoryOff, can_migrate: r && r.can_migrate};
          }
          return {available: true, summary_turn: r.summary_turn, latest_summary_turn: r.latest_summary_turn, recorded: r.recorded,
            editable: r.editable, can_migrate: r.can_migrate, migration: r.migration, summary: r.summary};
        } catch (e) {
          memoryOff = 'could not read the long term memory (' + e.message + ')';
          return {available: false, note: memoryOff};
        }
      }

      // A turn's reply is a list of fields; the prologue's is a named object.
      // Find fields by shape so a reordering in IW shows up as an error, not bad data.
      function view(r) {
        if (!Array.isArray(r)) return {prologue: true, turn: 0, max: r.max_turn_number, title: r.adventure_title, character: r.character_name, prologue_text: r.prologue_text, debug: r.world_debug_tools_data || null};
        const debug = r.find(x => x && typeof x === 'object' && !Array.isArray(x) && 'fired_triggers' in x && 'script_evaluations' in x);
        if (!debug || typeof r[3] !== 'number' || typeof r[4] !== 'number') throw new Error('IW changed its reply format; this exporter needs an update.');
        return {prologue: false, turn: r[3], max: r[4], action: r[0], narration: r[1], title: r[11], character: r[12], secret_info: r[13],
          game_uuid: r[8] && typeof r[8] === 'object' ? r[8].gameUuid : null,
          tracked_items: (r[14] || []).map(t => ({name: t.name, value: t.value, visibility: t.visibility})),
          evaluation: typeof r[24] === 'string' ? r[24] : '', thinking: typeof r[25] === 'string' ? r[25] : '', debug,
          image_info: r.find(x => x && typeof x === 'object' && !Array.isArray(x) && 'imagePromptInfo' in x && 'ageOfImageInTurnsBeforeRequestedTurn' in x)};
      }
      // Image instructions: what the wrench under the image shows. The turn's view
      // carries the image in effect; age 0 means it was generated on this turn, and
      // a file already seen on the turn before is a carried-over image.
      let lastImage = null;
      function image(i) {
        const url = i && (i.imageIDs || [])[i.currentImageIndex || 0];
        if (!url || i.ageOfImageInTurnsBeforeRequestedTurn !== 0 || url === lastImage) return null;
        lastImage = url;
        const p = i.imagePromptInfo || {};
        return {image_url: url, caption: p.illustrationSubject ?? i.imageSubject ?? '', appearance: p.illustrationAppearance ?? '', clothing: p.illustrationClothing ?? '',
          expression: p.illustrationExpression ?? '', setting: p.illustrationSetting ?? ''};
      }
      function record(v) {
        const d = v.debug || {};
        const names = Object.fromEntries((d.trigger_definitions || []).map(t => [t.id, t.name]));
        const blocks = Object.fromEntries((d.instruction_blocks || []).map(b => [b.name, b.content]));
        const evals = (d.script_evaluations || []).map(s => ({trigger: s.trigger_name || names[s.trigger_id] || s.trigger_id, kind: s.kind, status: s.status, effect: s.effect_name, error: s.error}));
        return {
          turn: v.turn, action: v.action, evaluation: v.evaluation, thinking: v.thinking,
          triggers_fired: (d.fired_triggers || []).map(t => ({name: names[t.id] || t.id, count: t.count})),
          active_instruction_blocks: (d.active_instruction_blocks || []).map(n => ({name: n, content: blocks[n] ?? null})),
          matched_lore: d.matched_lorebook_entries || [],
          pawscript: evals,
          pawscript_errors: evals.filter(s => s.error || /error|fail/i.test(s.status || '')),
          world_debug_log: d.world_debug_log || [],
          image_instructions: image(v.image_info),
          // Narration, Secret Info and tracker values are left to IW's own Export story.
          // Per-turn raw fields only; world-wide definitions go once at the top of the JSON.
          raw_debug: {fired_triggers: d.fired_triggers, completed_triggers: d.completed_triggers, script_evaluations: d.script_evaluations, world_debug_log: d.world_debug_log, matched_lorebook_entries: d.matched_lorebook_entries}
        };
      }
      function definitions(v) {
        const d = (v && v.debug) || {};
        return {trigger_definitions: d.trigger_definitions || [], main_instructions: d.main_instructions ?? null,
          lorebook_entries: (d.lorebook_entries || []).map(e => ({name: e.name, keywords: e.keywords})),
          instruction_block_names: (d.instruction_blocks || []).map(b => b.name)};
      }
      // In the JSON, a block's rendered content is kept only on turns where it changed.
      // The long term memory changes only when IW writes a summary, so it is kept in
      // full on the turn it first appears and pointed to (same_as_turn) after that.
      function compactTurns() {
        let prev = {}, memKey = null, memTurn = null;
        return turns.map(t => {
          const blocks = t.active_instruction_blocks.map(b => prev[b.name] === b.content && b.content != null ? {name: b.name, unchanged: true} : b);
          prev = Object.fromEntries(t.active_instruction_blocks.map(b => [b.name, b.content]));
          let mem = t.long_term_memory;
          if (mem && mem.available) {
            const key = JSON.stringify(mem.summary);
            if (key === memKey) mem = {available: true, same_as_turn: memTurn, summary_turn: mem.summary_turn};
            else { memKey = key; memTurn = t.turn; }
          }
          return {...t, active_instruction_blocks: blocks, long_term_memory: mem};
        });
      }

      // Readable text for any memory value: nested objects and lists, indented.
      function outline(v, pad) {
        if (v == null || v === '') return [pad + '(empty)'];
        if (typeof v !== 'object') return String(v).split('\n').map(s => pad + s);
        const entries = Array.isArray(v) ? v.map(x => [null, x]) : Object.entries(v);
        if (!entries.length) return [pad + '(empty)'];
        const L = [];
        for (const [k, x] of entries) {
          const label = k == null ? '- ' : k + ':';
          if (k == null && x != null && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length) {
            // A list item that is an object: "- first: value", the rest lined up under it.
            const inner = outline(x, pad + '  ');
            inner[0] = pad + '- ' + inner[0].slice(pad.length + 2);
            L.push(...inner);
            continue;
          }
          if (x != null && typeof x === 'object' && (Array.isArray(x) ? x.length : Object.keys(x).length)) { L.push(pad + label); L.push(...outline(x, pad + '    ')); }
          else if (typeof x === 'string' && x.includes('\n')) { L.push(pad + label); L.push(...outline(x, pad + '    ')); }
          else L.push(pad + label + (k == null ? '' : ' ') + (x == null || x === '' ? '(empty)' : typeof x === 'object' ? '(empty)' : String(x)));
        }
        return L;
      }
      const MEMORY_SECTIONS = [['story', 'Story'], ['current_situation', 'Current situation'], ['key_moments', 'Key moments'], ['characters', 'Characters'],
        ['plot_threads', 'Plot threads'], ['secrets', 'Secrets'], ['lore', 'Lore'], ['future_notes', 'Future notes']];
      function memoryText(m) {
        const s = m.summary || {}, L = [];
        L.push((m.summary_turn ? 'Summary written after turn ' + m.summary_turn : 'Starting memory (no summary written yet)') +
          (s.as_of_when ? ' (story time: ' + s.as_of_when + ')' : ''));
        const known = new Set(MEMORY_SECTIONS.map(x => x[0]));
        for (const [key, title] of MEMORY_SECTIONS) { L.push('', title + ':'); L.push(...outline(s[key], '    ')); }
        const extra = Object.keys(s).filter(k => !known.has(k) && !k.startsWith('_') && !['format', 'v12_from_start', 'isCharactersOnlyStub', 'as_of_turn', 'as_of_when'].includes(k));
        for (const k of extra) { L.push('', k + ':'); L.push(...outline(s[k], '    ')); }
        return L;
      }

      function txt() {
        const L = [];
        L.push('== ' + (meta.title || 'Infinite Worlds game') + ' - debug export ==', '', 'Character: ' + (meta.character || ''), 'Exported: ' + new Date().toISOString(), 'Turns: ' + turns.length + (meta.complete ? '' : ' (incomplete: ' + meta.reason + ')'), '');
        let prevBlocks = {}, prevMemory = null, prevMemoryTurn = null;
        for (const t of turns) {
          L.push('', '-- Turn ' + t.turn + ' --', '');
          if (t.action) L.push('Action', '------', t.action, '');
          L.push('Evaluation', '----------', t.evaluation || '(none)', '');
          if (t.thinking) L.push('Thinking', '--------', t.thinking, '');
          L.push('Triggers fired', '--------------', t.triggers_fired.length ? t.triggers_fired.map(x => '- ' + x.name + (x.count > 1 ? ' (x' + x.count + ')' : '')).join('\n') : '(none)', '');
          L.push('Active instruction blocks', '-------------------------');
          if (!t.active_instruction_blocks.length) L.push('(none)');
          for (const b of t.active_instruction_blocks) {
            if (b.content == null) L.push('- ' + b.name);
            else if (prevBlocks[b.name] === b.content) L.push('- ' + b.name + ' (unchanged)');
            else L.push('- ' + b.name + ':', b.content.split('\n').map(s => '    ' + s).join('\n'));
          }
          prevBlocks = Object.fromEntries(t.active_instruction_blocks.map(b => [b.name, b.content]));
          L.push('');
          if (t.matched_lore.length) L.push('Lore matched', '------------', t.matched_lore.map(x => '- ' + (typeof x === 'string' ? x : JSON.stringify(x))).join('\n'), '');
          L.push('PawScript', '---------');
          if (!t.pawscript.length) L.push('(nothing ran)');
          for (const s of t.pawscript) L.push('- ' + s.trigger + ' [' + s.kind + (s.effect ? ': ' + s.effect : '') + '] ' + s.status + (s.error ? '  ERROR: ' + (typeof s.error === 'string' ? s.error : JSON.stringify(s.error)) : ''));
          L.push('PawScript errors: ' + t.pawscript_errors.length, '');
          if (t.world_debug_log.length) L.push('World debug log', '---------------', t.world_debug_log.map(x => '- ' + (typeof x === 'string' ? x : JSON.stringify(x))).join('\n'), '');
          const im = t.image_instructions;
          if (im) {
            L.push('Image instructions', '------------------', 'Caption: ' + im.caption, 'Image: ' + im.image_url);
            for (const [k, label] of [['appearance', 'Character data > Appearance'], ['clothing', 'Character data > Clothing'],
              ['expression', 'Situation data > Expression/position'], ['setting', 'Situation data > Setting']])
              L.push(label + ':', String(im[k] || '(empty)').split('\n').map(s => '    ' + s).join('\n'));
            L.push('');
          }
          const m = t.long_term_memory;
          L.push('Long term memory', '----------------');
          if (!m || !m.available) L.push('(' + ((m && m.note) || 'not available') + ')');
          else {
            const key = JSON.stringify(m.summary);
            if (key === prevMemory) L.push('(unchanged since turn ' + prevMemoryTurn + ')');
            else { L.push(...memoryText(m)); prevMemory = key; prevMemoryTurn = t.turn; }
          }
          L.push('');
        }
        return L.join('\n');
      }
      function download(f) {
        const url = URL.createObjectURL(f);
        const a = document.createElement('a');
        a.href = url; a.download = f.name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
      function save(prefix) {
        finish('saving...');
        const out = {'.txt': [txt(), 'text/plain'], '.json': [JSON.stringify({exported_at: new Date().toISOString(), ...meta, turns: compactTurns()}, null, 2), 'application/json']};
        if (window.__iwDebugNoDownload) {
          window.__iwDebugOutput = Object.fromEntries(Object.entries(out).map(([ext, [content]]) => [ext, content]));
          return say(prefix + turns.length + ' turns collected.');
        }
        const slug = (meta.title || 'game').replace(/[^\w.-]+/g, '_').slice(0, 60);
        const base = 'IW-Debug-' + slug + '-' + new Date().toISOString().replaceAll(':', '-').slice(0, 19);
        const files = Object.entries(out).map(([ext, [content, type]]) => new File([content], base + ext, {type}));
        if (!touch) files.forEach(download);
        // Buttons to save (again) by hand; on a phone, also Share (to Files, Drive,
        // a chat app...). Some browsers only share some file types, so Share offers
        // what the browser accepts.
        const saves = files.map(f => { const b = button('Save ' + f.name.split('.').pop().toUpperCase()); b.onclick = () => download(f); return b; });
        const canShare = list => { try { return !!navigator.canShare && navigator.canShare({files: list}); } catch { return false; } };
        const shared = touch && navigator.share ? (canShare(files) ? files : files.filter(f => canShare([f]))) : [];
        if (shared.length) {
          const b = button(shared.length === files.length ? 'Share' : 'Share TXT');
          b.onclick = () => navigator.share({files: shared, title: base}).catch(e => { if (e.name !== 'AbortError') say('Share failed (' + e.message + '). Use the Save buttons.'); });
          saves.unshift(b);
        }
        bar.prepend(...saves);
        say(prefix + turns.length + (touch ? ' turns ready. ' + (shared.length ? 'Share or save' : 'Save') + ' the files below.' : ' turns downloaded as TXT and JSON.'));
      }

      async function run() {
        keepAwake();
        say('waiting for the connection (up to 30 seconds)...' + (touch ? ' Keep this tab in front and the screen on until it says Done.' : ''));
        await socketReady;
        let start, here, reason = '';
        meta = {complete: false};
        try {
          // Where is the game now?
          start = view(await step(0));
          here = start.turn;
          meta.title = start.title; meta.character = start.character; meta.max_turn = start.max;
          if (!start.max) throw new Error('This game has no turns yet.');
          // Walk back to turn 1, then forward one turn at a time.
          let v = view(await step(here >= 1 ? here - 1 : -1));
          here = v.turn;
          if (v.turn !== 1) throw new Error('Could not reach turn 1 (got turn ' + v.turn + ').');
          for (;;) {
            const rec = record(v);
            rec.long_term_memory = await memory(v.game_uuid, v.turn);
            turns.push(rec);
            meta.definitions = definitions(v); // keeps the latest turn's definitions
            say('collected turn ' + v.turn + ' of ' + v.max + '...');
            if (stopRequested) { reason = 'stopped by you'; break; }
            if (v.turn >= v.max) { meta.complete = true; break; }
            v = view(await step(-1));
            here = v.turn;
            await new Promise(r => setTimeout(r, 150));
          }
        } catch (e) {
          reason = e.message;
        }
        // Put the game back on the turn the player was viewing.
        try {
          if (start && here != null && here !== start.turn) {
            const back = view(await step(here - start.turn));
            if (back.turn !== start.turn) reason += ' Warning: the game is now on turn ' + back.turn + '; reload the page.';
          }
        } catch (e) { reason += ' Warning: could not restore the view (' + e.message + '); reload the page before playing.'; }
        if (wentHidden && !meta.complete) reason += ' (The tab left the screen during the export; keep it in front, screen on, until Done.)';
        meta.reason = reason;
        if (memoryOff) meta.long_term_memory_note = memoryOff;
        if (!turns.length) return finish('Failed: ' + (reason || 'nothing collected'));
        save(meta.complete ? 'Done. ' : 'Partial export (' + reason + '). ');
      }
      run();
    })();
  },
  cost: () => {
    (() => {
      if (window.__iwCostsRunning) { alert('IW Cost Exporter is already running.'); return; }
      if (!/(^|\.)infiniteworlds\.app$|\.infinite-worlds\.enterprise\.anvil\.app$/.test(location.hostname)) { alert('Open Infinite Worlds first (infiniteworlds.app or its beta interface), then click the bookmark.'); return; }
      window.__iwCostsRunning = true;

      // Status box
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:320px;padding:12px 14px;border-radius:10px;background:#1b1830;color:#eee;font:14px/1.4 system-ui,sans-serif;box-shadow:0 4px 20px rgba(0,0,0,.5);border:1px solid #6b5fb5';
      const text = document.createElement('div');
      const close = document.createElement('button');
      close.textContent = 'Stop and save';
      close.style.cssText = 'margin-top:8px;padding:3px 10px;border-radius:6px;border:1px solid #888;background:#2a2645;color:#eee;cursor:pointer';
      box.append(text, close);
      document.body.appendChild(box);
      const say = msg => { text.textContent = 'IW Cost Exporter: ' + msg; };

      const originalSend = WebSocket.prototype.send;
      const pending = new Map(), late = new Set();
      let socket, template, stopped = false, wrapped = null, original = null;
      const records = [];

      function finish(msg) {
        stopped = true;
        if (WebSocket.prototype.send === hookedSend) WebSocket.prototype.send = originalSend;
        if (socket && wrapped && socket.onmessage === wrapped) socket.onmessage = original;
        for (const w of pending.values()) clearTimeout(w.timer);
        pending.clear();
        delete window.__iwCostsRunning;
        say(msg);
        close.textContent = 'Close';
        close.onclick = () => box.remove();
      }
      // Stop now and download whatever has been collected so far.
      close.onclick = () => {
        if (stopped) return;
        if (!records.length) return finish('Stopped. Nothing had been collected yet.');
        save(false, 'Stopped. ');
      };

      // DateTime values arrive beside the response in message.objects.
      function applyObjects(message) {
        for (const o of message.objects || []) {
          const p = o.path || [];
          if (p[0] !== 'response' || p.length < 2) continue;
          let t = message.response;
          for (let i = 1; i < p.length - 1 && t != null; i++) t = t[p[i]];
          if (t == null || typeof t !== 'object') continue;
          const key = p[p.length - 1];
          const type = Array.isArray(o.type) ? o.type[0] : o.type;
          if (type === 'DateTime' && typeof o.value === 'string') {
            const d = new Date(o.value.replace(' ', 'T').replace(/(\.\d{3})\d*/, '$1').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
            t[key] = isNaN(d) ? o.value : d.toISOString();
          } else if (t[key] == null) t[key] = o.value;
        }
      }
      // Consume replies to our own requests so IW never sees them.
      function receive(data) {
        if (typeof data !== 'string' || !(pending.size || late.size)) return false;
        let m; try { m = JSON.parse(data); } catch { return false; }
        if (late.delete(m.id)) return true; // reply to a request that already timed out
        const w = pending.get(m.id);
        if (!w) return false;
        pending.delete(m.id); clearTimeout(w.timer);
        if (Array.isArray(m.response)) { applyObjects(m); w.resolve(m.response); }
        else w.reject(new Error('Unexpected reply from IW.'));
        return true;
      }
      function wrap(ws) {
        if (ws.onmessage === wrapped && wrapped) return;
        original = ws.onmessage;
        wrapped = function (e) { if (receive(e.data)) return; if (typeof original === 'function') return original.call(this, e); };
        ws.onmessage = wrapped;
      }
      function hookedSend(data) {
        if (!template && typeof data === 'string') {
          try {
            const m = JSON.parse(data);
            if (m.type === 'CALL' && m.command === 'getRecentCreditTransactions') {
              socket = this; template = m; wrap(this);
              setTimeout(run, 0);
            }
          } catch { /* other traffic */ }
        }
        return originalSend.call(this, data);
      }
      WebSocket.prototype.send = hookedSend;

      function request(offset, limit) {
        return new Promise((resolve, reject) => {
          if (stopped) return reject(new Error('Cancelled.'));
          if (socket.readyState !== WebSocket.OPEN) return reject(new Error('Connection to IW closed. Reload the page and try again.'));
          wrap(socket);
          const id = crypto.randomUUID();
          const timer = setTimeout(() => { pending.delete(id); late.add(id); reject(new Error('IW did not answer in time.')); }, 45000);
          pending.set(id, {resolve, reject, timer});
          originalSend.call(socket, JSON.stringify({...template, id, kwargs: {...template.kwargs, offset, limit, transaction_type: null}}));
        });
      }

      function flatten(v, prefix = '', out = {}) {
        for (const [k, item] of Object.entries(v)) {
          const name = prefix ? prefix + '.' + k : k;
          if (item !== null && typeof item === 'object' && !Array.isArray(item)) flatten(item, name, out);
          else out[name] = Array.isArray(item) ? JSON.stringify(item) : item;
        }
        return out;
      }
      function csv() {
        const rows = records.map((r, i) => flatten({history_index: i, ...r}));
        const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
        if (cols.includes('datetime')) { cols.splice(cols.indexOf('datetime'), 1); cols.splice(1, 0, 'datetime'); }
        const cell = v => {
          let s = v == null ? '' : String(v);
          if (typeof v === 'string' && /^[=+\-@\t\r\n]/.test(s)) s = "'" + s;
          return '"' + s.replaceAll('"', '""') + '"';
        };
        return '﻿' + [cols.map(cell).join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n');
      }
      function download(content, ext, mime) {
        const url = URL.createObjectURL(new Blob([content], {type: mime}));
        const a = document.createElement('a');
        a.href = url; a.download = 'IW-Cost-History-' + new Date().toISOString().replaceAll(':', '-').slice(0, 19) + ext;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }

      async function run() {
        let offset = 0, previous = null, complete = false, reason = '';
        // A slow or dropped reply is retried up to 4 times, with smaller batches and a pause.
        async function fetchBatch() {
          let size = 50;
          for (let attempt = 1; ; attempt++) {
            try { return await request(offset, size); }
            catch (e) {
              if (stopped || attempt > 4 || /closed|Unexpected/.test(e.message)) throw e;
              size = Math.max(10, Math.floor(size / 2));
              say('IW is slow to answer; retrying (' + attempt + '/4) at ' + records.length + ' transactions...');
              await new Promise(r => setTimeout(r, 3000 * attempt));
            }
          }
        }
        try {
          while (!stopped) {
            const batch = await fetchBatch();
            if (!batch.length) { complete = true; break; }
            const sig = JSON.stringify(batch);
            if (sig === previous) throw new Error('IW repeated a batch; stopping.');
            previous = sig;
            records.push(...batch);
            offset += batch.length;
            say('collected ' + records.length + ' transactions...');
            await new Promise(r => setTimeout(r, 300));
          }
        } catch (e) {
          if (stopped) return;
          if (!records.length) return finish('Failed: ' + e.message);
          reason = e.message;
        }
        if (stopped) return;
        save(complete, complete ? 'Done. ' : 'Partial export (' + reason + ' Run the export again to retry). ');
      }
      function save(complete, prefix) {
        finish('saving...'); // stops collection first, so no more records arrive
        download(csv(), '.csv', 'text/csv;charset=utf-8');
        download(JSON.stringify({exported_at: new Date().toISOString(), complete, records}, null, 2), '.json', 'application/json');
        say(prefix + records.length + ' transactions downloaded as CSV and JSON.');
      }

      // Trigger IW's own request: click Show more if the dialog is open.
      const more = [...document.querySelectorAll('a,button,span,div')].find(e => e.children.length === 0 && e.textContent.trim() === 'Show more' && e.offsetParent);
      if (more) { say('starting...'); more.click(); }
      else say('open Credit activity (click your credits balance at the top), then click Show more.');
    })();
  },
};

/* global IW_EXPORTERS */
(() => {
  'use strict';
  if (window.IWToolkit) return;

  // ---------- IW's connection, from page load ---------- [feature: debug export; standalone]
  // The debug exporter needs IW's own WebSocket. Watching it from the start means the exporter does not have
  // to wait for the page's next keep-alive message. Nothing is sent or changed: the page's messages pass through.
  // Hooked again once the page has loaded, in case a script swapped in another WebSocket class.
  function watchSocket() {
    // Wraps WebSocket.prototype.send, so every socket on the page (including ones made later) passes through it.
    // IW's game socket is the one whose url has /_/ws/. readyState > 1 means the noted socket is closing or closed,
    // so a newer live one replaces it. The __iwToolkit mark stops the wrapper wrapping itself on the second call.
    const proto = window.WebSocket && window.WebSocket.prototype;
    if (!proto || proto.send.__iwToolkit) return;
    const send = proto.send;
    const watched = function (data) {
      if (/\/_\/ws\//.test(this.url || '') && (!window.__iwSocket || window.__iwSocket.readyState > 1)) window.__iwSocket = this;
      return send.call(this, data);
    };
    watched.__iwToolkit = true;
    proto.send = watched;
  }
  watchSocket();

  // ---------- Settings ---------- [shared: every feature]
  // FEATURES is the list of switches: key, panel label, tooltip (help), panel group and default (on). The panel lists
  // them in this order, and the order matters: the Text size and Picture rows are drawn where the Story Mode group
  // ends (see refreshPanel). saved holds only what the person changed, so on() falls back to the default.
  const FEATURES = {
    light: {label: 'Override Display Mode', help: 'Replaces IW\'s colors with Light, Dim or High Contrast (story, menus, editor; pictures and videos keep their real colors), or Inverted, which inverts the whole page and works on pages the others miss. Off by default', group: 'Story Mode', on: false},
    layout: {label: 'Reading layout', help: 'Pictures and videos fit the window below the top bar (drag the corner at the bottom right of a picture to make it smaller); wider page and dialogs; wider Illustration details', group: 'Story Mode', on: true},
    follow: {label: 'Picture follows the text', help: 'The turn\'s picture or video moves down beside the text as you scroll', group: 'Story Mode', on: true},
    keys: {label: 'Keyboard shortcuts', help: '1-3 pick an option, 4 action box, 5 AI box, a/s previous/next image, e image instructions, g generate images, arrows page Community Worlds, Esc closes a one-button dialog or leaves a text box', group: 'Story Mode', on: true},
    enter: {label: 'Enter to submit', help: 'On: Enter takes the turn from both the action box and the storyteller box (Shift+Enter for a new line). Off: Enter is a new line in both, and only the Take action button sends', group: 'Story Mode', on: true},
    secrets: {label: 'Always show secret info', help: 'Presses Reveal secret information on each turn (Storyteller mode)', group: 'Story Mode', on: true},
    discord: {label: 'Close the Discord popup', help: 'Closes IW\'s invitation to its Discord server', group: 'Story Mode', on: true},
    options: {label: 'Record offered options', help: 'Keeps the options each turn offered, which no export keeps; download them from this panel', group: 'Story Mode', on: true},
    editor: {label: 'Wider editor fields', help: 'In the world editor, Name boxes fill their row, and the Description and Updating Instructions boxes of a Modify tracked item details effect can be dragged wider', group: 'Editor Mode', on: true},
    reorder: {label: 'Drag to reorder', help: 'In the world editor, drag the ⠿ grip at the top left of a block, character, tracked item, trigger, effect or condition to a new place; the toolkit then presses its up or down arrow for you, as many times as needed', group: 'Editor Mode', on: true},
  };
  const KEY = 'iw-builder-toolkit';
  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  const on = name => saved[name] ?? FEATURES[name].on;
  const set = (name, value) => { saved[name] = !!value; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode */ } apply(); };

  // Helpers [shared]. norm: text with runs of whitespace made one space. visible: shown on the page (an element with
  // display:none, or inside one, has no client rects). $$: querySelectorAll as an array. typing: the focus is in a
  // text field, so single-key shortcuts must not fire. ready: run now, or once the page's HTML has loaded (the script
  // starts at document-start, before <body> exists).
  const norm = s => String(s ?? '').replace(/\s+/g, ' ').trim();
  const visible = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const typing = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };
  const ready = fn => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn, {once: true}) : fn();

  // ---------- Styles ---------- [shared: light, layout, editor, reorder; text size]
  // One stylesheet per feature, keyed by the feature's name. applyStyles() adds a feature's <style> element while it is
  // on and removes it when it is off, so switching a feature off leaves no trace of its CSS.
  // Light, Dim and High Contrast are by ReggieDeane. Each Override Display Mode is a set of html vars. CSS.light is the shared sheet that reads those vars.
  const OVERRIDE_MODES = {
    Light: `
html {
  /* Decorative page textures and splash hero art */
  --iw-background-image: none !important;
  --sg-texture-image: none !important;
  --sg-hero: none !important;
  --sg-landscape: none !important;

  /* Light lavender surfaces — not stark white */
  --page-bg: #f3eef8 !important;
  --surface-bg: #faf7fc !important;
  --surface-raised: #efe6f6 !important;
  --surface-sunken: #e7dcf2 !important;
  --input-bg: #fffbff !important;
  --menu-bg: #f7f2fb !important;
  --modal-bg: #f7f2fb !important;

  /* Type */
  --body-text-color: #2c2438 !important;
  --header-text: #7d4de0 !important;
  --prompt-text: #9a6708 !important;
  --muted-text: #6a6178 !important;
  --helper-text: #6f6680 !important;
  --secondary-text: var(--prompt-text) !important;
  --strong-text: #1f1830 !important;
  --placeholder-text: #8a8198 !important;
  --disabled-text: rgba(44, 36, 56, 0.42) !important;

  /* Purple theme */
  --link-color: #6d3fc4 !important;
  --link-hover: #1a0a38 !important;
  --primary-fill: #6b4aa8 !important;
  --on-primary: #f8f4fc !important;
  --border-color: #cbbfd8 !important;
  --outline-color: #8d7fa3 !important;
  --hover-overlay: rgba(79, 55, 139, 0.08) !important;
  --active-overlay: rgba(79, 55, 139, 0.14) !important;
  --selected-bg: #e4d6f4 !important;
  --selected-bar: #cbb6e6 !important;
  --iwtk-selection-bg: #b9a3d6 !important;
  --iwtk-selection-text: #1f1830 !important;
  --focus-ring: #6b4aa8 !important;

  /* Accents kept, darkened for a light ground */
  --gold-text: #7a5a16 !important;
  --gold-fill: #c9a227 !important;
  --on-gold: #241b06 !important;
  --special-button: #8a7420 !important;
  --danger-text: #9b2c2c !important;
  --positive-text: #1f7a58 !important;
  --shadow-soft: 0 10px 28px rgba(79, 55, 139, 0.16) !important;
  --overlay-dim: rgba(44, 36, 56, 0.45) !important;

  /* Style-guide tokens (unhashed, used by splash + home) */
  --bg: var(--page-bg) !important;
  --night: var(--surface-sunken) !important;
  --surface: var(--surface-bg) !important;
  --line: var(--border-color) !important;
  --line-strong: #b7a8c9 !important;
  --track: var(--surface-sunken) !important;
  --line-control: var(--outline-color) !important;
  --line-control-hover: var(--link-color) !important;
  --well-control: var(--surface-bg) !important;
  --well-switch: var(--surface-sunken) !important;
  --field: rgba(79, 55, 139, 0.05) !important;
  --field-hover: rgba(79, 55, 139, 0.09) !important;
  --well: rgba(79, 55, 139, 0.06) !important;
  --ink: var(--body-text-color) !important;
  --ink-strong: var(--strong-text) !important;
  --heading: #6b4a1e !important;
  --ink-soft: var(--muted-text) !important;
  --muted: var(--muted-text) !important;
  --faint: #8a8198 !important;
  --ink-input: var(--body-text-color) !important;
  --placeholder: var(--placeholder-text) !important;
  --ink-disabled: var(--disabled-text) !important;
  --gold: #c9a227 !important;
  --gold-deep: #8a6b1f !important;
  --gold-bright: #a67c1a !important;
  --on-gold: #241b06 !important;
  --gold-emboss: #e8d48a !important;
  --gold-edge: linear-gradient(to right, #8a6b1f 0%, #c9a227 50%, #8a6b1f 100%) !important;
  --gold-edge-v: linear-gradient(to bottom, #8a6b1f 0%, #c9a227 50%, #8a6b1f 100%) !important;
  --positive: var(--positive-text) !important;
  --positive-dim: #d7efe4 !important;
  --danger: var(--danger-text) !important;
  --shadow-raised: var(--shadow-soft) !important;

  /* Notification dropdown, toast, and page cards */
  --notify-unread-bg: #f4ead0 !important;
  --notify-read-bg: #efe6f6 !important;
  --notify-unread-hover: #eadcb4 !important;
  --notify-read-hover: #e4d6f4 !important;

  /* Shared overrides that used to be Light-only literals */
  --color-scheme: light !important;
  --primary-hover: #5a3d94 !important;
  --selected-hover: #d8c6ee !important;
  --bar-bg: rgba(243, 238, 248, 0.86) !important;
  --reader-bg: rgba(243, 238, 248, 0.97) !important;
  --more-bg: rgba(243, 238, 248, 0.92) !important;
  --gold-wash: rgba(201, 162, 39, 0.16) !important;
  --gold-wash-strong: rgba(201, 162, 39, 0.18) !important;
  --link-underline: none !important;
  --focus-width: 2px !important;
  --syntax-brace: #8a6a12 !important;
  --syntax-temp: #9a5a28 !important;
  --syntax-fn: #1d5f99 !important;
  --syntax-keyword: #7a3d99 !important;
  --syntax-string: #2d7a3e !important;
  --syntax-field: #4a4458 !important;
  --user-bubble-bg: #f6edd8 !important;
  --user-bubble-border: #e0c98a !important;
  --callout-bg: #f8f1de !important;
  --callout-border: #e0c98a !important;
  --danger-bg: #f8e6e6 !important;
  --danger-border: #d9a0a0 !important;
  --overlay-control: rgba(247, 242, 251, 0.94) !important;
  --comic-border-strong: #b7a8c9 !important;
  --comic-accent: #8a6b1f !important;
  --comic-accent-soft: rgba(201, 162, 39, 0.16) !important;
  --comic-accent-glow: rgba(201, 162, 39, 0.28) !important;
}
`,
    Dim: `
html {
  --iw-background-image: none !important;
  --sg-texture-image: none !important;
  --sg-hero: none !important;
  --sg-landscape: none !important;

  /* Medium-dark ground, between the default dark page and Light */
  --page-bg: #3c3548 !important;
  --surface-bg: #474054 !important;
  --surface-raised: #524a60 !important;
  --surface-sunken: #332e3d !important;
  --input-bg: #2e2938 !important;
  --menu-bg: #474054 !important;
  --modal-bg: #474054 !important;

  --body-text-color: #f4eef8 !important;
  --header-text: #e4ccff !important;
  --prompt-text: #f0c56a !important;
  --muted-text: #e4d8ee !important;
  --helper-text: #e4d8ee !important;
  --secondary-text: var(--prompt-text) !important;
  --strong-text: #ffffff !important;
  --placeholder-text: #b7abc4 !important;
  --disabled-text: rgba(244, 238, 248, 0.45) !important;

  --link-color: #ead9ff !important;
  --link-hover: #ffffff !important;
  --primary-fill: #7b5bb8 !important;
  --on-primary: #ffffff !important;
  --border-color: #9a8aaf !important;
  --outline-color: #b7abc4 !important;
  --hover-overlay: rgba(234, 217, 255, 0.10) !important;
  --active-overlay: rgba(234, 217, 255, 0.16) !important;
  --selected-bg: #5a4d6c !important;
  --selected-bar: #6a5b7e !important;
  --iwtk-selection-bg: #8f82a8 !important;
  --iwtk-selection-text: #ffffff !important;
  --focus-ring: #e4ccff !important;

  --gold-text: #f0d48a !important;
  --gold-fill: #d4b15a !important;
  --on-gold: #241b06 !important;
  --special-button: #f0d48a !important;
  --danger-text: #ffb4b4 !important;
  --positive-text: #8ee0b8 !important;
  --shadow-soft: 0 10px 28px rgba(12, 8, 20, 0.35) !important;
  --overlay-dim: rgba(12, 8, 20, 0.62) !important;

  --bg: var(--page-bg) !important;
  --night: var(--surface-sunken) !important;
  --surface: var(--surface-bg) !important;
  --line: var(--border-color) !important;
  --line-strong: #b7abc4 !important;
  --track: var(--surface-sunken) !important;
  --line-control: var(--outline-color) !important;
  --line-control-hover: var(--link-color) !important;
  --well-control: var(--surface-bg) !important;
  --well-switch: var(--surface-sunken) !important;
  --field: rgba(234, 217, 255, 0.06) !important;
  --field-hover: rgba(234, 217, 255, 0.10) !important;
  --well: rgba(234, 217, 255, 0.08) !important;
  --ink: var(--body-text-color) !important;
  --ink-strong: var(--strong-text) !important;
  --heading: #f0d48a !important;
  --ink-soft: var(--muted-text) !important;
  --muted: var(--muted-text) !important;
  --faint: #b7abc4 !important;
  --ink-input: var(--body-text-color) !important;
  --placeholder: var(--placeholder-text) !important;
  --ink-disabled: var(--disabled-text) !important;
  --gold: #d4b15a !important;
  --gold-deep: #f0d48a !important;
  --gold-bright: #f0d48a !important;
  --on-gold: #241b06 !important;
  --gold-emboss: #f0d48a !important;
  --gold-edge: linear-gradient(to right, #8a6b1f 0%, #d4b15a 50%, #8a6b1f 100%) !important;
  --gold-edge-v: linear-gradient(to bottom, #8a6b1f 0%, #d4b15a 50%, #8a6b1f 100%) !important;
  --positive: var(--positive-text) !important;
  --positive-dim: #24382e !important;
  --danger: var(--danger-text) !important;
  --shadow-raised: var(--shadow-soft) !important;

  --notify-unread-bg: #5a4a32 !important;
  --notify-read-bg: #524a60 !important;
  --notify-unread-hover: #6a583c !important;
  --notify-read-hover: #5e5470 !important;

  --color-scheme: dark !important;
  --primary-hover: #6849a0 !important;
  --selected-hover: #655874 !important;
  --bar-bg: rgba(71, 64, 84, 0.92) !important;
  --reader-bg: rgba(71, 64, 84, 0.97) !important;
  --more-bg: rgba(71, 64, 84, 0.94) !important;
  --gold-wash: rgba(212, 177, 90, 0.18) !important;
  --gold-wash-strong: rgba(212, 177, 90, 0.24) !important;
  --link-underline: none !important;
  --focus-width: 2px !important;
  --syntax-brace: #f0d48a !important;
  --syntax-temp: #f0b48a !important;
  --syntax-fn: #9ec8f0 !important;
  --syntax-keyword: #e4ccff !important;
  --syntax-string: #8ee0b8 !important;
  --syntax-field: #e4d8ee !important;
  --user-bubble-bg: #5a4a32 !important;
  --user-bubble-border: #d4b15a !important;
  --callout-bg: #5a4a32 !important;
  --callout-border: #d4b15a !important;
  --danger-bg: #5a3038 !important;
  --danger-border: #ffb4b4 !important;
  --overlay-control: rgba(71, 64, 84, 0.94) !important;
  --comic-border-strong: #b7abc4 !important;
  --comic-accent: #f0d48a !important;
  --comic-accent-soft: rgba(212, 177, 90, 0.18) !important;
  --comic-accent-glow: rgba(212, 177, 90, 0.28) !important;
}
`,
    'High Contrast': `
html {
  --iw-background-image: none !important;
  --sg-texture-image: none !important;
  --sg-hero: none !important;
  --sg-landscape: none !important;

  /* WCAG AAA high contrast: black on white, 7:1 text, solid borders */
  --page-bg: #ffffff !important;
  --surface-bg: #ffffff !important;
  --surface-raised: #ffffff !important;
  --surface-sunken: #f0f0f0 !important;
  --input-bg: #ffffff !important;
  --menu-bg: #ffffff !important;
  --modal-bg: #ffffff !important;

  --body-text-color: #000000 !important;
  --header-text: #000000 !important;
  --prompt-text: #000000 !important;
  --muted-text: #1a1a1a !important;
  --helper-text: #1a1a1a !important;
  --secondary-text: #000000 !important;
  --strong-text: #000000 !important;
  --placeholder-text: #3d3d3d !important;
  --disabled-text: #595959 !important;

  --link-color: #0000aa !important;
  --link-hover: #000066 !important;
  --primary-fill: #000000 !important;
  --on-primary: #ffffff !important;
  --border-color: #000000 !important;
  --outline-color: #000000 !important;
  --hover-overlay: #e6e6e6 !important;
  --active-overlay: #d0d0d0 !important;
  --selected-bg: #e6e6e6 !important;
  --selected-bar: #d0d0d0 !important;
  --iwtk-selection-bg: #000000 !important;
  --iwtk-selection-text: #ffffff !important;
  --iwtk-cm-selection-bg: #000000 !important;
  --focus-ring: #000000 !important;

  --gold-text: #5a4300 !important;
  --gold-fill: #5a4300 !important;
  --on-gold: #ffffff !important;
  --special-button: #000000 !important;
  --danger-text: #8b0000 !important;
  --positive-text: #005c2e !important;
  --shadow-soft: none !important;
  --overlay-dim: rgba(0, 0, 0, 0.72) !important;

  --bg: var(--page-bg) !important;
  --night: var(--surface-sunken) !important;
  --surface: var(--surface-bg) !important;
  --line: var(--border-color) !important;
  --line-strong: #000000 !important;
  --track: var(--surface-sunken) !important;
  --line-control: #000000 !important;
  --line-control-hover: #000000 !important;
  --well-control: #ffffff !important;
  --well-switch: #f0f0f0 !important;
  --field: #f0f0f0 !important;
  --field-hover: #e6e6e6 !important;
  --well: #f0f0f0 !important;
  --ink: #000000 !important;
  --ink-strong: #000000 !important;
  --heading: #000000 !important;
  --ink-soft: #1a1a1a !important;
  --muted: #1a1a1a !important;
  --faint: #3d3d3d !important;
  --ink-input: #000000 !important;
  --placeholder: #3d3d3d !important;
  --ink-disabled: #595959 !important;
  --gold: #5a4300 !important;
  --gold-deep: #5a4300 !important;
  --gold-bright: #5a4300 !important;
  --on-gold: #ffffff !important;
  --gold-emboss: #5a4300 !important;
  --gold-edge: linear-gradient(to right, #000000 0%, #000000 50%, #000000 100%) !important;
  --gold-edge-v: linear-gradient(to bottom, #000000 0%, #000000 50%, #000000 100%) !important;
  --positive: #005c2e !important;
  --positive-dim: #e5f5ec !important;
  --danger: #8b0000 !important;
  --shadow-raised: none !important;

  --notify-unread-bg: #fff4cc !important;
  --notify-read-bg: #ffffff !important;
  --notify-unread-hover: #ffe9a3 !important;
  --notify-read-hover: #f0f0f0 !important;

  --color-scheme: light !important;
  --primary-hover: #222222 !important;
  --selected-hover: #d0d0d0 !important;
  --bar-bg: #ffffff !important;
  --reader-bg: #ffffff !important;
  --more-bg: #ffffff !important;
  --gold-wash: #fff4cc !important;
  --gold-wash-strong: #ffe9a3 !important;
  --link-underline: underline !important;
  --focus-width: 3px !important;
  --syntax-brace: #5a4300 !important;
  --syntax-temp: #8b0000 !important;
  --syntax-fn: #0000aa !important;
  --syntax-keyword: #000000 !important;
  --syntax-string: #005c2e !important;
  --syntax-field: #000000 !important;
  --user-bubble-bg: #fff4cc !important;
  --user-bubble-border: #000000 !important;
  --callout-bg: #fff4cc !important;
  --callout-border: #000000 !important;
  --danger-bg: #fde8e8 !important;
  --danger-border: #8b0000 !important;
  --overlay-control: #ffffff !important;
  --comic-border-strong: #000000 !important;
  --comic-accent: #5a4300 !important;
  --comic-accent-soft: #fff4cc !important;
  --comic-accent-glow: #ffe9a3 !important;
}
`,
  };
  // Inverted is the earlier light mode, kept as a fallback for pages the themed sheet does not cover yet (and the old
  // interface): it inverts the whole page with hues kept, turns pictures, videos and inline background pictures back,
  // drops IW's decorative background, keeps hovered world cards from going negative, and turns color emoji back
  // (markEmoji wraps them in .iwtk-emoji). It needs none of the themed sheet or its vars.
  const INVERTED_CSS = `
      html { filter: invert(1) hue-rotate(180deg); background: #000; }
      img, video, canvas, iframe, [style*="background-image"] { filter: invert(1) hue-rotate(180deg); }
      body, .anvil-container { background-image: none; }
      body:has(.sg-page), .sg-page, .anvil-role-sg-page { background-color: transparent !important; background-image: none !important; }
      .sg-world-card:hover .sg-world-art img { filter: brightness(1.06) invert(1) hue-rotate(180deg) !important; }
      .iwtk-emoji { filter: invert(1) hue-rotate(180deg); }`;
  const MODES = [...Object.keys(OVERRIDE_MODES), 'Inverted'];
  const overrideMode = () => MODES.includes(saved.overrideMode) ? saved.overrideMode : 'Light';
  const inverted = () => on('light') && overrideMode() === 'Inverted';
  // High Contrast extras come after the shared sheet so 2px borders win over the 1px rules.
  const HIGH_CONTRAST_EXTRAS = `
a,
a:focus,
.anvil-role-revert-body a,
.anvil-role-video-fullscreen-link,
.anvil-role-video-fullscreen-link .link-text {
  text-decoration-thickness: 2px !important;
  text-underline-offset: 2px !important;
}

.anvil-role-elevated-card,
.anvil-role-outlined-card,
.anvil-role-full-height-form,
.anvil-role-elevated-button > .btn,
.anvil-role-elevated-button.file-loader > label,
.modal-content,
body > div[data-notify="container"],
div[data-notify="container"].alert,
.wc-switch,
.wc-match,
.sg-carousel-arrow,
.wc-arrows .sg-carousel-arrow {
  border: 2px solid var(--border-color) !important;
}

html:has(.app) .generate-btn,
html:has(.app) .btn-accept,
html:has(.app) .home-new,
html:has(.app) .step-next,
html:has(.app) .download-btn,
html:has(.app) .generate-btn.chat-send-btn {
  border: 2px solid #000000 !important;
}

/* IW fades some labels with opacity. High Contrast keeps that text at full strength. */
.hsel-meta,
.hsel-sub,
.hsel-row-meta,
.hsel-more-sub,
.tag-chip__count,
.tag-order-empty {
  opacity: 1 !important;
}

/* Selected Notes tab: black text, heavy weight, gray fill, thick underline. */
.sl-tabs {
  border-bottom: 2px solid #000000 !important;
}

.sl-tab {
  color: #1a1a1a !important;
  font-weight: 600 !important;
  border-bottom: 3px solid transparent !important;
}

.sl-tab.is-on {
  color: #000000 !important;
  font-weight: 800 !important;
  background: #e6e6e6 !important;
  border-bottom-color: #000000 !important;
}

/* Native radios and checkboxes. Bootstrap parks the input with
   position:absolute and margin-left:-20px inside a 20px label gutter. */
.checkbox,
.radio {
  position: relative !important;
}

.checkbox label,
.radio label {
  padding-left: 20px !important;
}

.checkbox input,
.radio input {
  appearance: auto !important;
  -webkit-appearance: auto !important;
  position: absolute !important;
  float: none !important;
  width: 16px !important;
  height: 16px !important;
  min-width: 16px !important;
  min-height: 16px !important;
  margin: 2px 0 0 -20px !important;
  padding: 0 !important;
  display: inline-block !important;
  background: none !important;
  background-color: transparent !important;
  background-image: none !important;
  border: initial !important;
  border-radius: initial !important;
  box-shadow: none !important;
  color: #000000 !important;
  accent-color: #000000 !important;
  opacity: 1 !important;
}

html:has(.app) .generator-radio input {
  appearance: auto !important;
  -webkit-appearance: auto !important;
  accent-color: #000000 !important;
}

.checkbox input:checked:before,
.radio input:checked:before,
html:has(.app) .generator-radio input:checked:before {
  content: none !important;
  display: none !important;
}

.checkbox input:disabled,
.checkbox input[disabled],
.radio input:disabled,
.radio input[disabled],
html:has(.app) .generator-radio input:disabled {
  opacity: 1 !important;
}

.cm-editor .cm-ps-variable,
.cm-content .cm-ps-variable,
.cm-ps-variable,
.cm-ps-template-brace { color: #5a4300 !important; }
.cm-editor .cm-ps-variable-temp,
.cm-content .cm-ps-variable-temp,
.cm-ps-variable-temp { color: #8b0000 !important; }
.cm-editor .cm-ps-function,
.cm-content .cm-ps-function,
.cm-editor .cm-ps-dice,
.cm-content .cm-ps-dice,
.cm-ps-function,
.cm-ps-dice { color: #0000aa !important; }
.cm-editor .cm-ps-operator,
.cm-content .cm-ps-operator,
.cm-editor .cm-ps-keyword,
.cm-content .cm-ps-keyword,
.cm-ps-operator,
.cm-ps-keyword { color: #000000 !important; }
.cm-editor .cm-ps-string,
.cm-content .cm-ps-string,
.cm-ps-string { color: #005c2e !important; }
.cm-editor .cm-ps-number,
.cm-content .cm-ps-number,
.cm-ps-number,
.cm-editor .cm-ps-field,
.cm-content .cm-ps-field,
.cm-ps-field { color: #000000 !important; }

.ps-etb-error,
.anvil-role-ps-sandbox-run-error,
.anvil-role-ps-sandbox-run-error .label-text {
  color: #8b0000 !important;
}

.cm-lintRange-error {
  background-image: none !important;
  text-decoration: underline wavy #8b0000 2px !important;
  text-underline-offset: 3px !important;
}

.anvil-role-style-picker {
  --style-picker-well: #f0f0f0 !important;
  --style-picker-well-edge: #000000 !important;
}

.iwtk-button,
.iwtk-panel,
.iwtk-panel-btn,
.iwtk-panel-select {
  border-width: 2px !important;
}
`;
  const overrideCss = () => overrideMode() === 'Inverted' ? INVERTED_CSS : OVERRIDE_MODES[overrideMode()] + '\n' + CSS.light
    + (overrideMode() === 'High Contrast' ? '\n' + HIGH_CONTRAST_EXTRAS : '');

  const CSS = {
    // [feature: light] Override Display Mode paints the page from the chosen mode's html vars, then these shared
    // overrides. Pictures and videos keep their real colors. Add another mode by giving it a vars block.
    light: `
/* Infinite Worlds override
   Vars live on html; every override reads those vars.
   Anvil colour tokens are hashed per page load, so this sheet
   restyles the selectors rather than the --anvil-color-* names. */

/* ------------------------------------------------------------------ */
/* Page ground                                                         */
/* ------------------------------------------------------------------ */

html,
body,
body:has(.sg-page),
.sg-page,
.anvil-role-sg-page,
.sg-menu,
.anvil-role-full-height-form,
.anvil-role-elevated-card,
.anvil-role-outlined-card,
.iw-comic-frame {
  background-color: var(--page-bg) !important;
  background-image: none !important;
  color: var(--body-text-color) !important;
}

body {
  color: var(--body-text-color) !important;
  background-color: var(--page-bg) !important;
}

.anvil-role-full-height-form,
.anvil-role-elevated-card,
.anvil-role-outlined-card {
  background-color: var(--surface-bg) !important;
  border-color: var(--border-color) !important;
  box-shadow: var(--shadow-soft) !important;
}

.anvil-role-tonal-card {
  background-color: var(--surface-raised) !important;
  color: var(--body-text-color) !important;
}

.anvil-spinner,
.anvil-spinner-svg {
  color: var(--link-color) !important;
}

/* Splash decorative backgrounds */
.sg-landing .sg-hero,
.sg-landing .sg-hero::before,
.sg-landing .sg-landscape,
.sg-landing .sg-landscape::before,
.sg-landscape-band {
  background: var(--page-bg) !important;
  background-image: none !important;
}

.sg-promo {
  background: linear-gradient(var(--surface-bg), var(--surface-bg)) padding-box, var(--gold-edge) border-box !important;
  border: 1px solid transparent !important;
  border-radius: 12px !important;
  color: var(--body-text-color) !important;
}

.sg-promo-art,
.sg-promo-art img {
  display: none !important;
}

.sg-promo-art::before,
.sg-landing .sg-promo-art::before {
  background: none !important;
}

.sg-promo-body,
.sg-promo-body .sg-t-lead,
.sg-promo-body .sg-t-body,
.sg-promo-body p {
  color: var(--body-text-color) !important;
}

.sg-zone-night,
.anvil-role-sg-zone-night,
.sg-zone-texture,
.anvil-role-sg-zone-texture {
  background: var(--surface-sunken) !important;
  background-image: none !important;
  color: var(--body-text-color) !important;
}

/* ------------------------------------------------------------------ */
/* Type                                                                */
/* ------------------------------------------------------------------ */

.anvil-role-header1,
.anvil-role-header1 .label-text,
.anvil-role-header2,
.anvil-role-header2 .label-text,
.anvil-role-header3,
.anvil-role-header3 .label-text,
.anvil-role-header4,
.anvil-role-header4 .label-text,
.anvil-role-iw-section-title,
.anvil-role-iw-section-title .label-text,
.anvil-role-dialog-title,
.anvil-role-dialog-title .label-text,
.pn-title,
.sl-title,
.pn-root [data-role="pn-editor-text"] h1,
.pn-root [data-role="pn-editor-text"] h3,
.iw-vg-reader-title {
  color: var(--header-text) !important;
}

.anvil-role-body,
.anvil-label,
.label-text,
.anvil-rich-text,
.modal-body,
.modal-header,
.app-bar,
.app-bar a,
.app-bar .anvil-component {
  color: var(--body-text-color) !important;
}

.anvil-role-secondary-text,
.anvil-role-secondary-text .label-text,
.anvil-role-secondary-text-normal-line-spacing,
.anvil-role-secondary-text-normal-line-spacing .label-text {
  color: var(--prompt-text) !important;
}

.anvil-role-helper_text,
.anvil-role-helper_text .label-text,
.anvil-role-ps-log-title-type .label-text {
  color: var(--helper-text) !important;
}

.sg,
.sg-t-lead,
.anvil-role-sg-lead,
.sg-t-body,
.anvil-role-sg-body,
.sg-t-small,
.anvil-role-sg-small,
.hsel,
.sg-cc-intro {
  color: var(--body-text-color) !important;
}

.sg-t-h1, .anvil-role-sg-h1,
.sg-t-h2, .anvil-role-sg-h2, .sg-t-display, .anvil-role-sg-display,
.sg-t-h3, .anvil-role-sg-h3, .sg-t-title-1, .anvil-role-sg-title-1,
.sg-t-h4, .anvil-role-sg-h4, .sg-t-title-2, .anvil-role-sg-title-2,
.sg-t-h5, .anvil-role-sg-h5, .sg-t-title-3, .anvil-role-sg-title-3,
.sg-c-heading, .anvil-role-sg-heading,
.hsel-title,
.sg-cc-title {
  color: var(--heading) !important;
}

/* ------------------------------------------------------------------ */
/* Links and hovers                                                    */
/* ------------------------------------------------------------------ */

a,
a:focus,
.anvil-role-revert-body a,
.anvil-role-video-fullscreen-link,
.anvil-role-video-fullscreen-link .link-text {
  color: var(--link-color) !important;
  text-decoration: var(--link-underline) !important;
}

a:hover,
a:active,
.anvil-role-revert-body a:hover,
.sg-link:hover,
a.anvil-role-sg-link:hover,
.sg-navlink:hover,
.sg-footer-col a:hover,
.sg-footer-col button:hover,
.sg-more:hover,
a.anvil-role-sg-more:hover,
.sg-pf button:hover,
.sg-pf button:focus-visible,
.sg-pf-legal a:hover {
  color: var(--link-hover) !important;
  text-decoration: underline !important;
  text-underline-offset: 2px;
}

.sg-pf button,
.sg-pf-legal a,
.sg-footer-col a,
.sg-footer-col button {
  color: var(--link-color) !important;
}

a:focus-visible,
.iw-top-bar a:focus-visible,
.iw-top-bar button:focus-visible,
.iw-top-bar .btn:focus-visible,
.iw-top-bar-menu button:focus-visible,
.iw-top-bar-row-menu-host button:focus-visible {
  outline: var(--focus-width) solid var(--focus-ring) !important;
  outline-offset: 2px !important;
}

.left-nav a:hover,
.app-bar a:hover,
.app-bar a:active {
  background: var(--hover-overlay) !important;
  color: var(--link-hover) !important;
}

.left-nav a.anvil-role-selected,
.app-bar a.anvil-role-selected {
  background-color: var(--selected-bg) !important;
  color: var(--header-text) !important;
}

.left-nav a.anvil-role-selected:hover,
.app-bar a.anvil-role-selected:hover {
  background: var(--active-overlay) !important;
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

.btn,
.btn-default,
.file-loader > label {
  background-color: transparent !important;
  background-image: none !important;
  color: var(--link-color) !important;
  box-shadow: none !important;
}

.btn:hover,
.file-loader > label:hover,
.anvil-role-outlined-button > .btn:hover,
.anvil-role-outlined-button.file-loader > label:hover,
.anvil-role-mini-outlined-button > .btn:hover {
  background-color: var(--hover-overlay) !important;
  color: var(--link-hover) !important;
}

.btn:active,
.btn:focus,
.btn:active:focus,
.file-loader > label:active,
.file-loader > label:focus,
.anvil-role-outlined-button > .btn:focus,
.anvil-role-outlined-button > .btn:active,
.anvil-role-mini-outlined-button > .btn:focus,
.anvil-role-mini-outlined-button > .btn:active {
  background-color: var(--active-overlay) !important;
  color: var(--header-text) !important;
}

.anvil-role-outlined-button > .btn,
.anvil-role-outlined-button.file-loader > label,
.anvil-role-mini-outlined-button > .btn,
.anvil-role-dialog-button > .btn {
  color: var(--link-color) !important;
  border-color: var(--outline-color) !important;
  background-color: transparent !important;
}

.anvil-role-dialog-button > .btn:hover:not([disabled]),
.anvil-role-dialog-button-quiet > .btn:hover:not([disabled]) {
  background: var(--hover-overlay) !important;
  color: var(--link-hover) !important;
}

.anvil-role-dialog-button:not(.anvil-role-dialog-button-quiet) > .btn,
[data-role="pn-ok"] > .btn {
  background: var(--primary-fill) !important;
  background-color: var(--primary-fill) !important;
  background-image: none !important;
  color: var(--on-primary) !important;
  border-color: var(--primary-fill) !important;
}

.anvil-role-dialog-button:not(.anvil-role-dialog-button-quiet) > .btn:hover:not([disabled]),
.anvil-role-dialog-button:not(.anvil-role-dialog-button-quiet) > .btn:focus,
.anvil-role-dialog-button:not(.anvil-role-dialog-button-quiet) > .btn:active,
[data-role="pn-ok"] > .btn:hover:not([disabled]),
[data-role="pn-ok"] > .btn:focus,
[data-role="pn-ok"] > .btn:active {
  background: var(--primary-hover) !important;
  background-color: var(--primary-hover) !important;
  color: var(--on-primary) !important;
  border-color: var(--primary-hover) !important;
}

.anvil-role-filled-button > .btn,
.btn-primary,
.anvil-role-filled-button.file-loader > label {
  background: var(--primary-fill) !important;
  background-image: none !important;
  color: var(--on-primary) !important;
  border-color: transparent !important;
}

.anvil-role-filled-button > .btn:hover,
.btn-primary:hover,
.anvil-role-filled-button.file-loader > label:hover,
.anvil-role-filled-button > .btn:focus,
.btn-primary:focus,
.anvil-role-filled-button > .btn:active,
.btn-primary:active {
  background: var(--primary-hover) !important;
  color: var(--on-primary) !important;
}

.anvil-role-elevated-button > .btn,
.anvil-role-elevated-button.file-loader > label {
  color: var(--link-color) !important;
  background-color: var(--surface-bg) !important;
  box-shadow: var(--shadow-soft) !important;
}

.anvil-role-elevated-button > .btn:hover,
.anvil-role-elevated-button.file-loader > label:hover,
.anvil-role-elevated-button > .btn:focus,
.anvil-role-elevated-button > .btn:active {
  background: var(--surface-raised) !important;
  color: var(--link-hover) !important;
}

.anvil-role-tonal-button > .btn,
.anvil-role-tonal-button.file-loader > label {
  color: var(--header-text) !important;
  background-color: var(--selected-bg) !important;
}

.anvil-role-tonal-button > .btn:hover,
.anvil-role-tonal-button.file-loader > label:hover,
.anvil-role-tonal-button > .btn:focus,
.anvil-role-tonal-button > .btn:active {
  background: var(--selected-hover) !important;
  color: var(--header-text) !important;
}

.anvil-role-special-button > .btn,
.anvil-role-special-button.file-loader > label {
  color: var(--special-button) !important;
  border-color: var(--special-button) !important;
  background-color: transparent !important;
}

.anvil-role-special-button > .btn:hover,
.anvil-role-special-button.file-loader > label:hover,
.anvil-role-special-button > .btn:focus,
.anvil-role-special-button > .btn:active {
  background-color: var(--primary-fill) !important;
  color: var(--on-primary) !important;
  border-color: var(--primary-fill) !important;
}

.btn-default[disabled],
.btn-default[disabled]:hover,
.file-loader.anvil-disabled > label,
.anvil-role-tonal-button > .btn[disabled],
.anvil-role-filled-button > .btn[disabled],
.anvil-role-elevated-button > .btn[disabled],
.anvil-role-dialog-button > .btn[disabled] {
  background: var(--surface-sunken) !important;
  color: var(--disabled-text) !important;
  border-color: var(--border-color) !important;
}

.anvil-role-iw-subtle-toggle > .btn {
  color: var(--muted-text) !important;
}

.anvil-role-iw-subtle-toggle > .btn:hover,
.anvil-role-iw-subtle-toggle > .btn:active,
.anvil-role-iw-subtle-toggle > .btn:focus {
  color: var(--link-color) !important;
  background-color: transparent !important;
}

/* Style-guide buttons */
.sg-btn.is-primary,
.anvil-role-sg-primary > .btn,
.sg-btn.is-primary[disabled]:hover,
.anvil-role-sg-primary > .btn[disabled]:hover {
  background: var(--primary-fill) !important;
  background-color: var(--primary-fill) !important;
  background-image: none !important;
  color: var(--on-primary) !important;
  border-color: var(--primary-fill) !important;
  text-shadow: none !important;
}

.sg-btn.is-primary:hover:not([disabled]),
.anvil-role-sg-primary > .btn:hover:not([disabled]),
.sg-btn.is-primary:focus,
.anvil-role-sg-primary > .btn:focus,
.sg-btn.is-primary:active,
.anvil-role-sg-primary > .btn:active {
  background: var(--primary-hover) !important;
  background-color: var(--primary-hover) !important;
  background-image: none !important;
  color: var(--on-primary) !important;
  border-color: var(--primary-hover) !important;
  opacity: 1 !important;
}

.sg-btn.is-secondary,
.anvil-role-sg-secondary > .btn,
.sg-btn.is-icon,
.anvil-role-sg-icon > .btn {
  background: var(--surface-bg) !important;
  color: var(--heading) !important;
  border-color: var(--gold-text) !important;
}

.sg-btn.is-secondary:hover,
.anvil-role-sg-secondary > .btn:hover,
.sg-btn.is-icon:hover,
.anvil-role-sg-icon > .btn:hover,
.sg-btn.is-chip:hover,
.anvil-role-sg-chip > .btn:hover {
  background: var(--gold-wash) !important;
  color: var(--heading) !important;
}

.sg-btn.is-quiet,
.anvil-role-sg-quiet > .btn {
  color: var(--body-text-color) !important;
  border-color: var(--outline-color) !important;
}

.sg-btn.is-quiet:hover,
.anvil-role-sg-quiet > .btn:hover {
  border-color: var(--link-color) !important;
  color: var(--strong-text) !important;
  background: var(--hover-overlay) !important;
}

.sg-btn.is-ghost,
.anvil-role-sg-ghost > .btn {
  color: var(--gold-text) !important;
}

.sg-btn.is-ghost:hover,
.anvil-role-sg-ghost > .btn:hover {
  color: var(--gold-deep) !important;
  background: var(--hover-overlay) !important;
}

/* Playground / video / save-load toolbar buttons */
.anvil-role-ps-pg-pill > .btn,
.anvil-role-ps-pg-chip > .btn,
.anvil-role-ps-pg-ghost-button > .btn,
.sl-tbtn,
.anvil-role-video-chip > .btn {
  background-color: var(--surface-bg) !important;
  color: var(--body-text-color) !important;
  border-color: var(--border-color) !important;
}

.anvil-role-ps-pg-pill > .btn:hover,
.anvil-role-ps-pg-chip > .btn:hover,
.anvil-role-ps-pg-ghost-button > .btn:hover,
.sl-tbtn:hover,
.sl-tbtn.is-hover,
.anvil-role-video-chip > .btn:hover {
  background-color: var(--hover-overlay) !important;
  color: var(--header-text) !important;
  border-color: var(--gold-fill) !important;
}

.anvil-role-ps-pg-pill-active > .btn,
.anvil-role-ps-pg-pill-active > .btn:hover,
.anvil-role-ps-pg-chip-active > .btn,
.anvil-role-ps-pg-chip-active > .btn:hover {
  background-color: var(--gold-wash-strong) !important;
  color: var(--gold-text) !important;
  border-color: var(--gold-fill) !important;
}

/* ------------------------------------------------------------------ */
/* Inputs                                                              */
/* ------------------------------------------------------------------ */

input.anvil-component,
textarea.anvil-component,
.anvil-component select,
.anvil-datepicker input,
textarea.anvil-component.anvil-role-outlined,
input.anvil-component.anvil-role-outlined,
.anvil-component.anvil-role-outlined select,
textarea.anvil-component.anvil-role-dark-field,
input.anvil-component.anvil-role-dark-field,
.anvil-component.anvil-role-dark-field select,
input.anvil-component.anvil-role-code-box,
.anvil-role-code-box input.anvil-component,
.sl-search-field,
input.anvil-component.anvil-role-name-dialog-field,
.anvil-role-name-dialog-field input.anvil-component,
.sg-input,
input.anvil-role-sg-input,
textarea.anvil-role-sg-input,
.ps-etb-row,
.yaml-editor-wrapper,
.pn-editor-wrap {
  background-color: var(--input-bg) !important;
  color: var(--body-text-color) !important;
  border-color: var(--outline-color) !important;
}

.pn-editor,
.pn-editor .ql-editor,
.pn-root [data-role="pn-editor-text"],
.pn-root [data-role="pn-editor-text"] p,
.pn-root [data-role="pn-editor-text"] h4,
.pn-root [data-role="pn-editor-text"] ol,
.pn-root [data-role="pn-editor-text"] ul,
.pn-root [data-role="pn-editor-text"] li,
.pn-editor-wrap.is-readonly [data-role="pn-editor-text"] {
  color: var(--body-text-color) !important;
  caret-color: var(--body-text-color) !important;
}

.pn-root [data-role="pn-editor-text"] li::before {
  color: var(--muted-text) !important;
}

.pn-editor .ql-editor.ql-blank::before,
.pn-root [data-role="pn-editor-text"].ql-blank::before {
  color: var(--placeholder-text) !important;
}

input.anvil-component::placeholder,
textarea.anvil-component::placeholder,
.sl-search-field::placeholder {
  color: var(--placeholder-text) !important;
}

input.anvil-component:hover,
input.anvil-component:focus,
textarea.anvil-component:hover,
textarea.anvil-component:focus,
.anvil-component select:hover,
.anvil-component select:focus,
textarea.anvil-component.anvil-role-dark-field:hover,
input.anvil-component.anvil-role-dark-field:hover,
.anvil-component.anvil-role-dark-field select:hover,
.ps-etb-row:hover {
  border-color: var(--link-color) !important;
}

textarea.anvil-component.anvil-role-dark-field:focus,
input.anvil-component.anvil-role-dark-field:focus,
.anvil-component.anvil-role-dark-field select:focus,
.sl-search-field:focus,
.ps-etb-row:focus-within {
  border-color: var(--focus-ring) !important;
}

input.anvil-component.anvil-role-dark-field:-webkit-autofill,
input.anvil-component.anvil-role-dark-field:-webkit-autofill:hover,
input.anvil-component.anvil-role-dark-field:-webkit-autofill:focus {
  -webkit-box-shadow: 0 0 0 1000px var(--input-bg) inset !important;
  box-shadow: 0 0 0 1000px var(--input-bg) inset !important;
  -webkit-text-fill-color: var(--body-text-color) !important;
  caret-color: var(--body-text-color) !important;
}

select option {
  background: var(--surface-bg) !important;
  color: var(--body-text-color) !important;
}

.app-bar input.anvil-component,
.app-bar .anvil-component input {
  color: var(--body-text-color) !important;
}

.ps-etb-row.ps-etb-row .cm-editor,
.cm-editor {
  color: var(--body-text-color) !important;
  background-color: var(--input-bg) !important;
}
/* CodeMirror paints selection on a layer behind the text. An opaque
   .cm-content fill covers that layer, so the highlight disappears. */
.cm-content {
  color: var(--body-text-color) !important;
  background-color: transparent !important;
}

.cm-gutters {
  background: var(--surface-sunken) !important;
  color: var(--muted-text) !important;
  border-color: var(--border-color) !important;
}

.cm-editor .cm-ps-variable,
.cm-content .cm-ps-variable,
.cm-editor .cm-ps-template-brace,
.cm-content .cm-ps-template-brace,
.cm-ps-variable,
.cm-ps-template-brace { color: var(--syntax-brace) !important; }
.cm-editor .cm-ps-variable-temp,
.cm-content .cm-ps-variable-temp,
.cm-ps-variable-temp { color: var(--syntax-temp) !important; }
.cm-editor .cm-ps-function,
.cm-content .cm-ps-function,
.cm-editor .cm-ps-dice,
.cm-content .cm-ps-dice,
.cm-ps-function,
.cm-ps-dice { color: var(--syntax-fn) !important; }
.cm-editor .cm-ps-operator,
.cm-content .cm-ps-operator,
.cm-editor .cm-ps-keyword,
.cm-content .cm-ps-keyword,
.cm-ps-operator,
.cm-ps-keyword { color: var(--syntax-keyword) !important; }
.cm-editor .cm-ps-string,
.cm-content .cm-ps-string,
.cm-ps-string { color: var(--syntax-string) !important; }
.cm-editor .cm-ps-number,
.cm-content .cm-ps-number,
.cm-ps-number { color: var(--strong-text) !important; }
.cm-editor .cm-ps-field,
.cm-content .cm-ps-field,
.cm-ps-field { color: var(--syntax-field) !important; }
.cm-editor .cm-ps-dot,
.cm-content .cm-ps-dot,
.cm-editor .cm-ps-bracket,
.cm-content .cm-ps-bracket,
.cm-editor .cm-ps-delim-open,
.cm-content .cm-ps-delim-open,
.cm-editor .cm-ps-delim-close,
.cm-content .cm-ps-delim-close,
.cm-ps-dot,
.cm-ps-bracket,
.cm-ps-delim-open,
.cm-ps-delim-close,
.ps-etb-delim { color: var(--muted-text) !important; }

.ps-etb-error,
.anvil-role-ps-sandbox-run-error,
.anvil-role-ps-sandbox-run-error .label-text {
  color: var(--danger-text) !important;
}

.ps-etb-row.has-error {
  border-color: var(--danger-text) !important;
}

.cm-lintRange-error {
  background-image: none !important;
  text-decoration: underline wavy var(--danger-text) 2px !important;
  text-underline-offset: 3px !important;
}

.cm-tooltip.cm-tooltip-autocomplete {
  background: var(--menu-bg) !important;
  border-color: var(--border-color) !important;
}

.cm-tooltip-autocomplete > ul > li {
  color: var(--body-text-color) !important;
}

.cm-tooltip-autocomplete > ul > li[aria-selected],
.cm-tooltip-autocomplete > ul > li.ps-hint-editor-link[aria-selected] {
  background: var(--selected-bg) !important;
  color: var(--header-text) !important;
}

.cm-tooltip-autocomplete > ul > li.ps-hint-editor-link {
  color: var(--link-color) !important;
}

/* ------------------------------------------------------------------ */
/* App chrome, top bar, left nav                                       */
/* ------------------------------------------------------------------ */

.app-bar,
.app-bar.scrolled,
.left-nav,
.left-nav-placeholder,
.nav-holder .left-nav {
  background: var(--surface-bg) !important;
  background-image: none !important;
  color: var(--body-text-color) !important;
}

.iw-top-bar {
  background: var(--bar-bg) !important;
  border-bottom-color: var(--border-color) !important;
}

.iw-top-bar__menu-button,
.iw-top-bar .anvil-role-notification-bell-anchor .btn {
  color: var(--link-color) !important;
}

.iw-top-bar__menu-button:hover,
.iw-top-bar__menu-button.iw-top-bar--open,
.iw-top-bar .anvil-role-notification-bell-anchor .btn:hover,
.iw-top-bar__credits:hover,
.iw-top-bar__credits.iw-top-bar--open {
  background: var(--hover-overlay) !important;
}

.iw-top-bar__credits {
  background: var(--surface-raised) !important;
  border-color: var(--border-color) !important;
  color: var(--body-text-color) !important;
}

.iw-top-bar__credits-divider {
  background: var(--border-color) !important;
}

.iw-top-bar__pip {
  background: var(--surface-sunken) !important;
}

.iw-top-bar__avatar-button.iw-top-bar--open {
  border-color: var(--link-color) !important;
}

.iw-top-bar-avatar {
  color: var(--link-color) !important;
}

/* ------------------------------------------------------------------ */
/* Menus                                                               */
/* ------------------------------------------------------------------ */

.iw-top-bar-overlay--dim,
.nav-shield.shown,
.wc-modal {
  background: var(--overlay-dim) !important;
}

.iw-top-bar-menu,
.sl-menu,
.sg-menu-list,
.anvil-role-video-length-menu,
.iw-vg-tip,
.tag-chip__tooltip,
.wc-mark-said,
.sl-drag-ghost,
.sl-toast {
  background: var(--menu-bg) !important;
  border-color: var(--border-color) !important;
  color: var(--body-text-color) !important;
  box-shadow: var(--shadow-soft) !important;
}

.iw-top-bar-menu__item,
.iw-top-bar-menu__back,
.sl-menu-item,
.sg-menu-item,
.iw-top-bar-menu__profile-name,
.iw-top-bar-credits-info__main,
.sl-name,
.sl-folder-name,
.sl-load-error .sl-err-title {
  color: var(--body-text-color) !important;
}

.iw-top-bar-menu__item:hover,
.iw-top-bar-menu__item--highlighted,
.iw-top-bar-menu__back:hover,
.sl-menu-item:hover:not([disabled]),
.sl-menu-item.is-hover,
.sg-menu-item:hover,
.sg-menu-item:focus-visible,
.sl-save-row:hover,
.sl-folder-row:hover,
.sl-group-row:hover,
.sl-row-menu-button:hover,
.sl-row-menu-button.is-hover {
  background: var(--hover-overlay) !important;
  color: var(--header-text) !important;
}

.iw-top-bar-menu__icon,
.iw-top-bar-menu__back,
.sl-group-title,
.sl-row-menu-button:hover,
.sl-menu-item:hover:not([disabled]) i,
.sl-menu-item:hover:not([disabled]) svg {
  color: var(--link-color) !important;
}

.iw-top-bar-menu__trailing-icon,
.iw-top-bar-menu__heading,
.iw-top-bar-menu__profile-sub,
.iw-top-bar-menu__subtitle,
.iw-top-bar-menu__value,
.iw-top-bar-credits-info__sub,
.sl-tab,
.sl-folder-count,
.sl-group-count,
.sl-path-line,
.sl-turn-line,
.sl-menu-heading,
.sl-menu-item i,
.sl-menu-item svg,
.pn-tbtn {
  color: var(--muted-text) !important;
}

.iw-top-bar-menu__divider,
.sl-menu-divider,
.sg-menu-rule {
  background: var(--border-color) !important;
}

.iw-top-bar-menu__panel {
  background: var(--surface-raised) !important;
  border-color: var(--border-color) !important;
}

.iw-top-bar-switch {
  background: var(--well-switch) !important;
  box-shadow: inset 0 0 0 1.5px var(--link-color) !important;
}

.iw-top-bar-switch--on {
  background: var(--primary-fill) !important;
  box-shadow: none !important;
}

.iw-top-bar-switch__knob {
  background: var(--muted-text) !important;
}

.iw-top-bar-switch--on .iw-top-bar-switch__knob {
  background: var(--on-primary) !important;
}

.sl-tab:hover {
  color: var(--body-text-color) !important;
}

.sl-tabs {
  border-bottom-color: var(--border-color) !important;
}

.sl-tab.is-on {
  border-bottom-color: var(--gold-text) !important;
}

.sl-tab.is-on,
.sl-folder-row.is-selected .sl-folder-name,
.sl-folder-row.is-selected .sl-folder-icon,
.sl-group-row.is-selected .sl-group-title,
.is-selected .sl-name,
.sl-menu-item.is-checked,
.sl-menu-item[aria-checked="true"] {
  color: var(--gold-text) !important;
}

.pn-tbtn:hover:not([disabled]) {
  color: var(--header-text) !important;
  background: var(--hover-overlay) !important;
}

.pn-tbtn.is-on {
  color: var(--link-color) !important;
  background: var(--selected-bg) !important;
  border-color: var(--link-color) !important;
}

.pn-tbtn-wide,
.pn-tbtn-wide i,
.pn-tbtn-wide svg {
  color: var(--link-color) !important;
}

.pn-menu-wrap .sl-menu-item,
.pn-menu-wrap .sl-menu-item .sl-menu-label,
.pn-menu-wrap .sl-menu-item.pn-lvl3 .sl-menu-label,
.pn-menu-wrap .sl-menu-item.pn-lvl4 .sl-menu-label,
.pn-menu-wrap .sl-menu-item.pn-lvl0 .sl-menu-label,
.pn-menu-wrap .sl-menu-item[aria-checked="true"],
.pn-menu-wrap .sl-menu-item[aria-checked="true"] .sl-menu-label,
.pn-menu-wrap .sl-menu-item.pn-lvl3[aria-checked="true"] .sl-menu-label,
.pn-menu-wrap .sl-menu-item.pn-lvl4[aria-checked="true"] .sl-menu-label,
.pn-menu-wrap .sl-menu-item.pn-lvl0[aria-checked="true"] .sl-menu-label {
  color: var(--link-color) !important;
}

.pn-menu-wrap .sl-menu-item:hover:not([disabled]),
.pn-menu-wrap .sl-menu-item:hover:not([disabled]) .sl-menu-label,
.pn-menu-wrap .sl-menu-item.is-hover,
.pn-menu-wrap .sl-menu-item.is-hover .sl-menu-label {
  color: var(--link-hover) !important;
}

/* ------------------------------------------------------------------ */
/* Modals, dialogs, toasts                                             */
/* ------------------------------------------------------------------ */

.modal-content,
body > div[data-notify="container"],
div[data-notify="container"].alert {
  background: var(--modal-bg) !important;
  background-color: var(--modal-bg) !important;
  background-image: none !important;
  border: 1px solid var(--border-color) !important;
  color: var(--body-text-color) !important;
  box-shadow: var(--shadow-soft) !important;
}

.modal-header,
.modal-body,
.modal-footer,
.anvil-role-dialog-body,
.anvil-role-dialog-body .label-text {
  color: var(--body-text-color) !important;
}

button.close > span,
button.close,
div[data-notify="container"].alert > .close {
  color: var(--muted-text) !important;
  text-shadow: none !important;
}

button.close:hover,
div[data-notify="container"].alert > .close:hover {
  color: var(--header-text) !important;
}

div[data-notify="container"].alert > [data-notify="title"] {
  color: var(--strong-text) !important;
}

.wc-modal-panel {
  background: linear-gradient(var(--modal-bg), var(--modal-bg)) padding-box, var(--gold-edge-v) border-box !important;
  background-color: var(--modal-bg) !important;
  color: var(--body-text-color) !important;
  border-color: transparent !important;
  box-shadow: var(--shadow-soft) !important;
}

.iw-vg-reader {
  background: var(--reader-bg) !important;
  color: var(--body-text-color) !important;
}

.iw-vg-reader-text,
.iw-vg-reader-text--code,
.iw-vg-tip-name {
  color: var(--body-text-color) !important;
}

.iw-vg-reader-close {
  background: var(--surface-bg) !important;
  border-color: var(--border-color) !important;
  color: var(--body-text-color) !important;
}

.iw-vg-reader-close:hover {
  background: var(--hover-overlay) !important;
}

.anvil-role-helper_text pre,
.anvil-role-iw-example-popup pre,
.anvil-role-video-prompt-box {
  background: var(--surface-sunken) !important;
  border-color: var(--border-color) !important;
  color: var(--body-text-color) !important;
}

.anvil-role-video-prompt-box .label-text {
  color: var(--body-text-color) !important;
}

/* ------------------------------------------------------------------ */
/* Cards, chips, home selector, world browser                          */
/* ------------------------------------------------------------------ */

.sg-panel,
.anvil-role-sg-panel,
.sg-panel-gold,
.anvil-role-sg-panel-gold,
.sg-panel-gold.is-lg,
.anvil-role-sg-panel-gold-lg,
.wc-spot-frame,
.sg-add-card,
.anvil-role-style-card,
.anvil-role-style-card-selected,
.anvil-role-style-card-applied,
.iw-filter-card,
.anvil-role-video-choice-card {
  background: var(--surface-bg) !important;
  background-image: none !important;
  color: var(--body-text-color) !important;
  border-color: var(--border-color) !important;
}

.sg-panel-gold,
.anvil-role-sg-panel-gold,
.wc-spot-frame {
  background: linear-gradient(var(--surface-bg), var(--surface-bg)) padding-box, var(--gold-edge) border-box !important;
}

.sg-panel-gold.is-lg,
.anvil-role-sg-panel-gold-lg {
  background: linear-gradient(var(--surface-bg), var(--surface-bg)) padding-box, var(--gold-edge-v) border-box !important;
}

.anvil-role-style-card:hover,
.anvil-role-video-choice-card:hover,
.anvil-role-video-choice-card:focus {
  border-color: var(--link-color) !important;
}

.anvil-role-style-card-selected,
.anvil-role-video-choice-card.anvil-role-video-choice-selected {
  border-color: var(--link-color) !important;
  background-color: var(--selected-bg) !important;
}

.tag-chip--neutral {
  background-color: var(--surface-raised) !important;
  border-color: var(--outline-color) !important;
  color: var(--body-text-color) !important;
}

.tag-chip--neutral:hover {
  background-color: var(--hover-overlay) !important;
  border-color: var(--link-color) !important;
}

.tag-chip--required { color: var(--positive-text) !important; }
.tag-chip--excluded { color: var(--danger-text) !important; }

.hsel {
  --hsel-panel: var(--surface-bg) !important;
  --hsel-raised: var(--surface-raised) !important;
  --hsel-quote: var(--surface-sunken) !important;
  --hsel-well: var(--surface-sunken) !important;
  --hsel-rule: var(--border-color) !important;
  --hsel-tag: var(--body-text-color) !important;
  --hsel-ghost: var(--outline-color) !important;
}

.hsel-panel,
.hsel.is-new .hsel-panel {
  background: var(--surface-bg) !important;
}

.hsel-create {
  background: var(--surface-bg) !important;
  background-image: none !important;
  border: 1px solid var(--border-color) !important;
  color: var(--body-text-color) !important;
  box-shadow: var(--shadow-soft) !important;
}

.hsel-create .hsel-eyebrow {
  color: var(--gold-text) !important;
}

.hsel-create-title {
  color: var(--heading) !important;
}

.hsel-create-text p:not(.hsel-create-title) {
  color: var(--body-text-color) !important;
}

.hsel-gold-btn,
.hsel-pick:is(:hover, :focus-visible) .hsel-pick-btn {
  background: var(--primary-fill) !important;
  background-image: none !important;
  color: var(--on-primary) !important;
  border-color: var(--primary-fill) !important;
  text-shadow: none !important;
}

.hsel-gold-btn:hover,
.hsel-gold-btn:focus,
.hsel-gold-btn:active {
  background: var(--primary-hover) !important;
  color: var(--on-primary) !important;
  border-color: var(--primary-hover) !important;
  opacity: 1 !important;
}

.hsel-tab[aria-selected="true"],
.hsel-tab[aria-pressed="true"],
.wc-switch-btn.is-on {
  color: var(--strong-text) !important;
}

.wc-switch-btn:hover,
.hsel-tab:hover,
.hsel-shared-char:hover {
  background: var(--hover-overlay) !important;
  color: var(--strong-text) !important;
}

.sg-world-more {
  background: var(--more-bg) !important;
  color: var(--gold-text) !important;
}

.anvil-role-style-picker {
  --style-picker-well: var(--surface-sunken) !important;
  --style-picker-well-edge: var(--border-color) !important;
}

.anvil-role-style-this-game,
.anvil-role-style-scroll-main,
.anvil-role-style-sample-box,
.anvil-role-style-preview-header,
.style-test-prompts,
.col-padding:has(> .anvil-role-style-sticky-search),
.col-padding:has(> .anvil-role-style-group-header),
.col-padding:has(> .anvil-role-style-group-heading-row) {
  background: var(--style-picker-well) !important;
  border-color: var(--style-picker-well-edge) !important;
}

.col-padding:has(> .anvil-role-style-sticky-search),
.col-padding:has(> .anvil-role-style-group-header),
.col-padding:has(> .anvil-role-style-group-heading-row) {
  box-shadow: -10px 0 0 var(--style-picker-well), 10px 0 0 var(--style-picker-well) !important;
}

.anvil-role-style-group-header .link-text,
.anvil-role-style-section-title .label-text,
.anvil-role-style-group-header i,
.anvil-role-style-picker .anvil-role-style-preview-notice .label-text {
  color: var(--muted-text) !important;
}

.anvil-role-style-card-no-picture {
  background: var(--surface-sunken) !important;
  color: var(--muted-text) !important;
}

.anvil-role-style-model-chip > .btn,
.anvil-role-style-model-chip-selected > .btn {
  border: 1px solid var(--outline-color) !important;
  background-color: transparent !important;
  color: var(--body-text-color) !important;
}

.anvil-role-style-model-chip-selected > .btn,
.anvil-role-style-model-chip-selected > .btn:hover,
.anvil-role-style-model-chip-selected > .btn:focus,
.anvil-role-style-model-chip-selected > .btn:active {
  background-color: var(--selected-bg) !important;
  border-color: var(--primary-fill) !important;
  color: var(--strong-text) !important;
}

.iw-toggle {
  border-color: var(--outline-color) !important;
}

.iw-toggle__opt {
  color: var(--muted-text) !important;
}

.iw-toggle__opt.is-active,
.iw-toggle__opt.is-active.is-off {
  background: var(--primary-fill) !important;
  color: var(--on-primary) !important;
}

.sl-thumb,
.sl-group-thumb {
  background: var(--surface-sunken) !important;
}

.anvil-role-ps-pg-log,
.anvil-role-ps-sandbox-card,
[class*="anvil-role-ps-pg"] {
  color: inherit;
}

.anvil-role-ps-log-title-name .label-text,
.anvil-role-video-choice-title,
.anvil-role-video-choice-title .label-text {
  color: var(--body-text-color) !important;
}

.daterangepicker,
.daterangepicker .calendar-table {
  background: var(--menu-bg) !important;
  color: var(--body-text-color) !important;
}

.daterangepicker td.available:hover {
  background: var(--hover-overlay) !important;
}

.daterangepicker td.active,
.daterangepicker td.active:hover {
  background: var(--primary-fill) !important;
  color: var(--on-primary) !important;
}

/* ------------------------------------------------------------------ */
/* Notification dropdown, toasts, cards                                */
/* The bell panel is appended to body with inline dark styles.         */
/* ------------------------------------------------------------------ */

body > div[style*="rgba(28,28,36"],
body > div[style*="rgba(28, 28, 36"],
body > div[style*="max-height:70vh"][style*="min-width:280px"],
body > div[style*="max-height: 70vh"][style*="min-width: 280px"],
body > div[style*="z-index:1000"][style*="min-width:280px"],
body > div[style*="z-index: 1000"][style*="min-width: 280px"],
body > div[style*="z-index:1000"][style*="max-width:360px"],
body > div[style*="z-index: 1000"][style*="max-width: 360px"],
div[style*="#1e1e2e"][style*="width:340px"],
div[style*="#1e1e2e"][style*="width: 340px"],
div[style*="rgb(30, 30, 46)"][style*="width:340px"],
div[style*="rgb(30, 30, 46)"][style*="width: 340px"],
body > div[style*="z-index:10000"] > div[style*="#1e1e2e"],
body > div[style*="z-index: 10000"] > div[style*="#1e1e2e"],
body > div[style*="z-index:10000"] > div[style*="rgb(30, 30, 46)"],
body > div[style*="z-index: 10000"] > div[style*="rgb(30, 30, 46)"] {
  background: var(--menu-bg) !important;
  background-color: var(--menu-bg) !important;
  color: var(--body-text-color) !important;
  border: 1px solid var(--border-color) !important;
  box-shadow: var(--shadow-soft) !important;
}

body > div[style*="rgba(28,28,36"] > div[style*="border-top"],
body > div[style*="rgba(28, 28, 36"] > div[style*="border-top"],
body > div[style*="z-index:1000"][style*="min-width:280px"] > div[style*="border-top"],
body > div[style*="z-index: 1000"][style*="min-width: 280px"] > div[style*="border-top"] {
  border-top-color: var(--border-color) !important;
}

body > div[style*="rgba(28,28,36"] .anvil-label,
body > div[style*="rgba(28,28,36"] .label-text,
body > div[style*="rgba(28, 28, 36"] .anvil-label,
body > div[style*="rgba(28, 28, 36"] .label-text,
body > div[style*="z-index:1000"][style*="min-width:280px"] .anvil-label,
body > div[style*="z-index:1000"][style*="min-width:280px"] .label-text,
body > div[style*="z-index: 1000"][style*="min-width: 280px"] .anvil-label,
body > div[style*="z-index: 1000"][style*="min-width: 280px"] .label-text {
  color: var(--muted-text) !important;
}

body > div[style*="rgba(28,28,36"] a,
body > div[style*="rgba(28, 28, 36"] a,
body > div[style*="z-index:1000"][style*="min-width:280px"] a,
body > div[style*="z-index: 1000"][style*="min-width: 280px"] a {
  color: var(--link-color) !important;
}

body > div[style*="rgba(28,28,36"] a:hover,
body > div[style*="rgba(28, 28, 36"] a:hover,
body > div[style*="z-index:1000"][style*="min-width:280px"] a:hover,
body > div[style*="z-index: 1000"][style*="min-width: 280px"] a:hover {
  color: var(--link-hover) !important;
  text-decoration: underline !important;
}

div[style*="border-radius:10px"][style*="rgba(245,203,80"],
div[style*="border-radius:10px"][style*="rgba(245, 203, 80"],
div[style*="border-radius: 10px"][style*="rgba(245,203,80"],
div[style*="border-radius: 10px"][style*="rgba(245, 203, 80"] {
  background: var(--notify-unread-bg) !important;
  background-color: var(--notify-unread-bg) !important;
}

div[style*="border-radius:10px"][style*="rgba(255,255,255,0.03)"],
div[style*="border-radius:10px"][style*="rgba(255, 255, 255, 0.03)"],
div[style*="border-radius: 10px"][style*="rgba(255,255,255,0.03)"],
div[style*="border-radius: 10px"][style*="rgba(255, 255, 255, 0.03)"],
div[style*="border-radius:10px"][style*="rgba(255,255,255,0.08)"],
div[style*="border-radius:10px"][style*="rgba(255, 255, 255, 0.08)"],
div[style*="border-radius: 10px"][style*="rgba(255,255,255,0.08)"],
div[style*="border-radius: 10px"][style*="rgba(255, 255, 255, 0.08)"] {
  background: var(--notify-read-bg) !important;
  background-color: var(--notify-read-bg) !important;
}

div[style*="border-radius:10px"][style*="rgba(245,203,80"]:hover,
div[style*="border-radius:10px"][style*="rgba(245, 203, 80"]:hover,
div[style*="border-radius: 10px"][style*="rgba(245,203,80"]:hover,
div[style*="border-radius: 10px"][style*="rgba(245, 203, 80"]:hover {
  background: var(--notify-unread-hover) !important;
  background-color: var(--notify-unread-hover) !important;
}

div[style*="border-radius:10px"][style*="rgba(255,255,255"]:hover,
div[style*="border-radius:10px"][style*="rgba(255, 255, 255"]:hover,
div[style*="border-radius: 10px"][style*="rgba(255,255,255"]:hover,
div[style*="border-radius: 10px"][style*="rgba(255, 255, 255"]:hover {
  background: var(--notify-read-hover) !important;
  background-color: var(--notify-read-hover) !important;
}

div[style*="border-left:3px solid #F5CB50"],
div[style*="border-left: 3px solid #F5CB50"],
div[style*="border-left:3px solid #f5cb50"],
div[style*="border-left: 3px solid rgb(245, 203, 80)"] {
  border-left-color: var(--gold-fill) !important;
}

body > div[style*="rgba(28,28,36"] div[style*="color:#fff"],
body > div[style*="rgba(28,28,36"] div[style*="color: #fff"],
body > div[style*="rgba(28, 28, 36"] div[style*="color:#fff"],
body > div[style*="rgba(28, 28, 36"] div[style*="color: #fff"],
div[style*="#1e1e2e"] div[style*="color:#fff"],
div[style*="#1e1e2e"] div[style*="color: #fff"],
div[style*="border-radius:10px"] div[style*="color:#fff"],
div[style*="border-radius:10px"] div[style*="color: #fff"],
div[style*="border-radius: 10px"] div[style*="color:#fff"],
div[style*="border-radius: 10px"] div[style*="color: #fff"] {
  color: var(--strong-text) !important;
}

body > div[style*="rgba(28,28,36"] div[style*="color:#ddd"],
body > div[style*="rgba(28,28,36"] div[style*="color: #ddd"],
body > div[style*="rgba(28, 28, 36"] div[style*="color:#ddd"],
body > div[style*="rgba(28, 28, 36"] div[style*="color: #ddd"],
div[style*="#1e1e2e"] div[style*="color:#ddd"],
div[style*="#1e1e2e"] div[style*="color: #ddd"],
div[style*="border-radius:10px"] div[style*="color:#ddd"],
div[style*="border-radius:10px"] div[style*="color: #ddd"],
div[style*="border-radius: 10px"] div[style*="color:#ddd"],
div[style*="border-radius: 10px"] div[style*="color: #ddd"],
body > div[style*="rgba(28,28,36"] div[style*="color:#ccc"],
body > div[style*="rgba(28,28,36"] div[style*="color: #ccc"],
body > div[style*="rgba(28, 28, 36"] div[style*="color:#ccc"],
body > div[style*="rgba(28, 28, 36"] div[style*="color: #ccc"],
div[style*="#1e1e2e"] div[style*="color:#ccc"],
div[style*="#1e1e2e"] div[style*="color: #ccc"],
div[style*="border-radius:10px"] div[style*="color:#ccc"],
div[style*="border-radius:10px"] div[style*="color: #ccc"],
div[style*="border-radius: 10px"] div[style*="color:#ccc"],
div[style*="border-radius: 10px"] div[style*="color: #ccc"] {
  color: var(--body-text-color) !important;
}

body > div[style*="rgba(28,28,36"] div[style*="color:#999"],
body > div[style*="rgba(28,28,36"] div[style*="color: #999"],
body > div[style*="rgba(28, 28, 36"] div[style*="color:#999"],
body > div[style*="rgba(28, 28, 36"] div[style*="color: #999"],
div[style*="#1e1e2e"] div[style*="color:#999"],
div[style*="#1e1e2e"] div[style*="color: #999"],
div[style*="border-radius:10px"] div[style*="color:#999"],
div[style*="border-radius:10px"] div[style*="color: #999"],
div[style*="border-radius: 10px"] div[style*="color:#999"],
div[style*="border-radius: 10px"] div[style*="color: #999"],
body > div[style*="rgba(28,28,36"] i[style*="color:#999"],
body > div[style*="rgba(28,28,36"] i[style*="color: #999"],
body > div[style*="rgba(28, 28, 36"] i[style*="color:#999"],
body > div[style*="rgba(28, 28, 36"] i[style*="color: #999"],
div[style*="#1e1e2e"] i[style*="color:#999"],
div[style*="#1e1e2e"] i[style*="color: #999"],
div[style*="border-radius:10px"] i[style*="color:#999"],
div[style*="border-radius:10px"] i[style*="color: #999"],
div[style*="border-radius: 10px"] i[style*="color:#999"],
div[style*="border-radius: 10px"] i[style*="color: #999"],
body > div[style*="rgba(28,28,36"] i[style*="color:#666"],
body > div[style*="rgba(28,28,36"] i[style*="color: #666"],
body > div[style*="rgba(28, 28, 36"] i[style*="color:#666"],
body > div[style*="rgba(28, 28, 36"] i[style*="color: #666"],
div[style*="border-radius:10px"] i[style*="color:#666"],
div[style*="border-radius:10px"] i[style*="color: #666"],
div[style*="border-radius: 10px"] i[style*="color:#666"],
div[style*="border-radius: 10px"] i[style*="color: #666"] {
  color: var(--muted-text) !important;
}

body > div[style*="rgba(28,28,36"] i[style*="color:#999"]:hover,
body > div[style*="rgba(28, 28, 36"] i[style*="color:#999"]:hover,
div[style*="#1e1e2e"] i[style*="color:#999"]:hover,
div[style*="border-radius:10px"] i[style*="color:#999"]:hover,
div[style*="border-radius: 10px"] i[style*="color:#999"]:hover,
body > div[style*="rgba(28,28,36"] div[style*="color:#999"]:hover,
body > div[style*="rgba(28, 28, 36"] div[style*="color:#999"]:hover,
div[style*="#1e1e2e"] div[style*="color:#999"]:hover {
  color: var(--header-text) !important;
}

body > div[style*="rgba(28,28,36"] [style*="color:#F5CB50"],
body > div[style*="rgba(28,28,36"] [style*="color: #F5CB50"],
body > div[style*="rgba(28,28,36"] [style*="color:#f5cb50"],
body > div[style*="rgba(28, 28, 36"] [style*="color:#F5CB50"],
body > div[style*="rgba(28, 28, 36"] [style*="color: #F5CB50"],
div[style*="#1e1e2e"] [style*="color:#F5CB50"],
div[style*="#1e1e2e"] [style*="color: #F5CB50"],
div[style*="border-radius:10px"] [style*="color:#F5CB50"],
div[style*="border-radius:10px"] [style*="color: #F5CB50"],
div[style*="border-radius: 10px"] [style*="color:#F5CB50"],
div[style*="border-radius: 10px"] [style*="color: #F5CB50"] {
  color: var(--link-color) !important;
}

body > div[style*="rgba(28,28,36"] [style*="color:#F5CB50"]:hover,
body > div[style*="rgba(28, 28, 36"] [style*="color:#F5CB50"]:hover,
div[style*="#1e1e2e"] [style*="color:#F5CB50"]:hover,
div[style*="border-radius:10px"] [style*="color:#F5CB50"]:hover,
div[style*="border-radius: 10px"] [style*="color:#F5CB50"]:hover {
  color: var(--link-hover) !important;
}

body > div[style*="rgba(28,28,36"] [style*="color:#7BD389"],
body > div[style*="rgba(28,28,36"] [style*="color: #7BD389"],
body > div[style*="rgba(28, 28, 36"] [style*="color:#7BD389"],
div[style*="#1e1e2e"] [style*="color:#7BD389"],
div[style*="border-radius:10px"] [style*="color:#7BD389"],
div[style*="border-radius: 10px"] [style*="color:#7BD389"],
body > div[style*="rgba(28,28,36"] [style*="rgb(123, 211, 137)"],
body > div[style*="rgba(28, 28, 36"] [style*="rgb(123, 211, 137)"],
div[style*="border-radius:10px"] [style*="rgb(123, 211, 137)"],
div[style*="border-radius: 10px"] [style*="rgb(123, 211, 137)"] {
  color: var(--positive-text) !important;
}

/* Chrome rewrites the card builder's hex colors to rgb() in the style attribute. */
body > div[style*="rgba(28,28,36"] div[style*="color: rgb(255, 255, 255)"],
body > div[style*="rgba(28, 28, 36"] div[style*="color: rgb(255, 255, 255)"],
div[style*="rgba(245, 203, 80"] div[style*="color: rgb(255, 255, 255)"],
div[style*="rgba(255, 255, 255, 0.03)"] div[style*="color: rgb(255, 255, 255)"],
div[style*="rgba(255, 255, 255, 0.08)"] div[style*="color: rgb(255, 255, 255)"],
div[style*="#1e1e2e"] div[style*="color: rgb(255, 255, 255)"],
div[style*="rgb(30, 30, 46)"] div[style*="color: rgb(255, 255, 255)"] {
  color: var(--strong-text) !important;
}

body > div[style*="rgba(28,28,36"] div[style*="color: rgb(221, 221, 221)"],
body > div[style*="rgba(28, 28, 36"] div[style*="color: rgb(221, 221, 221)"],
div[style*="rgba(245, 203, 80"] div[style*="color: rgb(221, 221, 221)"],
div[style*="rgba(255, 255, 255, 0.03)"] div[style*="color: rgb(221, 221, 221)"],
div[style*="rgba(255, 255, 255, 0.08)"] div[style*="color: rgb(221, 221, 221)"],
div[style*="#1e1e2e"] div[style*="color: rgb(221, 221, 221)"],
div[style*="rgb(30, 30, 46)"] div[style*="color: rgb(221, 221, 221)"],
body > div[style*="rgba(28,28,36"] div[style*="color: rgb(204, 204, 204)"],
body > div[style*="rgba(28, 28, 36"] div[style*="color: rgb(204, 204, 204)"],
div[style*="rgba(245, 203, 80"] div[style*="color: rgb(204, 204, 204)"],
div[style*="rgba(255, 255, 255, 0.03)"] div[style*="color: rgb(204, 204, 204)"],
div[style*="rgba(255, 255, 255, 0.08)"] div[style*="color: rgb(204, 204, 204)"],
div[style*="#1e1e2e"] div[style*="color: rgb(204, 204, 204)"],
div[style*="rgb(30, 30, 46)"] div[style*="color: rgb(204, 204, 204)"] {
  color: var(--body-text-color) !important;
}

body > div[style*="rgba(28,28,36"] div[style*="color: rgb(153, 153, 153)"],
body > div[style*="rgba(28, 28, 36"] div[style*="color: rgb(153, 153, 153)"],
div[style*="rgba(245, 203, 80"] div[style*="color: rgb(153, 153, 153)"],
div[style*="rgba(255, 255, 255, 0.03)"] div[style*="color: rgb(153, 153, 153)"],
div[style*="rgba(255, 255, 255, 0.08)"] div[style*="color: rgb(153, 153, 153)"],
div[style*="#1e1e2e"] div[style*="color: rgb(153, 153, 153)"],
div[style*="rgb(30, 30, 46)"] div[style*="color: rgb(153, 153, 153)"],
body > div[style*="rgba(28,28,36"] i[style*="color: rgb(153, 153, 153)"],
body > div[style*="rgba(28, 28, 36"] i[style*="color: rgb(153, 153, 153)"],
div[style*="rgba(245, 203, 80"] i[style*="color: rgb(153, 153, 153)"],
div[style*="rgba(255, 255, 255, 0.03)"] i[style*="color: rgb(153, 153, 153)"],
div[style*="rgba(255, 255, 255, 0.08)"] i[style*="color: rgb(153, 153, 153)"],
div[style*="#1e1e2e"] i[style*="color: rgb(153, 153, 153)"],
div[style*="rgb(30, 30, 46)"] i[style*="color: rgb(153, 153, 153)"],
body > div[style*="rgba(28,28,36"] i[style*="color: rgb(102, 102, 102)"],
body > div[style*="rgba(28, 28, 36"] i[style*="color: rgb(102, 102, 102)"],
div[style*="rgba(245, 203, 80"] i[style*="color: rgb(102, 102, 102)"],
div[style*="rgba(255, 255, 255, 0.03)"] i[style*="color: rgb(102, 102, 102)"],
div[style*="rgba(255, 255, 255, 0.08)"] i[style*="color: rgb(102, 102, 102)"],
div[style*="border-radius: 10px"] i[style*="color: rgb(102, 102, 102)"] {
  color: var(--muted-text) !important;
}

body > div[style*="rgba(28,28,36"] [style*="color: rgb(245, 203, 80)"],
body > div[style*="rgba(28, 28, 36"] [style*="color: rgb(245, 203, 80)"],
div[style*="rgba(245, 203, 80"] [style*="color: rgb(245, 203, 80)"],
div[style*="rgba(255, 255, 255, 0.03)"] [style*="color: rgb(245, 203, 80)"],
div[style*="rgba(255, 255, 255, 0.08)"] [style*="color: rgb(245, 203, 80)"],
div[style*="#1e1e2e"] [style*="color: rgb(245, 203, 80)"],
div[style*="rgb(30, 30, 46)"] [style*="color: rgb(245, 203, 80)"] {
  color: var(--link-color) !important;
}

body > div[style*="rgba(28,28,36"] [style*="color: rgb(245, 203, 80)"]:hover,
body > div[style*="rgba(28, 28, 36"] [style*="color: rgb(245, 203, 80)"]:hover,
div[style*="rgba(245, 203, 80"] [style*="color: rgb(245, 203, 80)"]:hover,
div[style*="rgba(255, 255, 255, 0.03)"] [style*="color: rgb(245, 203, 80)"]:hover,
div[style*="rgba(255, 255, 255, 0.08)"] [style*="color: rgb(245, 203, 80)"]:hover,
div[style*="#1e1e2e"] [style*="color: rgb(245, 203, 80)"]:hover,
div[style*="rgb(30, 30, 46)"] [style*="color: rgb(245, 203, 80)"]:hover {
  color: var(--link-hover) !important;
}

/* ------------------------------------------------------------------ */
/* World browser tabs, capsules, carousels, For You cards              */
/* ------------------------------------------------------------------ */

.sg-wb-tabs {
  background: var(--overlay-control) !important;
  border-bottom-color: var(--border-color) !important;
  border-top-color: var(--border-color) !important;
}

.sg-wb-tab {
  color: var(--muted-text) !important;
  border-bottom: 2px solid transparent !important;
}

.sg-wb-tab:hover {
  color: var(--body-text-color) !important;
}

.sg-wb-tab[aria-current="page"] {
  color: var(--gold-text) !important;
  border-bottom-color: var(--gold-fill) !important;
}

.sg-wb-tab .sg-icon,
.sg-wb-tab[aria-current="page"] .sg-icon {
  color: inherit !important;
}

@media (max-width: 720px) and (min-height: 501px), (max-width: 720px) and (max-aspect-ratio: 1499/1000) {
  .sg-wb-tab[aria-current="page"] {
    border-top-color: var(--gold-fill) !important;
    border-bottom-color: transparent !important;
  }
}

.wc-pub-tile,
.wc-pub-row {
  background: var(--surface-bg) !important;
  border-color: var(--border-color) !important;
  color: var(--body-text-color) !important;
}

.wc-pub-tile-value {
  color: var(--heading) !important;
}

.wc-pub-tile-label,
.wc-pub-dates,
.wc-pub-stat dt,
.wc-pub-stat.is-quiet dd {
  color: var(--muted-text) !important;
}

.wc-pub-stat dd {
  color: var(--strong-text) !important;
}

.sg-badge,
.sg-badge.is-sm,
.wc-pub-version {
  background: var(--surface-raised) !important;
  border-color: var(--outline-color) !important;
  color: var(--body-text-color) !important;
}

.sg-badge.is-overlay,
.sg-world-art > .sg-badge,
.sg-world-art > .sg-badge.wc-tag {
  background: rgba(44, 36, 56, 0.78) !important;
  border-color: transparent !important;
  color: var(--on-primary) !important;
}

.sg-badge.is-gold,
.sg-badge.is-new {
  background: linear-gradient(to bottom, var(--gold-fill), var(--gold-deep)) !important;
  border-color: var(--gold-deep) !important;
  color: var(--on-gold) !important;
}

.sg-badge.is-danger {
  background: transparent !important;
  border-color: var(--danger-text) !important;
  color: var(--danger-text) !important;
}

.wc-switch {
  background: var(--surface-sunken) !important;
  border: 1px solid var(--outline-color) !important;
}

.wc-switch-btn {
  background: var(--surface-bg) !important;
  color: var(--body-text-color) !important;
  border-color: var(--border-color) !important;
}

.wc-switch-btn:hover {
  background: var(--hover-overlay) !important;
  color: var(--strong-text) !important;
}

.wc-switch-btn.is-on {
  background: var(--selected-bar) !important;
  border-color: var(--gold-text) !important;
  color: var(--strong-text) !important;
}

.wc-match {
  background: var(--surface-sunken) !important;
  border: 1px solid var(--outline-color) !important;
}

.wc-match-btn {
  background: transparent !important;
  color: var(--muted-text) !important;
}

.wc-match-btn:hover {
  background: var(--hover-overlay) !important;
  color: var(--strong-text) !important;
}

.wc-match-btn.is-on {
  background: var(--selected-bar) !important;
  border: 1px solid var(--gold-text) !important;
  color: var(--strong-text) !important;
}

.sg-carousel-arrow,
.wc-arrows .sg-carousel-arrow {
  background: var(--surface-sunken) !important;
  color: var(--body-text-color) !important;
  border: 1px solid var(--outline-color) !important;
}

.sg-carousel-arrow.is-next,
.wc-arrows .sg-carousel-arrow.is-next {
  background: var(--surface-raised) !important;
  color: var(--strong-text) !important;
}

.sg-carousel-arrow:hover,
.wc-arrows .sg-carousel-arrow:hover {
  background: var(--selected-bg) !important;
  color: var(--header-text) !important;
}

.wc-peek {
  background: linear-gradient(to top, rgba(44, 36, 56, 0.94) calc(100% - 40px), rgba(44, 36, 56, 0.62) calc(100% - 20px), rgba(44, 36, 56, 0)) !important;
}

.wc-peek p {
  color: var(--on-primary) !important;
}

.wc-wide-card,
.wc-spot-slide,
.wc-spot-frame {
  background: linear-gradient(var(--surface-bg), var(--surface-bg)) padding-box, var(--gold-edge) border-box !important;
  color: var(--body-text-color) !important;
}

.wc-wide-card .sg-t-h4,
.wc-spot-slide .sg-t-h4,
.wc-wide-text .sg-t-h4 {
  color: var(--heading) !important;
}

.wc-wide-meta,
.wc-wide-desc,
.wc-wide-desc p,
.wc-wide-foot,
.wc-spot-slide .wc-wide-meta,
.wc-spot-slide .wc-wide-desc,
.wc-spot-slide .wc-wide-foot {
  color: var(--body-text-color) !important;
}

.wc-wide-meta,
.wc-wide-foot,
.wc-spot-slide .wc-wide-meta,
.wc-spot-slide .wc-wide-foot {
  color: var(--muted-text) !important;
}

.wc-wide-meta b,
.wc-spot-slide .wc-wide-meta b {
  color: var(--body-text-color) !important;
}

/* ------------------------------------------------------------------ */
/* Story details modal                                                 */
/* ------------------------------------------------------------------ */

.wc-modal {
  background: var(--overlay-dim) !important;
}

.wc-modal-left {
  background: var(--surface-raised) !important;
  border-right-color: var(--border-color) !important;
}

.wc-modal-head,
.wc-modal-body,
.wc-modal-bar {
  border-color: var(--border-color) !important;
}

.wc-modal-bar {
  background: var(--surface-bg) !important;
  color: var(--body-text-color) !important;
}

.wc-modal-name {
  color: var(--heading) !important;
}

.wc-modal-byline,
.wc-modal-bar-info,
.wc-modal-hint,
.wc-tag-n {
  color: var(--muted-text) !important;
}

.wc-modal-about,
.wc-modal-block,
.wc-char-name {
  color: var(--body-text-color) !important;
}

.wc-modal-block .sg-t-caps {
  color: var(--gold-text) !important;
}

.wc-modal-close {
  color: var(--muted-text) !important;
}

.wc-modal-close:hover {
  background: var(--hover-overlay) !important;
  color: var(--strong-text) !important;
}

.wc-modal-nav,
.wc-details .wc-modal-nav {
  background: var(--surface-bg) !important;
  color: var(--strong-text) !important;
  border: 1px solid var(--outline-color) !important;
  box-shadow: var(--shadow-soft) !important;
}

.wc-modal-nav:hover,
.wc-details .wc-modal-nav:hover {
  background: var(--selected-bg) !important;
  color: var(--header-text) !important;
}

.wc-modal-actions .is-icon,
.wc-modal-close,
.wc-modal-art .wc-zoom {
  background: var(--surface-bg) !important;
  border: 1px solid var(--outline-color) !important;
  color: var(--body-text-color) !important;
}

.wc-modal-actions .is-icon:hover,
.wc-modal-art .wc-zoom:hover {
  background: var(--hover-overlay) !important;
  color: var(--header-text) !important;
}

.wc-modal-hint b {
  color: var(--strong-text) !important;
}

.wc-key {
  background: var(--surface-bg) !important;
  color: var(--body-text-color) !important;
  border-color: var(--outline-color) !important;
}

.sg-field-help,
.sg-choice-help,
.wc-pub-author > .sg-field-help {
  color: var(--helper-text) !important;
}

.sg-field-help.is-ok,
.wc-pub-author > .sg-field-help.is-ok {
  color: var(--positive-text) !important;
}

.sg-field-help.is-error,
.wc-pub-author > .sg-field-help.is-error {
  color: var(--danger-text) !important;
}

/* ------------------------------------------------------------------ */
/* AI model picker — match Player Notes                                */
/* ------------------------------------------------------------------ */

.wc-models .wc-edit-panel,
.wc-models .wc-mod-panel {
  background: var(--modal-bg) !important;
  background-color: var(--modal-bg) !important;
  background-image: none !important;
  border: 1px solid var(--border-color) !important;
  color: var(--body-text-color) !important;
  box-shadow: var(--shadow-soft) !important;
}

.wc-models .wc-edit-head,
.wc-models .wc-edit-foot {
  border-color: var(--border-color) !important;
}

.wc-models .wc-mod-eyebrow,
.wc-models-head {
  color: var(--muted-text) !important;
}

.wc-models .wc-modal-name {
  color: var(--header-text) !important;
}

.wc-models-key,
.wc-models-key-note,
.wc-models-note,
.wc-models-note-fold summary,
.wc-models-note-fold p,
.wc-model-reasoning,
.wc-model-tag {
  color: var(--muted-text) !important;
}

.wc-model-line.is-second,
.wc-model-about {
  color: var(--body-text-color) !important;
}

.wc-model-name,
.wc-model-free b,
.wc-model-tag.is-current {
  color: var(--strong-text) !important;
}

.wc-model-price,
.wc-model-coins {
  color: var(--gold-text) !important;
}

.wc-model:hover {
  background: var(--hover-overlay) !important;
  border-color: var(--outline-color) !important;
}

.wc-model.is-selected {
  background: var(--selected-bg) !important;
  border-color: var(--primary-fill) !important;
}

.wc-model:focus-visible {
  outline-color: var(--focus-ring) !important;
}

.wc-model-radio {
  border-color: var(--outline-color) !important;
}

.wc-model.is-selected .wc-model-radio {
  border-color: var(--primary-fill) !important;
  background: radial-gradient(circle, var(--primary-fill) 45%, transparent 50%) !important;
}

.wc-model-tag.is-current {
  border-color: var(--primary-fill) !important;
}

.wc-models .wc-edit-foot .sg-btn.is-quiet,
.wc-models .wc-edit-foot .sg-btn.is-ghost {
  background: transparent !important;
  background-image: none !important;
  color: var(--link-color) !important;
  border: 1px solid var(--outline-color) !important;
}

.wc-models .wc-edit-foot .sg-btn.is-quiet:hover,
.wc-models .wc-edit-foot .sg-btn.is-ghost:hover {
  background: var(--hover-overlay) !important;
  color: var(--link-hover) !important;
  border-color: var(--link-color) !important;
}

.wc-models .wc-edit-foot .sg-btn.is-primary,
.wc-models .wc-edit-foot .sg-btn.is-secondary {
  background: var(--primary-fill) !important;
  background-color: var(--primary-fill) !important;
  background-image: none !important;
  color: var(--on-primary) !important;
  border-color: var(--primary-fill) !important;
  text-shadow: none !important;
}

.wc-models .wc-edit-foot .sg-btn.is-primary:hover,
.wc-models .wc-edit-foot .sg-btn.is-secondary:hover {
  background: var(--primary-hover) !important;
  background-color: var(--primary-hover) !important;
  color: var(--on-primary) !important;
  border-color: var(--primary-hover) !important;
}

/* ------------------------------------------------------------------ */
/* Play-as-character chooser                                           */
/* ------------------------------------------------------------------ */

.sg-cc-chooser-panel {
  background: linear-gradient(var(--modal-bg), var(--modal-bg)) padding-box, var(--gold-edge-v) border-box !important;
  background-color: var(--modal-bg) !important;
  color: var(--body-text-color) !important;
  border-color: transparent !important;
  box-shadow: var(--shadow-soft) !important;
}

.sg-cc-chooser .wc-modal-close {
  background: var(--surface-bg) !important;
  border: 1px solid var(--outline-color) !important;
  color: var(--body-text-color) !important;
}

.sg-cc-card-name,
.sg-cc-as-text b,
.sg-cc-skill-name,
.sg-cc-value,
.sg-cc-empty b {
  color: var(--strong-text) !important;
}

.sg-cc-sheet .wc-modal-name,
.sg-cc-name-edit input.wc-modal-name {
  color: var(--header-text) !important;
}

.sg-cc-sheet .sg-t-caps,
.sg-cc-label,
.sg-cc-facts dt {
  color: var(--gold-text) !important;
}

.sg-cc-nav-pos,
.sg-cc-as-text small,
.sg-cc-sheet-note,
.sg-cc-note,
.sg-cc-desc,
.sg-cc-empty,
.sg-cc-skill-word {
  color: var(--muted-text) !important;
}

.sg-cc-value.is-long {
  background: var(--surface-raised) !important;
  border-color: var(--border-color) !important;
  color: var(--body-text-color) !important;
}

.sg-cc-text,
.sg-cc-select select {
  background: var(--input-bg) !important;
  color: var(--body-text-color) !important;
  border-color: var(--outline-color) !important;
}

.sg-cc-bar {
  background: var(--surface-bg) !important;
  color: var(--body-text-color) !important;
  border-top-color: var(--border-color) !important;
  box-shadow: 0 -8px 24px rgba(79, 55, 139, 0.1) !important;
}

.sg-cc-customize {
  color: var(--link-color) !important;
}

.sg-cc-customize:hover,
.sg-cc-customize:focus-visible {
  color: var(--link-hover) !important;
}

.sg-cc-ai {
  color: var(--link-color) !important;
}

.sg-cc-ai:hover,
.sg-cc-ai:focus-visible {
  color: var(--link-hover) !important;
}

.sg-cc-ai span {
  text-decoration-color: var(--link-color) !important;
}

.sg-cc-play,
.sg-cc-play.sg-btn.is-primary {
  background: var(--primary-fill) !important;
  background-image: none !important;
  color: var(--on-primary) !important;
  border-color: var(--primary-fill) !important;
  text-shadow: none !important;
}

.sg-cc-play:hover,
.sg-cc-play.sg-btn.is-primary:hover {
  background: var(--primary-hover) !important;
  color: var(--on-primary) !important;
  border-color: var(--primary-hover) !important;
}

/* ------------------------------------------------------------------ */
/* Tags modal chips                                                    */
/* ------------------------------------------------------------------ */

.wc-tchip:not(.is-in):not(.is-out),
.wc-fchip:not(.is-in):not(.is-out) {
  background: var(--surface-sunken) !important;
  border-color: var(--border-color) !important;
  color: var(--body-text-color) !important;
}

.wc-tchip:not(.is-in):not(.is-out):hover,
.wc-fchip:not(.is-in):not(.is-out):hover {
  background: var(--hover-overlay) !important;
  border-color: var(--link-color) !important;
  color: var(--strong-text) !important;
}

.wc-tchip-n {
  color: var(--muted-text) !important;
}

/* ------------------------------------------------------------------ */
/* World copied / notice dialog                                        */
/* ------------------------------------------------------------------ */

.wc-notice-panel,
.wc-notice .wc-edit-panel {
  background: var(--modal-bg) !important;
  background-color: var(--modal-bg) !important;
  background-image: none !important;
  border: 1px solid var(--border-color) !important;
  color: var(--body-text-color) !important;
  box-shadow: var(--shadow-soft) !important;
}

.wc-notice .wc-modal-name {
  color: var(--header-text) !important;
}

.wc-notice-body,
.wc-notice-body p,
.wc-notice-body .wc-notice-note {
  color: var(--body-text-color) !important;
}

.wc-notice-body .wc-notice-note a {
  color: var(--link-color) !important;
}

.wc-notice .wc-edit-foot .sg-btn.is-secondary,
.wc-notice .wc-edit-foot .sg-btn.is-quiet {
  background: transparent !important;
  background-image: none !important;
  color: var(--link-color) !important;
  border: 1px solid var(--outline-color) !important;
}

.wc-notice .wc-edit-foot .sg-btn.is-secondary:hover,
.wc-notice .wc-edit-foot .sg-btn.is-quiet:hover {
  background: var(--hover-overlay) !important;
  color: var(--link-hover) !important;
  border-color: var(--link-color) !important;
}

/* ------------------------------------------------------------------ */
/* Toggle switches                                                     */
/* ------------------------------------------------------------------ */

.sg-switch {
  border-color: var(--link-color) !important;
  background: var(--well-switch) !important;
}

.sg-switch::after {
  background: var(--muted-text) !important;
}

.sg-switch:not([disabled]):not([aria-checked="true"]):hover,
.sg-toggle-row:hover .sg-switch:not([disabled]):not([aria-checked="true"]) {
  border-color: var(--link-hover) !important;
}

.sg-switch[aria-checked="true"] {
  border-color: var(--primary-fill) !important;
  background: var(--primary-fill) !important;
  background-image: none !important;
}

.sg-switch[aria-checked="true"]::after {
  background: var(--on-primary) !important;
  box-shadow: none !important;
}

.sg-sr-filter-switch input {
  accent-color: var(--primary-fill) !important;
}

/* ------------------------------------------------------------------ */
/* Checkboxes and radio buttons                                        */
/* ------------------------------------------------------------------ */

.checkbox input,
.radio input {
  box-sizing: border-box !important;
  background: var(--selected-bg) !important;
  background-color: var(--selected-bg) !important;
  background-image: none !important;
  border: 0 !important;
  color: var(--strong-text) !important;
}

.checkbox input:hover,
.radio input:hover,
.checkbox input:checked,
.radio input:checked,
.checkbox input:checked:hover,
.radio input:checked:hover {
  background: var(--selected-bg) !important;
  background-color: var(--selected-bg) !important;
  background-image: none !important;
}

.radio input,
.radio input:focus {
  border-radius: 50% !important;
}

.radio input:checked:before {
  content: "" !important;
  display: block !important;
  width: 7px !important;
  height: 7px !important;
  border-radius: 50% !important;
  background: var(--primary-fill) !important;
  font-size: 0 !important;
  font-family: inherit !important;
}

.checkbox input:disabled,
.checkbox input[disabled],
.checkbox input[disabled]:hover,
.radio input:disabled,
.radio input[disabled],
.radio input[disabled]:hover {
  background: var(--surface-sunken) !important;
  background-color: var(--surface-sunken) !important;
  opacity: 0.55 !important;
}

/* ------------------------------------------------------------------ */
/* Comic Maker (iframe document)                                       */
/* Parent light mode already remaps --bg/--surface, so the comic       */
/* ground goes light while comic-only tokens stay pale-on-dark.        */
/* Major actions keep the gold fill: New comic, Next, Download, Send,  */
/* Generate, and Accept.                                               */
/* ------------------------------------------------------------------ */

html:has(.app) {
  color-scheme: var(--color-scheme) !important;

  --c-bg: var(--page-bg) !important;
  --c-heading: var(--header-text) !important;
  --c-body: var(--body-text-color) !important;
  --c-eyebrow: var(--gold-text) !important;
  --c-stat: var(--strong-text) !important;
  --c-gold-bright: #f9d390 !important;
  --c-gold-emboss: #f4c480 !important;
  --g-gold: linear-gradient(to bottom, #f3c384 0%, #bf8f50 100%) !important;
  --g-border: linear-gradient(to right, #8a6b1f 0%, #c9a227 50%, #8a6b1f 100%) !important;
  --g-card-glow: none !important;

  --bg: var(--page-bg) !important;
  --bg-image: none !important;
  --surface: var(--surface-bg) !important;
  --surface-2: var(--surface-sunken) !important;
  --surface-3: var(--surface-raised) !important;
  --border: var(--border-color) !important;
  --border-strong: var(--comic-border-strong) !important;
  --text: var(--body-text-color) !important;
  --text-dim: var(--muted-text) !important;
  --text-faint: var(--helper-text) !important;
  --accent: var(--comic-accent) !important;
  --accent-bright: var(--gold-text) !important;
  --accent-soft: var(--comic-accent-soft) !important;
  --accent-glow: var(--comic-accent-glow) !important;
  --danger: var(--danger-text) !important;
  --good: var(--positive-text) !important;

  --step-ink: var(--muted-text) !important;
  --step-gold: var(--header-text) !important;
  --step-gold-text: var(--link-color) !important;
}

html:has(.app),
html:has(.app) body,
html:has(.app) .app,
html:has(.app) .app-scroll {
  background: var(--page-bg) !important;
  background-color: var(--page-bg) !important;
  background-image: none !important;
  color: var(--body-text-color) !important;
}

html:has(.app) .header,
html:has(.app) .step-bar,
html:has(.app) .mobile-tabbar,
html:has(.app) .tab-pane-scripting .chat-input-row,
html:has(.app) .tab-pane-scripting .chat-attachments {
  background: var(--surface-bg) !important;
  background-image: none !important;
  border-color: var(--border-color) !important;
  color: var(--body-text-color) !important;
}

html:has(.app) .step-title,
html:has(.app) .home-comic-title,
html:has(.app) .source-choice-title,
html:has(.app) .cast-name,
html:has(.app) .cast-name-input,
html:has(.app) .cast-row.is-confirmed .cast-name,
html:has(.app) .comic-title-input,
html:has(.app) .modal h2,
html:has(.app) .empty-results h2,
html:has(.app) .empty-results .empty-title,
html:has(.app) .md .md-h {
  color: var(--header-text) !important;
}

html:has(.app) .comic-title-input::placeholder {
  color: var(--placeholder-text) !important;
}

html:has(.app) .step-lead,
html:has(.app) .step-text,
html:has(.app) .step-empty,
html:has(.app) .step-loading,
html:has(.app) .step-footer-info,
html:has(.app) .home-comic-when,
html:has(.app) .source-choice-sub,
html:has(.app) .adventure-meta,
html:has(.app) .adventure-when,
html:has(.app) .cast-who,
html:has(.app) .cast-found-note,
html:has(.app) .cast-desc-read,
html:has(.app) .cast-help,
html:has(.app) .cast-confirm-note,
html:has(.app) .field-hint,
html:has(.app) .generator-blurb,
html:has(.app) .chat-empty,
html:has(.app) .chat-empty-hint,
html:has(.app) .chat-role,
html:has(.app) .comic-page-n,
html:has(.app) .download-option-sub,
html:has(.app) .save-indicator,
html:has(.app) .strip-hint,
html:has(.app) .subtitle {
  color: var(--muted-text) !important;
}

html:has(.app) .strip-title,
html:has(.app) .results-header .strip-title,
html:has(.app) .generator-title,
html:has(.app) .field-label,
html:has(.app) .picker-section-title,
html:has(.app) .results-group-num,
html:has(.app) .cast-pages,
html:has(.app) .adventure-when.is-gold,
html:has(.app) .turn-sent {
  color: var(--gold-text) !important;
  text-shadow: none !important;
}

html:has(.app) .adventure-title,
html:has(.app) .turn-action,
html:has(.app) .download-option-title,
html:has(.app) .md strong,
html:has(.app) .md th {
  color: var(--strong-text) !important;
}

html:has(.app) .step-bar-tabs .step-tab,
html:has(.app) .step-bar-home,
html:has(.app) .step-bar .step-bar-menu,
html:has(.app) .mobile-tabbar .step-tab {
  color: var(--muted-text) !important;
}

html:has(.app) .step-bar-tabs .step-tab:hover,
html:has(.app) .step-bar-home:hover,
html:has(.app) .mobile-tabbar .step-tab:hover {
  color: var(--link-hover) !important;
}

html:has(.app) .step-bar-tabs .step-tab.active,
html:has(.app) .mobile-tabbar .step-tab.active {
  color: var(--header-text) !important;
}

html:has(.app) .step-bar-tabs .step-tab.active::after,
html:has(.app) .mobile-tabbar .step-tab.active::before {
  background: var(--primary-fill) !important;
}

html:has(.app) .step-bar-tabs .step-tab.active .step-tab-num {
  background: var(--primary-fill) !important;
  border-color: var(--primary-fill) !important;
  color: var(--on-primary) !important;
}

html:has(.app) .step-bar-tabs .step-tab-badge,
html:has(.app) .mobile-tabbar .step-tab-badge {
  background: var(--selected-bg) !important;
  color: var(--header-text) !important;
}

html:has(.app) .step-bar-home {
  border-right-color: var(--border-color) !important;
}

html:has(.app) .home-comic,
html:has(.app) .source-choice,
html:has(.app) .adventure-card,
html:has(.app) .source-chosen,
html:has(.app) .cast-row,
html:has(.app) .generator-shell,
html:has(.app) .chat-panel,
html:has(.app) .card,
html:has(.app) .upload-card,
html:has(.app) .result-card {
  background: var(--surface-bg) !important;
  border-color: var(--border-color) !important;
  color: var(--body-text-color) !important;
  box-shadow: none !important;
}

html:has(.app) .home-comic-open:hover,
html:has(.app) .source-choice:hover,
html:has(.app) .adventure-card:hover,
html:has(.app) .turn-row:hover {
  background: var(--hover-overlay) !important;
}

html:has(.app) .look-chip,
html:has(.app) .history-chip,
html:has(.app) .picker-tab,
html:has(.app) .variant-btn,
html:has(.app) .key-pill {
  background: var(--surface-sunken) !important;
  color: var(--body-text-color) !important;
  border-color: var(--border-color) !important;
}

html:has(.app) .look-chip:hover,
html:has(.app) .history-chip:hover,
html:has(.app) .picker-tab:hover,
html:has(.app) .variant-btn:hover {
  background: var(--selected-bg) !important;
  color: var(--strong-text) !important;
  border-color: var(--outline-color) !important;
}

html:has(.app) .look-chip.is-on,
html:has(.app) .picker-tab.is-on,
html:has(.app) .variant-btn.active {
  background: var(--primary-fill) !important;
  background-image: none !important;
  color: var(--on-primary) !important;
  border-color: var(--primary-fill) !important;
  text-shadow: none !important;
}

html:has(.app) .prompt-input,
html:has(.app) .model-select,
html:has(.app) .snapshot-input,
html:has(.app) .chat-input,
html:has(.app) .chat-edit-textarea,
html:has(.app) .name-modal-input,
html:has(.app) .modal-input,
html:has(.app) .cast-look-name,
html:has(.app) .cast-desc,
html:has(.app) select,
html:has(.app) textarea,
html:has(.app) input[type="text"],
html:has(.app) input[type="number"] {
  background: var(--input-bg) !important;
  background-color: var(--input-bg) !important;
  color: var(--body-text-color) !important;
  border-color: var(--border-color) !important;
}

html:has(.app) .model-select option,
html:has(.app) .model-select option:checked,
html:has(.app) select option {
  background: var(--surface-bg) !important;
  color: var(--body-text-color) !important;
}

html:has(.app) .ghost-btn,
html:has(.app) .btn-secondary,
html:has(.app) .cancel-btn,
html:has(.app) .step-footer .btn-secondary,
html:has(.app) .chat-plus-btn {
  background: var(--surface-bg) !important;
  color: var(--body-text-color) !important;
  border-color: var(--outline-color) !important;
}

html:has(.app) .ghost-btn:hover:not(:disabled),
html:has(.app) .btn-secondary:hover,
html:has(.app) .cancel-btn:hover,
html:has(.app) .chat-plus-btn:hover {
  background: var(--hover-overlay) !important;
  color: var(--link-hover) !important;
  border-color: var(--link-color) !important;
}

html:has(.app) .link-btn,
html:has(.app) .chat-next-btn,
html:has(.app) .md a {
  color: var(--link-color) !important;
}

html:has(.app) .link-btn:hover,
html:has(.app) .chat-next-btn:hover,
html:has(.app) .md a:hover {
  color: var(--link-hover) !important;
}

html:has(.app) .chat-bubble {
  background: var(--surface-raised) !important;
  color: var(--body-text-color) !important;
  border-color: var(--border-color) !important;
}

html:has(.app) .chat-message.user .chat-bubble {
  background: var(--user-bubble-bg) !important;
  color: var(--body-text-color) !important;
  border-color: var(--user-bubble-border) !important;
}

html:has(.app) .chat-quick-reply {
  background: var(--surface-sunken) !important;
  color: var(--body-text-color) !important;
  border-color: var(--border-color) !important;
}

html:has(.app) .chat-quick-reply.is-first {
  color: var(--gold-text) !important;
  border-color: var(--gold-fill) !important;
}

html:has(.app) .md code,
html:has(.app) .md pre,
html:has(.app) .md th {
  background: var(--surface-sunken) !important;
  color: var(--body-text-color) !important;
}

html:has(.app) .step-callout {
  background: var(--callout-bg) !important;
  border-color: var(--callout-border) !important;
  color: var(--body-text-color) !important;
}

html:has(.app) .step-callout.is-danger {
  background: var(--danger-bg) !important;
  border-color: var(--danger-border) !important;
  color: var(--danger-text) !important;
}

html:has(.app) .modal,
html:has(.app) .workspaces-popover,
html:has(.app) .snapshot-popover,
html:has(.app) .download-options,
html:has(.app) .image-picker-panel,
html:has(.app) .picker-popover,
html:has(.app) .editor-popover {
  background: var(--modal-bg) !important;
  background-image: none !important;
  color: var(--body-text-color) !important;
  border-color: var(--border-color) !important;
  box-shadow: var(--shadow-soft) !important;
}

html:has(.app) .modal-backdrop {
  background: var(--overlay-dim) !important;
}

html:has(.app) .icon-btn,
html:has(.app) .card-check,
html:has(.app) .card-reorder .icon-btn,
html:has(.app) .result-pick-badge,
html:has(.app) .result-delete,
html:has(.app) .result-info-btn,
html:has(.app) .result-fix-btn,
html:has(.app) .zoom-hint,
html:has(.app) .lightbox-close,
html:has(.app) .lightbox-nav,
html:has(.app) .lightbox-mode,
html:has(.app) .lightbox-counter,
html:has(.app) .prompt-attachment-tag {
  background: var(--overlay-control) !important;
  color: var(--body-text-color) !important;
  border-color: var(--border-color) !important;
}

html:has(.app) .generator-radio input {
  background: var(--selected-bg) !important;
  border: 0 !important;
}

html:has(.app) .generator-radio input:checked {
  background: radial-gradient(circle, var(--primary-fill) 0 3.5px, var(--selected-bg) 4px) !important;
  border: 0 !important;
}

html:has(.app) .step-footer-info {
  text-shadow: none !important;
}

html:has(.app) .step-footer .step-next,
html:has(.app) .step-footer .btn-secondary {
  box-shadow: var(--shadow-soft) !important;
}

html:has(.app) ::selection {
  background: var(--selected-bg) !important;
  color: var(--strong-text) !important;
}

/* Major comic actions stay gold. */
html:has(.app) .generate-btn,
html:has(.app) .btn-accept,
html:has(.app) .home-new,
html:has(.app) .step-next,
html:has(.app) .download-btn,
html:has(.app) .generate-btn.chat-send-btn {
  background: linear-gradient(to bottom, #f3c384 0%, #bf8f50 100%) !important;
  background-image: linear-gradient(to bottom, #f3c384 0%, #bf8f50 100%) !important;
  color: #221604 !important;
  border: 1.5px solid #f9d390 !important;
  text-shadow: 0 1px 0 #f4c480 !important;
}

html:has(.app) .generate-btn:hover:not(:disabled),
html:has(.app) .btn-accept:hover,
html:has(.app) .home-new:hover,
html:has(.app) .step-next:hover,
html:has(.app) .download-btn:hover,
html:has(.app) .generate-btn.chat-send-btn:hover:not(:disabled) {
  filter: brightness(1.05) !important;
  color: #221604 !important;
}

html:has(.app) .generate-btn .btn-cost,
html:has(.app) .chat-send-btn .btn-cost {
  color: #221604 !important;
  text-shadow: none !important;
}

/* Toolkit button and panel follow the chosen override mode. */
.iwtk-button,
.iwtk-panel {
  background: var(--menu-bg) !important;
  color: var(--body-text-color) !important;
  border: 1px solid var(--border-color) !important;
  box-shadow: var(--shadow-soft) !important;
}

.iwtk-button {
  opacity: 1 !important;
}

.iwtk-panel-group {
  color: var(--header-text) !important;
}

.iwtk-panel-note {
  color: var(--muted-text) !important;
}

.iwtk-panel-btn,
.iwtk-panel-select {
  background: var(--surface-raised) !important;
  color: var(--body-text-color) !important;
  border: 1px solid var(--outline-color) !important;
}

.iwtk-panel-btn.is-on {
  background: var(--primary-fill) !important;
  color: var(--on-primary) !important;
  border-color: var(--primary-fill) !important;
}

.iwtk-panel input[type="checkbox"] {
  accent-color: var(--primary-fill) !important;
}

    `,
    // [feature: layout] The first selector finds the turn's picture by the exact inline style IW gives its holder
    // (kept from HiEv's script); if IW changes that style string, this rule stops matching. --iwtk-pic-max comes from
    // sizeVars(). The .iwtk-pic-handle rules style the resize corner from placeHandle(). The last three rules widen the
    // page and the dialogs.
    layout: `
      .anvil-panel-section .has-components .anvil-spacing-above-small[style="min-height: 20px; text-align: center; overflow: clip; position: relative;"] > img {
        transition: margin-top 0.2s ease-out; width: auto !important; max-height: var(--iwtk-pic-max) !important; }
      .iwtk-pic-handle { position: absolute; z-index: 3; width: 22px; height: 22px; cursor: nwse-resize; touch-action: none; opacity: .35;
        border-right: 3px solid #d0bcff; border-bottom: 3px solid #d0bcff; border-bottom-right-radius: 6px; transition: opacity .15s; }
      .anvil-image:hover > .iwtk-pic-handle, .iwtk-pic-handle.iwtk-on { opacity: 1; }
      div.iw-video-player { transition: top 0.2s ease-out; width: 465px !important; height: 605px !important; }
      div.iw-video-player video { object-fit: contain !important; }
      div.iw-video-player, div.iw-video-player video { max-height: var(--iwtk-pic-max) !important; }
      .anvil-panel-section-container { max-width: 2000px !important; }
      .modal-lg, .modal-dialog:has(.anvil-role-saveload-dialog) { width: 90% !important; }
      @media (min-width: 768px) { .modal-sm { width: min(90vw, max(800px, 60%)); } }`,
    // [feature: editor]
    // The classes are added by markEditor(): CSS alone can't tell a Name box or these two effect fields apart.
    editor: `
      .anvil-panel-col.iwtk-name-col { flex: 1 1 0 !important; }
      .anvil-panel-col.iwtk-side-col { flex: 0 0 auto !important; }
      .flow-panel-item.iwtk-name { flex: 1 1 250px !important; width: auto !important; }
      .flow-panel-item.iwtk-name > input { width: 100% !important; }
      .flow-panel-item.iwtk-name-hint { flex-basis: 100% !important; }
      .flow-panel-item.iwtk-wide { width: auto !important; flex: 0 1 auto !important; max-width: 100%; }
      .iwtk-wide .ps-etb-row-wrap { min-width: 0; }
      .iwtk-wide .ps-etb-row.ps-etb-resizable { resize: both; width: 400px; min-width: 160px; max-width: 100%; }`,
    // [feature: reorder] .iwtk-* classes are all added by the Drag to reorder code; .iwtk-busy is also used by
    // alertBox() for its notes.
    reorder: `
      .iwtk-dragitem { position: relative; }
      .iwtk-grip { position: absolute; left: 4px; top: 12px; z-index: 5; width: 20px; height: 28px; display: flex; align-items: center; justify-content: center;
        color: #938F99; cursor: grab; font-size: 18px; line-height: 1; border-radius: 4px; user-select: none; touch-action: none; }
      html.iwtk-grabbing, html.iwtk-grabbing * { cursor: grabbing !important; user-select: none !important; }
      .iwtk-grip.iwtk-grip-tall { top: 6px; width: 24px; height: 96px; align-items: flex-start; padding-top: 25px; box-sizing: border-box; }
      .iwtk-grip:hover { color: #d0bcff; background: rgba(208, 188, 255, .12); }
      .iwtk-dragging { opacity: .45; }
      .iwtk-drop-before { box-shadow: 0 -3px 0 #d0bcff; }
      .iwtk-drop-after { box-shadow: 0 3px 0 #d0bcff; }
      .iwtk-busy { position: fixed; inset: 0; z-index: 2147483646; cursor: progress; }
      .iwtk-busy > div { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); background: #1d1b20; color: #e6e1e5;
        border: 1px solid #938F99; border-radius: 8px; padding: 8px 14px; font: 14px system-ui, sans-serif; }`,
  };
  const styles = {}; // the <style> element of each feature that is on, by name, plus styles.text for the text size
  // ---------- Text size and picture size ---------- [text size: standalone; picture size: feature: layout]
  // Text size for the story (IW's is 16 px) and picture size (a share of the window height below IW's top bar).
  // Both are kept in saved (as textSize and picScale) beside the switches, but neither is a switch: the panel shows
  // them as rows of buttons instead.
  const TEXT_SIZES = {Normal: 0, Large: 18, Larger: 20};
  const textSize = () => TEXT_SIZES[saved.textSize] !== undefined ? saved.textSize : 'Normal';
  const picScale = () => Math.min(1, Math.max(0.3, +saved.picScale || 1));
  const savePrefs = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode */ } };
  // sizeVars() runs every 200 ms; lastMax keeps it from writing the same value to the page each time.
  let lastMax = '';
  function sizeVars() { // the picture's height limit: what is left of the window below the top bar, times the chosen size
    const bar = document.querySelector('header.iw-top-bar'), h = bar ? bar.offsetHeight : 0;
    const max = `calc((100vh - ${h + 12}px) * ${picScale()})`;
    if (max !== lastMax) { lastMax = max; document.documentElement.style.setProperty('--iwtk-pic-max', max); }
  }
  // [shared] Adds or removes each feature's <style> to match its switch, then sets the text size (an empty rule for
  // Normal) and the picture height. Called at start, when the page has loaded, and on every switch change (apply).
  function applyStyles() {
    const root = document.head || document.documentElement;
    if (!root) return; // before the page exists (run at document-start): the DOMContentLoaded call adds them
    for (const [name, css] of Object.entries(CSS)) {
      const text = name === 'light' ? overrideCss() : css;
      if (on(name)) {
        if (!styles[name]) { styles[name] = document.createElement('style'); root.appendChild(styles[name]); }
        if (styles[name].textContent !== text) styles[name].textContent = text;
      }
      if (!on(name) && styles[name]) { styles[name].remove(); delete styles[name]; }
    }
    const px = TEXT_SIZES[textSize()];
    if (!styles.text) { styles.text = document.createElement('style'); root.appendChild(styles.text); }
    styles.text.textContent = px ? `.anvil-role-full-height-form .anvil-rich-text, .anvil-role-full-height-form .anvil-role-secondary-text,
      .anvil-role-full-height-form .anvil-role-option-button { font-size: ${px}px !important; }` : '';
    // [shared: always on, light mode or not; by ReggieDeane] Selection colors in text fields and code editors.
    // Edit-page TextAreas sit on pages that load CodeMirror. Its
    // `.cm-line::selection { background-color: transparent !important }` rule
    // also clears the highlight in ordinary inputs and textareas. Turn-page
    // boxes never load that sheet, so their selection stays visible.
    // CodeMirror editors draw their own highlight on .cm-selectionBackground;
    // the stock #404040 mark is faint on the dark field, and override modes
    // hide it unless .cm-content stays transparent. High Contrast also
    // recolors the selected editor text to white so it matches the fields.
    // Keep this sheet last, and keep ::-moz-selection in its own rule:
    // Chrome drops a whole selector list that includes an unknown pseudo.
    if (!styles.selection) { styles.selection = document.createElement('style'); }
    root.appendChild(styles.selection);
    styles.selection.textContent = `
textarea::selection,
input::selection {
  background-color: var(--iwtk-selection-bg, #6e6288) !important;
  color: var(--iwtk-selection-text, #ffffff) !important;
}
textarea::-moz-selection,
input::-moz-selection {
  background-color: var(--iwtk-selection-bg, #6e6288) !important;
  color: var(--iwtk-selection-text, #ffffff) !important;
}
.cm-editor .cm-selectionBackground,
.cm-editor.cm-focused .cm-selectionBackground {
  background-color: var(--iwtk-cm-selection-bg, var(--iwtk-selection-bg, #6e6288)) !important;
}
.cm-content {
  background-color: transparent !important;
}` + (on('light') && overrideMode() === 'High Contrast' ? `
.cm-editor .cm-line::selection,
.cm-editor .cm-line ::selection,
.cm-editor .cm-content::selection,
.cm-editor .cm-content ::selection {
  background-color: #000000 !important;
  color: #ffffff !important;
  -webkit-text-fill-color: #ffffff !important;
}
.cm-editor .cm-line::-moz-selection,
.cm-editor .cm-line ::-moz-selection,
.cm-editor .cm-content::-moz-selection,
.cm-editor .cm-content ::-moz-selection {
  background-color: #000000 !important;
  color: #ffffff !important;
}` : '');
    sizeVars();
  }

  // ---------- Emoji in light mode ---------- [feature: light, Inverted mode only]
  // A filter applies to whole elements, not to single letters, so the page's invert would leave color emoji inverted
  // (a yellow face turns dark olive). markEmoji wraps each run of color emoji in a <span class="iwtk-emoji">, which
  // INVERTED_CSS turns back. Only emoji drawn in color are matched (Emoji_Presentation, or any pictograph followed by
  // the emoji selector FE0F), with flags (two regional letters), skin tones and joined sequences (ZWJ) kept in one run; plain symbols such as © or
  // ™ are drawn in the text's color, so they must stay inverted with it. Text boxes and editable areas can't hold
  // markup, so emoji typed there stay inverted. The spans are left in place when light mode is switched off; outside
  // Inverted mode they do nothing. markEmoji(root) looks at the text under root; the MutationObserver at the bottom passes
  // it each node that was added or whose text changed.
  const EMOJI = /(?:\p{Regional_Indicator}{2}|\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)(?:[\u{1F3FB}-\u{1F3FF}]|\uFE0F|\u200D(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F?))*/gu;
  const NO_EMOJI_WRAP = 'script,style,textarea,input,select,option,[contenteditable],.iwtk-emoji';
  function markEmoji(root) {
    if (!root) return;
    const texts = [];
    if (root.nodeType === Node.TEXT_NODE) texts.push(root);
    else if (root.nodeType === Node.ELEMENT_NODE) {
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let t; (t = walk.nextNode());) texts.push(t);
    }
    for (const t of texts) {
      const parent = t.parentElement;
      EMOJI.lastIndex = 0; // a global regex keeps its place between calls (test, then matchAll) so start it over each time
      const found = EMOJI.test(t.nodeValue); EMOJI.lastIndex = 0;
      if (!parent || !found || parent.closest(NO_EMOJI_WRAP)) continue;
      const frag = document.createDocumentFragment(), text = t.nodeValue;
      let last = 0;
      for (const m of text.matchAll(EMOJI)) {
        if (m.index > last) frag.append(text.slice(last, m.index));
        const span = document.createElement('span'); span.className = 'iwtk-emoji'; span.textContent = m[0]; frag.append(span);
        last = m.index + m[0].length;
      }
      if (last < text.length) frag.append(text.slice(last));
      t.replaceWith(frag);
    }
  }

  // ---------- Keyboard shortcuts ---------- [feature: keys]
  // One keyup listener for the whole page. Each key presses one of IW's own buttons, found by its title, role or icon,
  // so nothing here talks to IW directly. With several pagers on a page, the arrows use the last one (.pop()).
  // 'e' opens the image instructions, or closes them when a dialog is already open.
  const clickFirst = (sel, i = 0) => { const b = $$(sel)[i]; if (b) b.click(); };
  document.addEventListener('keyup', e => {
    if (!on('keys') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (typing()) { if (e.key === 'Escape') document.activeElement.blur(); return; }
    switch (e.key) {
      case 'ArrowLeft': { const b = $$('[data-page="prev"]').pop(); if (b) b.click(); break; }
      case 'ArrowRight': { const b = $$('[data-page="next"]').pop(); if (b) b.click(); break; }
      case 'e':
        if (!$$('div.modal.alert-modal').length) clickFirst('[title="View/modify image instructions"] button');
        else $$('button.close').forEach(b => b.click());
        break;
      case 'g': { const s = $$('span').find(x => x.textContent.includes('Generate images for current turn')); if (s && s.parentElement) s.parentElement.click(); break; }
      case 'a': clickFirst('div[title="Previous image"] button'); break;
      case 's': clickFirst('div[title="Next image"] button'); break;
      case '1': case '2': case '3': clickFirst('[anvil-role="option-button"] button', +e.key - 1); break;
      case '4': { const t = $$('textarea')[0]; if (t) t.focus(); break; }
      case '5': { const t = $$('textarea')[1]; if (t) t.focus(); break; }
      case 'Escape': { const b = $$('.modal-content button').filter(visible); if (b.length === 1) b[0].click(); break; }
    }
  });

  // ---------- Enter to submit ---------- [feature: enter]
  // IW's own Enter handling differs by box: Enter takes the turn from the action box ("Or type any action you want
  // below") but is a new line in the storyteller box ("and/or tell the AI what should happen next"); both are sent by
  // the one Take action button. This makes the two boxes alike. Switched on, Enter (without Shift) in either box
  // presses Take action; switched off, Enter is a new line in both. Either way IW's own handler is kept from seeing the
  // key, so it can't send a second time or send when it should not. It is not known whether IW listens on keydown,
  // keypress or keyup, so all three are caught. The listeners are on window in the capture phase, which runs before
  // any listener on the box itself; stopping the event there keeps it from IW, while leaving out preventDefault
  // lets the browser still type the new line.
  const takeAction = () => $$('button').find(b => visible(b) && /^Take action$/i.test(norm(b.innerText)));
  function turnBox(el) { // el is one of the two boxes of a turn: a textarea after the action label, outside dialogs
    if (!el || el.tagName !== 'TEXTAREA' || el.closest('[role=dialog],.modal')) return false;
    const label = $$('body *').find(e => e.children.length === 0 && /Or type any action you want below/i.test(e.textContent) && visible(e));
    return !!label && !!(label.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) && !!takeAction();
  }
  // These run whether the switch is on or off: off is a behavior too (Enter is a new line in both boxes).
  for (const type of ['keydown', 'keypress', 'keyup']) {
    window.addEventListener(type, e => {
      if (e.key !== 'Enter' || e.ctrlKey || e.altKey || e.metaKey || e.isComposing || !turnBox(e.target)) return;
      e.stopImmediatePropagation(); // IW never sees Enter in these boxes
      if (!on('enter') || e.shiftKey) return; // a new line: the browser's default
      e.preventDefault(); // no new line; press Take action once, on keydown
      if (type === 'keydown') { const b = takeAction(); if (b && !b.disabled) b.click(); }
    }, true);
  }

  // ---------- Picture follows the text ---------- [feature: follow]
  // Moves the turn's picture (and video) down as you scroll, without pushing the page footer down.
  // How it works (adapted from HiEv's jQuery version): every 200 ms, pos is how far the top of the picture's column has
  // scrolled up under the top bar. The picture gets that as its top margin, so it stays level with the top of the
  // window. A tall margin can stretch the page and push the footer down; after each downward move the footer's place
  // is checked 100 ms later, and if it moved, the picture is pulled back by the same amount and that margin is kept
  // as the limit for this turn (imgState, per picture). The limit resets on a new turn, or when you scroll 80 px or
  // more back up. skip leaves the footer check out for the first three moves of a new turn, while IW is still
  // drawing it, and the check runs only when the turn has finished loading (its redo or save icon shows).
  const imgState = new WeakMap();
  const offsetTop = el => el.getBoundingClientRect().top + window.scrollY;
  // offsetTop: an element's top from the top of the page. positionTop: its top inside the nearest positioned ancestor,
  // minus its own top margin (so a margin set earlier is not counted twice).
  function positionTop(el) { // like jQuery's .position().top
    let p = el.offsetParent;
    while (p && p !== document.documentElement && getComputedStyle(p).position === 'static') p = p.offsetParent;
    const parentTop = !p || p === document.documentElement || p === document.body ? 0 : offsetTop(p) + (parseFloat(getComputedStyle(p).borderTopWidth) || 0);
    return offsetTop(el) - parentTop - (parseFloat(getComputedStyle(el).marginTop) || 0);
  }
  let skip = 0;
  function follow() {
    const images = $$('div.column-panel.col-padding-huge').filter(d => d.querySelector('img') && !d.classList.contains('anvil-role-full-height-form'));
    const videos = $$('div.iw-video-player');
    if (!images.length && !videos.length) return;
    const img = images[0] && images[0].querySelector('img');
    if (!img) return;
    const holder = $$('.anvil-role-full-height-form > div').find(d => d.contains(img));
    if (!holder) return;
    const bar = document.querySelector('header.iw-top-bar');
    const pos = Math.floor(Math.max(0, document.documentElement.scrollTop - Math.ceil(positionTop(holder)) + (bar ? bar.offsetHeight : 0)));
    const mtop = parseFloat(getComputedStyle(img).marginTop) || 0, diff = pos - mtop;
    const st = imgState.get(img) || {}; imgState.set(img, st);
    const turn = $$('.anvil-role-secondary-text .label-text').filter(x => x.textContent.includes('Turn number')).map(x => x.textContent).join('');
    let limit = Infinity;
    if (st.turn !== turn) { st.turn = turn; delete st.limit; skip = 3; }
    else if (diff < -80) delete st.limit;
    else limit = st.limit ?? Infinity;
    const loaded = $$('i.left.fa-redo, i.left.fa-floppy-o').some(visible);
    if (!loaded) limit = Infinity;
    if ((pos <= limit || mtop < limit) && Math.abs(diff) >= 4) {
      const footerEl = document.querySelector('[anvil-role="footer-panel"]'), footer = footerEl ? offsetTop(footerEl) : Infinity;
      img.style.marginTop = Math.min(pos, limit) + 'px';
      videos.forEach(v => { v.style.top = Math.min(pos, limit) + 'px'; });
      if (loaded && skip-- <= 0 && diff > 0) {
        setTimeout(() => { // if the footer moved down, the picture went too far: hold it there
          const f = document.querySelector('[anvil-role="footer-panel"]');
          if (f && offsetTop(f) > footer + 4) {
            const newLimit = Math.round((parseFloat(getComputedStyle(img).marginTop) || 0) + footer - offsetTop(f));
            st.limit = newLimit; img.style.marginTop = newLimit + 'px';
            videos.forEach(v => { v.style.top = newLimit + 'px'; });
          }
        }, 100);
      }
    }
  }

  // ---------- Picture size handle ---------- [feature: layout]
  // A corner on the turn's picture: drag it up to make the picture smaller (down to 30% of the window height) or down to
  // make it bigger again (up to the full height below the top bar). Double-click it for the full size. Kept per browser.
  // One handle element, moved onto whichever picture is showing (placeHandle runs every 200 ms). sizing holds the
  // drag's start (pointer y, picture height and scale); the new scale is the start scale times the new height over
  // the start height, kept between 0.3 and 1 and rounded to whole percents. setPointerCapture keeps the drag going
  // when the pointer leaves the small handle.
  let handle = null, sizing = null;
  function placeHandle() {
    const img = $$('div.column-panel.col-padding-huge img').find(i => i.parentElement.classList.contains('anvil-image') && visible(i));
    if (!on('layout') || !img) { if (handle) handle.remove(); return; }
    if (!handle) {
      handle = document.createElement('div'); handle.className = 'iwtk-pic-handle'; handle.title = 'Drag to resize the picture; double-click for full size';
      handle.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault(); e.stopPropagation();
        const cur = handle.parentElement.querySelector('img');
        sizing = {y: e.clientY, h: cur.offsetHeight, scale: picScale()};
        handle.setPointerCapture(e.pointerId); handle.classList.add('iwtk-on');
      });
      handle.addEventListener('pointermove', e => {
        if (!sizing) return;
        saved.picScale = Math.round(100 * Math.min(1, Math.max(0.3, sizing.scale * (sizing.h + e.clientY - sizing.y) / sizing.h))) / 100; sizeVars(); placeHandle();
      });
      const stop = () => { if (!sizing) return; sizing = null; handle.classList.remove('iwtk-on'); savePrefs(); refreshPanel(); };
      handle.addEventListener('pointerup', stop); handle.addEventListener('pointercancel', stop);
      handle.addEventListener('dblclick', () => { saved.picScale = 1; savePrefs(); sizeVars(); refreshPanel(); });
    }
    if (handle.parentElement !== img.parentElement) img.parentElement.appendChild(handle);
    handle.style.left = (img.offsetLeft + img.offsetWidth - 24) + 'px';
    handle.style.top = (img.offsetTop + img.offsetHeight - 24) + 'px';
  }

  // ---------- Always show secret info, close the Discord popup ---------- [features: secrets, discord]
  // Both run on every page change (the MutationObserver at the bottom). revealSecrets presses the Reveal button only
  // while it shows the eye icon (hidden), so it does not hide the info again. closeDiscord knows the popup by its
  // invite link and presses its green (btn-success) button, which closes it.
  function revealSecrets() {
    for (const b of $$('[title^="Reveal secret information"] button')) if (visible(b) && b.querySelector('i.fa-eye')) b.click();
  }
  function closeDiscord() {
    if (document.querySelector('.modal-content a[href="https://discord.gg/eJKbKwdArY"]')) $$('.modal-content .btn-success').forEach(b => b.click());
  }

  // ---------- Wider editor fields ---------- [feature: editor; needs CSS.editor]
  // Name boxes (blocks, characters, tracked items, triggers) sit in a fixed 250 px slot beside a half-width column of
  // buttons. Each is marked once: the box fills its row, the button column shrinks to its buttons, and the hint under
  // it keeps its own line. The Description and Updating Instructions boxes of a Modify tracked item details effect
  // get a width you can drag (IW lets them grow only in height).
  const WIDE = new Set(['Change Item Description', 'Change Updating Instructions']);
  const labelBefore = item => { // the text of the nearest earlier item in the row that has some (spacers have none)
    for (let s = item.previousElementSibling; s; s = s.previousElementSibling) { const t = s.textContent.trim(); if (t) return t; }
    return '';
  };
  // markEditor marks each text box once (iwtk-seen), since it runs on every page change. A Name box is a text box whose
  // nearest labelled item before it reads "Name:". From there it walks up to the column that holds the box (the first
  // anvil-panel-col with siblings) and marks that column to grow and its siblings (the button column) to shrink. The
  // second loop finds the resizable text boxes (.ps-etb-outer, IW's script editor field) by the label before them.
  function markEditor() {
    for (const input of $$('.flow-panel-item:not(.iwtk-seen) > input.anvil-text-box')) {
      const item = input.parentElement; item.classList.add('iwtk-seen');
      if (labelBefore(item) !== 'Name:') continue;
      item.classList.add('iwtk-name');
      for (let s = item.nextElementSibling; s; s = s.nextElementSibling) if (s.textContent.trim()) s.classList.add('iwtk-name-hint');
      let col = item.parentElement;
      while (col && !(col.classList.contains('anvil-panel-col') && col.parentElement && col.parentElement.children.length > 1)) col = col.parentElement;
      if (col) { col.classList.add('iwtk-name-col'); for (const s of col.parentElement.children) if (s !== col) s.classList.add('iwtk-side-col'); }
    }
    for (const item of $$('.flow-panel-item:not(.iwtk-seen):has(> .anvil-container .ps-etb-outer)')) {
      item.classList.add('iwtk-seen');
      if (WIDE.has(labelBefore(item))) item.classList.add('iwtk-wide');
    }
  }

  // ---------- Drag to reorder ---------- [feature: reorder; needs CSS.reorder]
  // IW's editor moves a block, character, tracked item, trigger, effect or condition one place per click of its up or
  // down arrow, and redraws the whole list after each click. Each item gets a grip; dropping it elsewhere in the same
  // list presses that item's own arrow as many times as needed, so IW itself does the moving and keeps its data right.
  // Lists use angle icons, effects and conditions chevrons; the arrow buttons have no text (unlike the Name: toggle).
  const isArrow = (b, dir) => !b.textContent.trim() && !!b.querySelector(`i.fa-angle-${dir}, i.fa-chevron-${dir}`);
  const ownArrow = (item, dir) => $$('button', item).find(b => isArrow(b, dir)); // an item's own arrows come before any nested item's
  // The list entry an arrow moves: the lowest ancestor with a sibling that has an arrow at the same depth, as entries
  // of one list share a template. (Depth matters: a tracked item's header sits beside its own list of fields.)
  // itemOfArrow walks up from a down arrow, one level (d) at a time. At each level it asks whether a sibling holds a
  // down arrow at the same depth below that sibling as this arrow is below the current element. If so, the current
  // element and that sibling are two entries of one list, and the current element is this arrow's entry.
  const depthIn = (el, top) => { let d = 0; for (let x = el; x && x !== top; x = x.parentElement) d++; return d; };
  function itemOfArrow(btn) {
    for (let x = btn, d = 0; x.parentElement && x.parentElement !== document.body; x = x.parentElement, d++) {
      if (x.parentElement.children.length < 2) continue;
      for (const s of x.parentElement.children)
        if (s !== x && $$('button', s).some(b => isArrow(b, 'down') && depthIn(b, s) === d)) return x;
    }
    return null;
  }
  // drag: the drag in progress (entry, its list, grip, last pointer position). dropMark: the entry that shows the drop
  // line. moving: true while moveTo() is pressing arrows, so a new drag can't start.
  let drag = null, dropMark = null, moving = false;
  // markDrag gives each list entry a grip, once. It starts from each down arrow not yet seen, finds its entry, and
  // keeps only entries whose own first down arrow is that one and which also have an up arrow (so a nested list's
  // arrows don't give the outer entry a second grip).
  function markDrag() {
    for (const btn of $$('button:not(.iwtk-arrow-seen)')) {
      if (!isArrow(btn, 'down')) continue;
      btn.classList.add('iwtk-arrow-seen');
      const item = itemOfArrow(btn);
      if (!item || item.classList.contains('iwtk-dragitem') || ownArrow(item, 'down') !== btn || !ownArrow(item, 'up')) continue;
      item.classList.add('iwtk-dragitem');
      const grip = document.createElement('span');
      grip.className = 'iwtk-grip'; grip.textContent = '⠿'; grip.title = 'Drag to move';
      // An entry with a Name: header (block, character, tracked item, trigger) gets a strip down its left edge as far as
      // the hint under the name, with the dots level with "Name:"; conditions and effects keep a small grip in the corner.
      if ($$('button', item).some(b => b.textContent.trim() === 'Name:')) grip.classList.add('iwtk-grip-tall');
      item.prepend(grip);
    }
  }
  // Pointer events rather than HTML drag and drop, so it works with a finger as well as a mouse.
  // dragItemAt: the entry of this list under the point. Starting from whatever is under the pointer, it climbs from one
  // marked entry to the next one out until it reaches an entry directly in the dragged one's list.
  const dragItemAt = (x, y, list) => {
    let el = document.elementFromPoint(x, y), it = el && el.closest('.iwtk-dragitem');
    while (it && it.parentElement !== list) it = it.parentElement && it.parentElement.closest('.iwtk-dragitem');
    return it;
  };
  const clearMark = () => { if (dropMark) dropMark.classList.remove('iwtk-drop-before', 'iwtk-drop-after'); dropMark = null; };
  function autoScroll() { // scroll while the pointer is held near the top or bottom of the window
    if (!drag) return;
    const edge = 70, y = drag.y, v = y < edge ? -(edge - y) / 3 : y > innerHeight - edge ? (y - innerHeight + edge) / 3 : 0;
    if (v) { scrollBy(0, v); markDrop(drag.x, drag.y); }
    requestAnimationFrame(autoScroll);
  }
  function markDrop(x, y) {
    clearMark();
    const over = dragItemAt(x, y, drag.list);
    if (!over || over === drag.item) return;
    const r = over.getBoundingClientRect();
    over.classList.add(y < r.top + r.height / 2 ? 'iwtk-drop-before' : 'iwtk-drop-after'); dropMark = over;
  }
  // The listeners are on the document in the capture phase (the last argument, true), so they see the pointer before
  // IW's own handlers, and they do nothing unless a drag started on a toolkit grip.
  document.addEventListener('pointerdown', e => {
    const grip = e.target.closest && e.target.closest('.iwtk-grip');
    if (!grip || e.button !== 0 || !on('reorder') || moving) return;
    e.preventDefault();
    const item = grip.parentElement;
    drag = {item, list: item.parentElement, grip, x: e.clientX, y: e.clientY};
    try { grip.setPointerCapture(e.pointerId); } catch { /* still works without */ }
    item.classList.add('iwtk-dragging'); document.documentElement.classList.add('iwtk-grabbing');
    requestAnimationFrame(autoScroll);
  }, true);
  document.addEventListener('pointermove', e => {
    if (!drag) return;
    e.preventDefault(); drag.x = e.clientX; drag.y = e.clientY; markDrop(e.clientX, e.clientY);
  }, true);
  const endDrag = drop => {
    if (!drag) return;
    const {item, list} = drag, mark = dropMark, after = !!mark && mark.classList.contains('iwtk-drop-after');
    item.classList.remove('iwtk-dragging'); document.documentElement.classList.remove('iwtk-grabbing'); clearMark(); drag = null;
    if (!drop || !mark) return;
    // at is the gap the line marks (before or after the marked entry); to is the entry's index once it has left its
    // old place, which is one less than the gap when the gap lies below it.
    const kids = [...list.children], from = kids.indexOf(item), at = kids.indexOf(mark) + (after ? 1 : 0), to = at > from ? at - 1 : at;
    if (from >= 0 && to !== from) moveTo(list, from, to);
  };
  document.addEventListener('pointerup', e => { if (drag) { markDrop(e.clientX, e.clientY); endDrag(true); } }, true);
  document.addEventListener('pointercancel', () => endDrag(false), true);
  document.addEventListener('keydown', e => { if (drag && e.key === 'Escape') endDrag(false); }, true);
  // IW redraws the list after each click, sometimes at once and sometimes a moment later, and an old entry's arrows
  // still move the item it was drawn for. So the moving item is followed by its text: each click waits until the item
  // shows up one place further on before the next.
  // sig: a fingerprint of an entry (its field values and the start of its text) to know it again after a redraw.
  // until: checks test() every 40 ms and resolves true when it passes, or false after ms milliseconds.
  const sig = el => [...el.querySelectorAll('input, textarea')].map(i => i.value).join('|') + '|' + el.textContent.replace(/⠿/g, '').slice(0, 300);
  const until = (test, ms) => new Promise(done => {
    const t0 = Date.now(), tick = () => test() ? done(true) : Date.now() - t0 > ms ? done(false) : setTimeout(tick, 40);
    tick();
  });
  async function moveTo(list, from, to) {
    moving = true;
    const dir = to > from ? 'down' : 'up', step = dir === 'down' ? 1 : -1, steps = Math.abs(to - from);
    const id = sig(list.children[from]);
    const busy = document.createElement('div'); busy.className = 'iwtk-busy'; busy.innerHTML = '<div></div>'; document.body.appendChild(busy);
    let at = from, note = '';
    try {
      for (let i = 0; i < steps; i++) {
        busy.firstChild.textContent = `Moving… ${i + 1} of ${steps}`;
        await new Promise(r => setTimeout(r, 30)); // let the message show: each IW redraw holds up the page for a moment
        const entry = list.children[at], btn = entry && ownArrow(entry, dir);
        if (!btn || btn.disabled || sig(entry) !== id) { note = 'the list changed'; break; }
        btn.click();
        if (!await until(() => list.children[at + step] && sig(list.children[at + step]) === id, 20000)) { note = 'IW did not redraw the list'; break; }
        at += step;
      }
    } finally { busy.remove(); moving = false; }
    if (note) alertBox(`Stopped after ${Math.abs(at - from)} of ${steps} moves: ${note}.`);
  }
  // [shared within reorder] Also styled by CSS.reorder (.iwtk-busy).
  function alertBox(text) { // a short note at the bottom of the page (a real alert() would block the page)
    const n = document.createElement('div'); n.className = 'iwtk-busy'; n.style.pointerEvents = 'none'; n.innerHTML = '<div></div>'; n.firstChild.textContent = text;
    document.body.appendChild(n); setTimeout(() => n.remove(), 5000);
  }

  // ---------- Record offered options ---------- [feature: options]
  // IW shows the offered options only while a turn waits for your action, and neither Export story nor the debug
  // export keeps them afterwards. Every 1.5 seconds this reads the turn heading and the option buttons, and stores
  // {world, character, turn, options} in this browser once the turn is idle. Read only: no clicks, no requests.
  const DB = 'iw-options-log', STORE = 'turns';
  // IndexedDB helpers. openDb opens (or creates) the database. tx runs fn on the store in one transaction and resolves
  // with the result of the request fn returned, once the transaction has finished (so a write is saved by then).
  const openDb = () => new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, {keyPath: 'key'});
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => { const db = await openDb(); return new Promise((res, rej) => { const t = db.transaction(STORE, mode), q = fn(t.objectStore(STORE)); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
  const options = {
    list: () => tx('readonly', s => s.getAll()),
    clear: async () => { await tx('readwrite', s => s.clear()); lastOptions = ''; refreshPanel(); },
  };
  // heading finds the one leaf element whose text ends ", turn N" and splits it into world, character and turn.
  function heading() { // "<world> - <character>, turn <n>"
    const h = $$('h1,h2,h3,h4,div,span').find(e => e.children.length === 0 && /,\s*turn\s+\d+\s*$/i.test(norm(e.textContent)) && visible(e));
    const m = h && norm(h.textContent).match(/^(.*?)\s*[-–—]\s*(.*?),\s*turn\s+(\d+)\s*$/i);
    return m ? {world: m[1], character: m[2], turn: +m[3]} : null;
  }
  // offered: compareDocumentPosition(label) & FOLLOWING is true when the label comes after the button in the page,
  // so these are buttons above the label. Option buttons are told from icon buttons by their text (12+ characters),
  // dialogs are skipped, and the last six are kept.
  function offered() { // the option buttons sit above "Or type any action you want below"
    const label = $$('body *').find(e => e.children.length === 0 && /Or type any action you want below/i.test(e.textContent) && visible(e));
    if (!label) return null;
    return $$('button').filter(b => visible(b) && (b.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING) && norm(b.innerText).length >= 12 && !b.closest('[role=dialog],.modal'))
      .map(b => norm(b.innerText)).slice(-6);
  }
  // lastOptions: what was stored last, so the same turn's options are not written again every 1.5 s.
  let lastOptions = '';
  // A turn counts as waiting for the player when there is a heading, no Cancel turn button (IW shows it while
  // generating) and a Take action button.
  async function recordOptions() {
    try {
      const h = heading();
      if (!h || $$('button,a').some(b => visible(b) && /^Cancel turn$/i.test(norm(b.innerText))) || !$$('button').some(b => visible(b) && /^Take action$/i.test(norm(b.innerText)))) return;
      const o = offered(); if (!o || !o.length) return;
      const key = h.world + '|' + h.character + '|' + h.turn, sig = key + '|' + o.join('␟');
      if (sig === lastOptions) return; lastOptions = sig;
      await tx('readwrite', s => s.put({key, ...h, options: o, seenAt: new Date().toISOString()}));
      refreshPanel();
    } catch (e) { console.warn('IW-Builder Toolkit, options:', e); }
  }
  // Downloads by a temporary link to a Blob (no server, no extra permission).
  async function downloadOptions() {
    const all = await options.list();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(all, null, 1)], {type: 'application/json'}));
    a.download = 'IW-Options-' + new Date().toISOString().slice(0, 19).replaceAll(':', '-') + '.json';
    document.body.appendChild(a); a.click(); a.remove();
  }

  // ---------- Panel ---------- [shared: the switches for every feature]
  // The IW button and the panel above it. Inline styles are the default dark look; Override Display Mode
  // restyles them from the chosen mode's vars. buildPanel runs once; refreshPanel redraws the panel's contents
  // from scratch each time anything changes (cheap: a few dozen elements), and only while it is open, but
  // always updates the button's count of recorded options.
  let panel, button;
  function buildPanel() {
    button = document.createElement('button');
    button.className = 'iwtk-button';
    button.textContent = 'IW'; button.title = 'IW-Builder Toolkit';
    button.style.cssText = 'position:fixed;left:8px;bottom:max(8px,env(safe-area-inset-bottom));z-index:2147483646;padding:3px 8px;border-radius:6px;border:1px solid #6b5fb5;background:#1b1830;color:#eee;font:12px system-ui,sans-serif;opacity:.6;cursor:pointer';
    panel = document.createElement('div');
    panel.className = 'iwtk-panel';
    panel.style.cssText = 'position:fixed;left:8px;bottom:calc(max(8px,env(safe-area-inset-bottom)) + 30px);z-index:2147483646;width:min(340px,calc(100vw - 16px));box-sizing:border-box;padding:10px 12px;border-radius:10px;background:#1b1830;color:#eee;font:13px/1.4 system-ui,sans-serif;box-shadow:0 4px 20px rgba(0,0,0,.5);border:1px solid #6b5fb5;display:none';
    button.onclick = () => { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; refreshPanel(); };
    document.body.append(panel, button);
  }
  const act = (label, title, fn) => { const b = document.createElement('button'); b.className = 'iwtk-panel-btn'; b.textContent = label; b.title = title; b.style.cssText = 'margin:4px 6px 0 0;padding:4px 9px;border-radius:6px;border:1px solid #888;background:#2a2645;color:#eee;font:inherit;cursor:pointer'; b.onclick = fn; return b; };
  async function refreshPanel() {
    if (!panel) return;
    let count = 0; try { count = (await options.list()).length; } catch { /* no IndexedDB */ }
    button.textContent = on('options') && count ? 'IW · ' + count : 'IW';
    if (panel.style.display === 'none') return;
    panel.replaceChildren();
    const h = document.createElement('div'); h.textContent = 'IW-Builder Toolkit'; h.style.cssText = 'font-weight:600;margin-bottom:6px'; panel.append(h);
    // Rows are drawn in FEATURES order, with a heading whenever the group changes. The Text size and Picture rows
    // (sizeRows) go in when the Story Mode group ends, so they sit under its switches.
    let group = '';
    const sizeRows = () => {
      const row = (label, kids) => { const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:6px;align-items:center;margin:5px 0 3px;flex-wrap:wrap'; const l = document.createElement('span'); l.textContent = label; l.style.minWidth = '74px'; r.append(l, ...kids); return r; };
      const pick = (name, current, fn) => { const b = act(name, '', fn); b.style.margin = '0'; b.style.padding = '2px 8px'; if (name === current) { b.classList.add('is-on'); b.style.background = '#6b5fb5'; b.style.borderColor = '#d0bcff'; } return b; };
      panel.append(row('Text size', Object.keys(TEXT_SIZES).map(n => pick(n, textSize(), () => { saved.textSize = n; savePrefs(); apply(); }))));
      const pct = Math.round(picScale() * 100), note = document.createElement('span');
      note.className = 'iwtk-panel-note';
      note.textContent = pct === 100 ? 'fits the window' : pct + '% of the window'; note.style.color = '#bbb';
      const kids = [note]; if (pct !== 100) kids.push(pick('Full size', '', () => { saved.picScale = 1; savePrefs(); apply(); }));
      const r = row('Picture', kids); r.title = 'Drag the corner at the bottom right of the turn\'s picture to resize it (needs Reading layout)'; panel.append(r);
    };
    for (const [name, f] of Object.entries(FEATURES)) {
      if (f.group !== group) {
        if (group === 'Story Mode') sizeRows();
        group = f.group;
        const g = document.createElement('div'); g.className = 'iwtk-panel-group'; g.textContent = group;
        g.style.cssText = 'margin:8px 0 2px;font-size:12px;font-weight:600;color:#a99fe0';
        panel.append(g);
      }
      const row = document.createElement('label'); row.title = f.help; row.style.cssText = 'display:flex;gap:8px;align-items:center;margin:3px 0;cursor:pointer';
      const box = document.createElement('input'); box.type = 'checkbox'; box.checked = on(name); box.onchange = () => set(name, box.checked);
      row.append(box, document.createTextNode(f.label)); panel.append(row);
      if (name === 'light' && on('light')) {
        const modeRow = document.createElement('div');
        modeRow.style.cssText = 'display:flex;gap:8px;align-items:center;margin:2px 0 6px 22px';
        const sel = document.createElement('select');
        sel.title = 'Mode to impose while Override Display Mode is on';
        sel.className = 'iwtk-panel-select';
        sel.style.cssText = 'padding:2px 6px;border-radius:6px;border:1px solid #888;background:#2a2645;color:#eee;font:inherit';
        for (const mode of MODES) {
          const opt = document.createElement('option'); opt.value = mode; opt.textContent = mode; sel.append(opt);
        }
        sel.value = overrideMode();
        sel.onchange = () => { saved.overrideMode = sel.value; savePrefs(); apply(); };
        modeRow.append(sel); panel.append(modeRow);
      }
    }
    const exports = document.createElement('div'); exports.style.marginTop = '6px';
    exports.append(
      act('Debug export', 'Every turn\'s debug data for the open game (TXT and JSON). Not while a turn is generating.', () => { panel.style.display = 'none'; IW_EXPORTERS.debug(); }),
      act('Cost export', 'Your credit history with each turn\'s cost breakdown (CSV and JSON). Open Credit activity first.', () => { panel.style.display = 'none'; IW_EXPORTERS.cost(); }),
    );
    const log = document.createElement('div');
    log.append(
      act('Options (' + count + ')', 'Download the recorded offered options (JSON)', downloadOptions),
      act('Clear', 'Empty the recorded offered options', () => { if (confirm('Delete the ' + count + ' recorded turns of offered options?')) options.clear(); }),
    );
    panel.append(exports, log);
  }

  // ---------- Start ---------- [shared: runs every feature]
  // apply() runs after any switch or size change. applyStyles() also runs once right away (it adds nothing yet if
  // <head> does not exist) and again once the page has loaded, with the panel. After that, features run from three
  // places: the MutationObserver on any page change, at most once per animation frame (queued) (secrets, discord,
  // editor, reorder); a 200 ms timer (follow, picture handle and height); a 1.5 s timer (options).
  function apply() {
    applyStyles(); refreshPanel();
    if (!on('reorder')) { // take the grips out again
      $$('.iwtk-grip').forEach(g => g.remove());
      $$('.iwtk-dragitem').forEach(x => x.classList.remove('iwtk-dragitem'));
      $$('.iwtk-arrow-seen').forEach(b => b.classList.remove('iwtk-arrow-seen'));
    } else if (document.body) markDrag();
    if (inverted() && document.body) markEmoji(document.body);
  }
  applyStyles();
  ready(() => {
    watchSocket(); applyStyles(); buildPanel(); refreshPanel(); if (inverted()) markEmoji(document.body);
    let queued = false;
    // changed: nodes added, or text nodes whose text changed, since the last frame, for markEmoji (Inverted mode only).
    let changed = new Set();
    new MutationObserver(records => {
      if (inverted()) for (const r of records) {
        if (r.type === 'characterData') changed.add(r.target);
        else for (const n of r.addedNodes) changed.add(n);
      }
      if (queued) return; queued = true;
      requestAnimationFrame(() => {
        queued = false;
        if (inverted()) { const nodes = changed; changed = new Set(); for (const n of nodes) if (n.isConnected) markEmoji(n); }
        if (on('secrets')) revealSecrets(); if (on('discord')) closeDiscord(); if (on('editor')) markEditor(); if (on('reorder')) markDrag();
      });
    }).observe(document.body, {childList: true, subtree: true, characterData: true});
    setInterval(() => {
      if (on('follow')) try { follow(); } catch { /* the page is between views */ }
      try { sizeVars(); placeHandle(); } catch { /* the page is between views */ }
    }, 200);
    setInterval(() => { if (on('options')) recordOptions(); }, 1500);
  });

  // The console interface (see README). IW_TOOLKIT_VERSION exists only in the built script; run from source it says 'source'.
  window.IWToolkit = {version: typeof IW_TOOLKIT_VERSION === 'string' ? IW_TOOLKIT_VERSION : 'source', features: Object.keys(FEATURES), on, set,
    debugExport: () => IW_EXPORTERS.debug(), costExport: () => IW_EXPORTERS.cost(), options};
})();
