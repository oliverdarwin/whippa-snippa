# whippa snippa

Snip any part of the web app you are building, say what should change, and hand the whole batch
to Claude Code. For every snip it gets a screenshot, your comment, the real HTML and styles, and
the source file and line that most likely draws it. Then it makes the changes.

![Snipping a card and saying what should change](docs/images/comment.png)

![A batch of snips, ready to hand over](docs/images/batch.png)

It comes in two parts, both in this repo:

- **A Chrome extension** that does the snipping, on any app running on your own computer.
- **A Claude Code plugin** with two parts. A small local helper saves snips into your project and
  finds the code behind each one. A skill then works through the snips.

## Contents

- [Requirements](#requirements)
- [Set up](#set-up) (about two minutes)
- [Set it up with your coding agent](#set-it-up-with-your-coding-agent)
- [Use it](#use-it)
- [What your agent receives](#what-your-agent-receives)
- [How it finds the code](#how-it-finds-the-code)
- [Without Claude Code](#without-claude-code)
- [Troubleshooting](#troubleshooting)
- [Privacy](#privacy)
- [Limits](#limits)
- [Update and uninstall](#update-and-uninstall)
- [Contributing](#contributing)

## Requirements

- **Chrome**, or another Chromium browser that can load unpacked extensions (Edge, Brave, Arc).
- **Node.js 18 or later**: run `node --version` to check. The helper has no other dependencies.
- **Git**, to clone this repo.
- **[Claude Code](https://claude.com/claude-code)** to use the plugin. Other agents can use the
  output too: see [Without Claude Code](#without-claude-code).
- Your app served on `localhost`, `127.0.0.1`, `*.localhost` or `0.0.0.0` (any port).

## Set up

### 1. Clone this repo

Clone it somewhere permanent, because Chrome loads the extension from this folder:

```bash
git clone https://github.com/oliverdarwin/whippa-snippa.git ~/whippa-snippa
```

### 2. Load the extension into Chrome

1. Open `chrome://extensions` (in Edge: `edge://extensions`).
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension` folder inside the clone
   (for example `~/whippa-snippa/extension`).
4. Optional: pin **whippa snippa** from the puzzle-piece menu.

On Windows with WSL, run Chrome on Windows as normal and pick the folder through
`\\wsl$\<distro>\home\<you>\whippa-snippa\extension`.

### 3. Install the Claude Code plugin

In a Claude Code session:

```
/plugin marketplace add oliverdarwin/whippa-snippa
/plugin install whippa-snippa@whippa-snippa
```

Or from a terminal:

```bash
claude plugin marketplace add oliverdarwin/whippa-snippa
claude plugin install whippa-snippa@whippa-snippa
```

Restart Claude Code, or run `/reload-plugins`, so it picks up the skill.

### 4. Check it works

In Claude Code, opened in your app's project folder, say **"start the snip helper"**. Then check:

```bash
curl -s http://localhost:4949/status
```

It should print `{"ok":true,"root":"/path/to/your/project",...}`. Reload your app's tab: a small
dark bar appears bottom right, saying **whippa snippa Alt+S** and **0 snips**.

## Set it up with your coding agent

Paste this into Claude Code (or any agent with a terminal), opened in your app's project folder:

```text
Set up whippa snippa for this project by following the "For agents" steps in
https://github.com/oliverdarwin/whippa-snippa/blob/main/README.md. Tell me the one step I have to do
in Chrome myself, with the exact folder to pick.
```

### For agents

Do these in order and check each one before moving on. Only step 3 needs the person, because
Chrome does not let programs install extensions.

1. **Check the prerequisites:** `node --version` (18 or later) and `git --version`.
2. **Clone the repo** to a permanent place, unless it is already there:
   `git clone https://github.com/oliverdarwin/whippa-snippa.git ~/whippa-snippa`
   (if it exists, run `git -C ~/whippa-snippa pull` instead).
3. **Ask the person to load the extension:** `chrome://extensions`, turn on Developer mode, click
   Load unpacked, then pick the absolute path of `~/whippa-snippa/extension`. Print that path. On WSL,
   give the `\\wsl$\<distro>\...` form of the path. Wait until they confirm.
4. **Install the plugin** (Claude Code only):
   `claude plugin marketplace add oliverdarwin/whippa-snippa` then
   `claude plugin install whippa-snippa@whippa-snippa`. Check with `claude plugin list`.
   It takes effect after `/reload-plugins` or a restart. Until then, use step 5 directly.
5. **Start the helper** from the project's root folder, as a background process left running:
   `node ~/whippa-snippa/plugin/helper/server.mjs`
   If the plugin is installed, find it at `<plugin root>/helper/server.mjs` instead; both are the same file.
6. **Verify:** `curl -s http://localhost:4949/status` returns `"ok":true` with this project as `root`.
   If port 4949 is taken, another helper is running: check its `root`, and ask before stopping it.
7. **Tell the person** to reload the app's tab, press Alt+S, click or drag over a part of the page,
   write what should change, and click **Done, hand to Claude Code** when finished. The line it
   copies (`fix my snips: <batch>`) is your cue. If the plugin is not loaded yet, read
   `.whippa-snippa/batches/<batch>/brief.md` and work through it as the brief says.

## Use it

1. **Start the helper:** say "start the snip helper" to Claude Code in your project. It runs in the
   background for that project.
2. **Snip:** in your app, press **Alt+S** (Option+S on a Mac), or click the extension's toolbar button. Then **click** a
   part of the page to take that element, or **drag** a box around anything. **Esc** cancels.
3. **Comment:** say what should change ("more space between these", "make the total stand out",
   "this should be a dropdown"). The panel shows the component and file it found. **Ctrl+Enter**
   (Cmd+Enter on a Mac) saves.
4. Repeat across as many screens as you like. Click the **snip count** to review or delete snips.
5. **Hand off:** click **Done, hand to Claude Code**. A line like `fix my snips: 2026-12-09-143012` is
   copied to your clipboard. Paste it into Claude Code.

Claude Code looks at every screenshot, confirms where each part lives, makes the changes in your
project's own style, and replies with one line per snip. When a comment asks for options, it
proposes two or three directions before editing. It does not commit unless you ask.

## What your agent receives

Each batch is a folder in your project:

```
.whippa-snippa/batches/2026-12-09-143012/
  brief.md          the list of snips: comment, page, likely files and lines
  batch.json        the same, with everything the extension recorded
  page.css          the page's whole stylesheet as the browser had it
  01-snip.png       the part you snipped
  01-context.png    the whole screen, with that part outlined
  01-markup.html    the part's real HTML, which opens with page.css looking as it did
  02-...
```

## How it finds the code

- **Exact file and line**, when your framework records them in development: Vue 2 and 3 (via the
  Vue compiler's `__file`), Svelte (`__svelte_meta`), and React 17 and 18 dev builds (`_debugSource`).
  These are marked `[exact]` in the brief.
- **By name and text**, otherwise. Component names are read from the page (React and Vue dev builds
  keep them) and searched in your source, along with the visible text. The page file for the URL
  is found for Next.js (app and pages routers), SvelteKit, Nuxt, Remix and Astro.
- **Plain HTML sites** work too: the screenshot, HTML and stylesheet are always there.

Source is searched with git (respecting `.gitignore`) when the project is a git repo, otherwise by
walking the folder. `node_modules`, build output and test files are skipped.

## Without Claude Code

Run the helper yourself from your project's folder:

```bash
node ~/whippa-snippa/plugin/helper/server.mjs
```

Snip as usual. When you click Done, point any coding agent (Cursor, Codex, Copilot, Aider) at the
batch: "Read `.whippa-snippa/batches/<batch>/brief.md`, look at each screenshot, and make the
changes the comments ask for."

## Troubleshooting

| What you see | What to do |
| --- | --- |
| No bar on the page | Check the URL is `localhost`, `127.0.0.1`, `*.localhost` or `0.0.0.0`. Reload the tab after installing or reloading the extension. Check the extension is on in `chrome://extensions`. |
| The bar says **Helper is off** | Start the helper ("start the snip helper", or the `node` command above), then reload the tab. |
| `Port 4949 is taken` | A helper is already running, perhaps for another project. Check `curl -s http://localhost:4949/status`, and stop that one to switch projects. |
| **Code not found** in the panel | Normal for production builds, which strip component names; run your dev server. Claude Code still searches using the screenshot and HTML. |
| Alt+S does nothing | Another extension or your keyboard layout may use it. Click the toolbar button or **whippa snippa** on the bar instead. |
| "Could not take the screenshot" | Click the page once so the tab has focus, then try again. Chrome blocks extensions on its own pages such as `chrome://`. |
| Claude Code does not know "fix my snips" | Run `/reload-plugins` or restart Claude Code. Check with `claude plugin list`. |
| WSL: the extension cannot reach the helper | Run the helper inside WSL. Chrome on Windows reaches it at `localhost` automatically. If you changed WSL's networking mode, check `curl.exe http://localhost:4949/status` from Windows. |

## Privacy

Nothing leaves your computer:

- The helper listens on `127.0.0.1` only, and answers only the extension, so a website you visit
  cannot read your snips.
- Snips are saved inside your project in `.whippa-snippa/`. That folder ignores itself in git, so
  screenshots of your app are never committed.
- No analytics, no accounts, no network calls beyond your own machine.

## Limits

- Chromium browsers only, and only on local addresses (see Requirements).
- One helper serves one project at a time, on port 4949.
- A snip is what is on screen: scroll first if the part is below the fold.

## Update and uninstall

**Update:** run `git -C ~/whippa-snippa pull`, then click the reload arrow on whippa snippa in
`chrome://extensions`. In Claude Code, run `/plugin marketplace update whippa-snippa` and update the
plugin from the **Installed** tab in `/plugin`.

**Uninstall:** remove the extension in `chrome://extensions`, then run
`claude plugin uninstall whippa-snippa@whippa-snippa` and
`claude plugin marketplace remove whippa-snippa`. Delete the clone and any `.whippa-snippa/` folders
in your projects.

## Contributing

- `extension/`: the Chrome extension (Manifest V3, no build step).
- `plugin/helper/server.mjs`: the helper (Node, no dependencies).
- `plugin/skills/snips/SKILL.md`: what Claude Code does with a batch.

Run the tests with `node --test`, and `claude plugin validate .` before opening a pull request.
Bump `version` in `plugin/.claude-plugin/plugin.json` and `extension/manifest.json` together.

## Licence

MIT. See [LICENSE](LICENSE).
