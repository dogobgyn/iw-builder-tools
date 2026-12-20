# Extras

[iw-builder.github.io/extras/](https://iw-builder.github.io/extras/) is one page that links every standalone page, bookmarklet and script on this site. None of them are part of the authoring kit. Each tool keeps its own folder and public address; this folder holds only the list.

| Tool | Folder | What it is |
| --- | --- | --- |
| World stats | [stats/](../stats/) | Charts from a world's World Stats CSV |
| Playthrough stats | [playthrough/](../playthrough/) | One playthrough's cost and pace from the credit activity export |
| World checker | [checker/](../checker/) | Browser validator, built by `tools/build_distribution.py` |
| IW-Builder Toolkit | [script/](../script/) | Userscript; built by the Build userscript workflow |
| Cost Exporter | [cost/](../cost/) | Bookmarklet |
| Debug Exporter | [debug/](../debug/) | Bookmarklet; built by the Build debug exporter workflow |
| IW Harness | [harness/](../harness/) | Page helper for testing agents |

When a tool is added, moved or renamed, update `index.html` here by hand. The kit builder doesn't touch this folder.

[Back to the main guide](https://iw-builder.github.io/guide/)
