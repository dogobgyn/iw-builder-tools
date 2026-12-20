# IW Run Tools

Open [the tool index](index.html) locally or through GitHub Pages. The two new installers are standalone HTML files. For a local copy download the repository and extract it first. No Chrome debugging permission or Node installation is needed for bookmarklets.

## Collect a complete run

1. Install [Run Archive](Run-Archive.html) by dragging its link to the bookmarks bar. Replace old bookmarks after an update.
2. Open the latest turn in the English IW interface. Enable Storyteller mode for hidden data if available. Close dialogs, open the bookmark and select Collect. Leave the tab active while it browses backwards. It attempts to return to the present.
3. Save JSON before closing. Check warnings. Only the selected illustration and displayed options are available. Historical unchosen options are generally unavailable. Credit activity is matched by world title and turn sequence. Check dates for duplicate runs or rerolls.
4. Keep the JSON outside this checkout. With Python 3.10 or newer, drop it onto Make-Offline.cmd on Windows or run the following from this directory.

    python archive.py "/path/to/IW-run-123.json" --offline

This writes an HTML reader, CSV and an offline JSON beside the input. Use a fresh filename to avoid overwriting previous outputs. The offline option downloads linked images from supported IW storage hosts. Check image counts for missing or expired links. Without the flag the reader can retain remote links. Only open trusted archives. Treat private story, character, hidden tracker, evaluation and credit data as sensitive.

## Smaller exports

Use [Illustration prompts](Install.html) for just the wrench fields. Batch mode expects numbered subjects and leaves you at the oldest visited turn. The upstream [cost exporter](../cost/) and [playthrough viewer](../playthrough/) are separate. Use the cost exporter's CSV for the upstream viewer.

## Optional Chrome collector

For local automation only. Install Node 22.12+ and run these commands here with a single active IW game tab on the latest turn. Enable remote debugging in Chrome for the session only. The debugging permission grants broad access to the browser. Use a dedicated profile. One MCP process handles collection and saving. Approval can recur on reconnect.

    npm install
    node collect.cjs "Exact world title"

An optional second argument sets the destination folder. The default is IW-runs in your home directory. Allow up to one hour. If collection stops, check the archive panel for partial data. The helper leaves the panel available for inspection. The ordinary bookmarklet is the primary supported route.

## Development

Run from this directory. Edit exporter.js for the shared prompt reader, capture.js for per-turn DOM and debug data, costs.js for credit history and story.js for orchestration. Commit generated installers alongside source.

    python build.py
    python build_archive.py
    node test.cjs
    node --check run-exporter.js
    node --check collect.cjs

The prompt fixture and syntax checks do not run a live game. Smoke-test tracker sections, turn numbers, image URLs, return to present and credit pagination in IW after UI changes.
