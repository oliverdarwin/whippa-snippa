---
name: snips
description: Works through a batch of snips taken with the whippa snippa Chrome extension (screenshots of parts of the user's running web app, each with a comment saying what should change and the likely source files) and makes those changes in the code. Use when the user says "fix my snips", "fix my snips: <batch>", pastes a line like that, or asks to look at their snips. Also starts the snip helper when they say "start the snip helper" or the extension says the helper is off.
---

# whippa snippa: snips to code changes

The extension saves snips through a small local helper (`${CLAUDE_PLUGIN_ROOT}/helper/server.mjs`,
port 4949) into the project, in `.whippa-snippa/batches/<batch>/`. Each batch holds `brief.md`
(written when the user clicks Done), `batch.json`, `page.css` (the page's stylesheet as the browser
had it) and, per snip, `NN-snip.png` (the part snipped), `NN-context.png` (the whole screen with
the part outlined) and `NN-markup.html` (the real HTML of that part).

## Start the snip helper

1. Check whether one is already running: `curl -s http://localhost:4949/status`.
   - It answers and its `root` is this project: nothing to do.
   - It answers with another project's `root`: say so, and ask before stopping it.
2. Otherwise start it from the project's root folder, in the background, and leave it running:
   `node "${CLAUDE_PLUGIN_ROOT}/helper/server.mjs"`
   It needs Node 18 or later and nothing else. Check `/status` again.
3. Tell the user to reload the app's tab, then press Alt+S (or click the extension's button) to snip.

## Fix my snips

1. **Find the batch.** The one the user named (the pasted line also carries the path to its
   `brief.md`), else the newest folder in `.whippa-snippa/batches/` that has a `brief.md`. If the
   newest has no `brief.md`, they have not clicked Done yet: ask whether to use it as it is.
2. **Read the brief, then look at every `NN-snip.png` and `NN-context.png`** with the Read tool.
   The comment is the request; the screenshot is what they were looking at when they wrote it.
3. **Confirm where each one lives.** Locations marked `[exact]` were recorded by the framework
   and can be trusted. The others are candidates found by component name and visible text: open
   the files and find the lines that actually draw what is in the screenshot. No owner component
   usually means the page file draws it. `NN-markup.html` shows the real class names to search for.
4. **Make the changes**, one snip at a time, following the project's own conventions, components
   and styling approach rather than inventing new ones. When a comment is ambiguous, or asks for
   options ("try something quieter"), describe two or three directions in a sentence each and ask
   which to build before editing. Do not commit unless the user asks.
5. **Check the result** if you can see the app (a browser tool, or a screenshot the user sends);
   otherwise ask the user to look, since the dev server usually reloads on its own.
6. **Reply** with one line per snip: their comment, what you changed, and the file. Then list
   anything you skipped or were unsure about.
