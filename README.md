---
title: "Infinite Worlds Authoring Kit"
permalink: /guide/
---
# Infinite Worlds Authoring Kit

**Fork additions** ? [Run tools and installation](run-tools/README.md) ? [Publishing this fork](PUBLISH.md)

The original authoring kit and its packaged ZIP remain upstream resources.

Send AI a link and your idea, get a completely built IW world back! It selects suitable features, no need to understand IW mechanics. Experienced authors can edit, review, debug or discuss worlds. An independent, user developed, unaffiliated resource. [Browse all files](https://github.com/IW-Builder/IW-Builder.github.io).

## Start here

**Web-capable model:** send the URL together with what you want, for example:

> Use https://IW-Builder.github.io/ to build: [your idea]

A bare link may just get a summary of the page. More starter requests are below, or just chat. If it doesn't have Python, a [client side validator](https://IW-Builder.github.io/checker/) is available; validation is not required, it's just for troubleshooting.

**[Full-kit workflow](full-package.zip):** upload this ZIP to an AI that can extract files. Ask it to read `Authoring-Prompt.md` and select the references it needs. The AI can tell you whether it can open the ZIP and run the included checks.

**Two-step workflow:** unzip the archive and attach `Authoring-Prompt.md` and `World-Template.json` (or your world) and describe the task. The AI outlines the features and names additional files it needs. Attach those files, then it builds. You do not have to decide which technical references apply.

**[Text-only workflow](https://github.com/IW-Builder/IW-Builder.github.io/tree/main/chat):** attach [IW-Complete-Reference.txt](chat/IW-Complete-Reference.txt), the whole reference in one file (about 80k tokens), and describe the task. If your AI caps attachment size, attach the numbered reference parts instead, starting with [IW-Reference-1.txt](chat/IW-Reference-1.txt) (the prompt, template and core guides); the [chat folder](chat/README.md) lists them all, each under 90 KB. Add [IW-Mechanics-Examples.txt](chat/IW-Mechanics-Examples.txt) and [IW-Narrative-Examples.txt](chat/IW-Narrative-Examples.txt) for complete example worlds, and [IW-Sample-Blocks.txt](chat/IW-Sample-Blocks.txt) or [IW-Storymaster.txt](chat/IW-Storymaster.txt) for library modules (the integration guide is already in the reference). Only provide them if the model asks. [IW-Tools.txt](chat/IW-Tools.txt) supplies the tool sources for an AI that can reconstruct files and run Python.

## Ready-to-use requests

**Build**

> BUILD complete world. Premise: [idea]. Player role: [role]. Tone and content boundaries: [preferences]. Important activities/features: [features]. Ending or ongoing: [choice]. Read the core prompt, outline the features, and name any missing reference files you need before generating unfamiliar mechanics.

**Edit**

> EDIT attached world. Change [specific behavior]. Preserve everything else, including existing IDs. If you can execute code, apply changes programmatically and compare the exports. Return the full JSON, relevant changed Names and fields (IDs only if requested) and a short verification plan.

**Review**

> REVIEW attached world. Prioritize import problems, broken references, timing/state errors, unused or conflicting instructions and unnecessary complexity. Give findings with Names, relevant fields, impact and suggested fixes; IDs only if requested. Do not modify it yet.

**Debug**

> DEBUG attached world. Expected: [behavior]. Actual: [behavior and turn]. Attached: [tracker values / Evaluation / active blocks / script logs]. Trace the likely cause, distinguish evidence from inference, and ask only for missing data that would distinguish the causes. Propose the smallest appropriate fix.

**Consult**

> CONSULT attached world. Explain how to implement [feature] and compare suitable approaches. I am comfortable with [plain-language design / IW mechanics / PawScript]. Do not generate a full world unless needed. Identify any uncertain platform behavior the design would rely on.

**Data / personal bank**

> EXTRACT [characters or mechanics] from this world into my character/data bank. Preserve existing entries and all original fields. Suggest useful bundles and identify external dependencies. Tags: [none / my specified tags / suggest tags following my existing vocabulary].

> APPLY [entries or bundle] from this bank to my world, adapting [requested details]. Convert characters to PC or NPC form where requested; preserve the bank source and report integration changes.

## Personal libraries and build reports

Ask for Data mode to maintain reusable characters, trackers, triggers, scripts, instruction blocks or complete bundles. Tags such as [fantasy] or [shop] are optional; use your own or request suggestions. The AI can also offer extraction during other tasks and a complete portable build report when delivering a world. See [reference/Portable-Banks.md](reference/Portable-Banks.md).

You can add to or edit your personal sample library, or request removal of entries you will not use. Omitting a module from one world does not remove it from the library. Keep the latest returned file: an uploaded attachment is not necessarily writable or remembered in another session. Changes to your personal copy do not update the public repository.

## Suggested reference bundles

These are reading selections, not mandatory extra downloads. The AI can request individual files instead.

| Bundle | Files |
| --- | --- |
| Narrative | Prompt + template/current world; Craft, Characters, Trackers; narrative example as needed |
| Mechanics | Narrative selection plus Schema, Triggers, PawScript, Recipes, Payloads and relevant full examples; tools when execution is available |
| Library | Relevant selection plus library/Integration.md and chosen Sample-Blocks modules |

## Package map

| Location | Purpose |
| --- | --- |
| Authoring-Prompt.md | The instructions you give your AI |
| [llms.txt](https://iw-builder.github.io/llms.txt) | File index for AI: every published file with its URL, size and purpose |
| World-Template.json | A starting world file |
| [reference/](https://github.com/IW-Builder/IW-Builder.github.io/tree/main/reference) | Guides to features, storytelling and troubleshooting |
| [examples/](https://github.com/IW-Builder/IW-Builder.github.io/tree/main/examples) | Small worlds and worked examples to explore |
| [library/](https://github.com/IW-Builder/IW-Builder.github.io/tree/main/library) | Optional additions for storytelling and continuity |
| [tools/](https://github.com/IW-Builder/IW-Builder.github.io/tree/main/tools) | World checks, reusable-content tools and kit-building scripts |
| [chat/](https://github.com/IW-Builder/IW-Builder.github.io/tree/main/chat) | Combined text files to attach to your chat |
| [extras/](https://iw-builder.github.io/extras/) | One page listing every standalone page, bookmarklet and script below |
| [checker/](https://iw-builder.github.io/checker/) | Browser validator, no Python needed |
| [cost/](https://iw-builder.github.io/cost/) | Bookmarklet that downloads your IW credit history with every turn's cost breakdown (IW's own download has totals only) |
| [script/](https://iw-builder.github.io/script/) | Userscript (Tampermonkey, Violentmonkey) with reading tweaks, an offered-options recorder and the debug and cost exporters on one panel |
| [debug/](https://iw-builder.github.io/debug/) | Bookmarklet that exports every turn's debug data (evaluation, thinking, triggers fired, active blocks, PawScript results) for the open game |
| [stats/](https://iw-builder.github.io/stats/) | Infographic page for the CSVs from a world's World Stats page: load one or more and compare worlds, with charts for IW-Builder `Stats:` markers. Read in your browser, never uploaded. [stats-starter.json](stats/stats-starter.json) is a sample world with the base markers to copy into yours |
| [playthrough/](https://iw-builder.github.io/playthrough/) | Stats for one playthrough of one world from your credit activity export: cost per turn (also in 10% blocks), models used, dates, turns per day and turns without an image you made. Read in your browser, never uploaded |
| [harness/](https://iw-builder.github.io/harness/) | The IW Harness page helper for browser agents testing a game: one pasted line fetches a published build, checks its hash and loads it. Reads the open game's own data, sends nothing |
| [review-circle-6/](https://iw-builder.github.io/review-circle-6/) | The worlds submitted to the Review Circle, with tags, descriptions and what each author wants reviewed; filter by tag or search. Not part of the kit |
| [stories/](https://iw-builder.github.io/stories/) | Released games, unrelated to the builder prompt; not part of the kit, and AI builders should not read it |

Use [examples/README.md](examples/README.md) to find a feature. See [reference/Editor-UI.md](reference/Editor-UI.md) for import checks and live-world limitations.

## Contact

Questions, corrections and test results: @OnlyMurdersSometimes on Discord or iwbuilderapp@gmail.com.

## Sample-module source

The unaffiliated [Script Library world](https://infiniteworlds.app/shared/Dxb2ko), code Dxb2ko, contains additional image-style, content and character blocks and is frequently updated; check whether desired blocks are current. The snapshot version is recorded in the compatibility note. The packaged collection is a menu of adaptable modules, not a complete configuration to enable wholesale. Read [library/Integration.md](library/Integration.md) before using Storymaster and its dependencies.

## Import and export

Create or open a world in the IW editor. Enable Show optional feature, expand Misc advanced features (optional), and enable Show raw JSON. After finishing editor changes, click Refresh raw JSON and copy the full box to export. Importing replaces the whole world definition: keep an export of content you want to retain, replace the entire box, remove any blank line after the final closing brace, click Import JSON to world, acknowledge the success dialog, and wait for the editor to rebuild. Import can persist before a separate Save action. Reopen the raw panel and refresh only after rebuilding if you need to re-export. Do not paste Markdown fences.

Starting play creates a separate live copy. Editing the base does not update existing playthroughs. Save as new world preserves live-world edits for future games. Player/Other Character edits do not affect an existing playthrough, and fired effects are not rewritten retroactively. Image changes can need save/reload before export reflects them.

## Validate your world

No Python needed: use the [local checker](https://iw-builder.github.io/checker/), including its numbered-chunk assembler. Copy its report back to your AI for corrections. A model may use the site directly if it has suitable interaction tools; simply reading the site does not run a check.

From the package root:

```sh
python tools/validate_iw_export.py WORLD.json --json
```

Install jsonschema for full schema checks (`python -m pip install jsonschema`). Without it, the validator reports reduced coverage and still performs guarded reference/static checks. To review an edit, add `--diff ORIGINAL.json`. The tool never executes IW or PawScript; consult [the tool usage guide](tools/Usage.md) for diagnostics and limitations. Maintainer package checks are separate from the normal user workflow.

## Current behavior and editor help

Start with [notable findings](reference/Notable-Findings.md) for the behavior most likely to surprise you or break a world. Use the [editor/UI reference](reference/Editor-UI.md) for workflows and terminology, the [trigger capability catalog](reference/Trigger-Catalog.md) to discover operations, and [consolidated behavior](reference/Verified-Behavior.md) for detailed results; the notable findings page ends with what remains unresolved. To see what a world will cost to play on each model, read [estimating cost](reference/Cost.md).

The local plot compiler in [tools/Usage.md](tools/Usage.md) builds literal-Scenario prerequisite plots.
