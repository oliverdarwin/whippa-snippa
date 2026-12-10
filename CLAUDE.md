# whippa-snippa

Point at anything in your running web app, say what is wrong, and your coding agent fixes it while you watch: an open-source Chrome extension and Claude Code plugin any developer can set up from the repo.

## Run

- Install: nothing to install (Node 18 or later); load `extension/` unpacked in Chrome
- Run: `node plugin/helper/server.mjs`, from the folder of the app being snipped
- Test: `node --test` (helper), plus the browser run described in `docs/STATE.md`

## Conventions

- Read `docs/STATE.md` at session start and update it at the end of any session that changed something.
- Follow the patterns already in this codebase over personal preference.
- Design direction: to be set before the first UI work

## Never

- Commit to `main`. Branch from `origin/main`.
- Write a secret into any file. Use environment variables.
