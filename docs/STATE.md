# State

Development notes for whoever works on this next. Last updated: 2026-12-09

## Where we left off

- 2026-12-09: version 0.3.0, the first public version: any localhost app, any project, React, Vue and Svelte, exact file and line where the framework records it. A Chrome extension plus a Claude Code plugin (helper and `snips` skill). Tested with `node --test` and a full browser run in Chromium on sample React and Vue pages.
- Next: the bigger version. Write a spec first, then build the two-way loop: the agent fixes a snip and the result shows on the page, with a thread per pin.

## Decisions

- 2026-12-09: open source under MIT, installed from this repo (extension loaded unpacked, plugin from the repo's marketplace). Chrome Web Store later, once it has had real use.
- 2026-12-09: the helper binds 127.0.0.1 and only answers the extension's origin; snips live in `<project>/.whippa-snippa/`, which ignores itself in git.
- 2026-12-09: the bar for the next version is clearly better than stagewise and react-grab: no proxy or app code change, works with any MCP agent, exact source locations, two-way threads on the page, a variants mode.

## Open items

- Chrome Web Store listing (privacy page, screenshots, review).

## Gotchas

- Browser test: the extension needs full Chromium (not a headless shell). Run it headed under `xvfb-run` in a container with the helper, a sample app and Chromium all inside, so it never clashes with a helper already on port 4949.
- The helper listens on 127.0.0.1 only. Chrome on Windows still reaches it in WSL (checked 2026-12-09).
- Plugin files: run `claude plugin validate ./plugin` and `claude plugin validate .` before pushing; bump `version` in `plugin/.claude-plugin/plugin.json` on every release or users stay on their cached copy.
