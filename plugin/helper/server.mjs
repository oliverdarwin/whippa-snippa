// whippa snippa helper: saves snips from the Chrome extension and finds the code behind them.
// Run it from your project's folder:  node /path/to/whippa-snippa/plugin/helper/server.mjs
// No dependencies. Snips are saved in <project>/.whippa-snippa/batches/.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const PORT = 4949;

// ---- the project ------------------------------------------------------------------------------

function git(root, args) {
  try {
    return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

// The project root: the git top level of the folder the helper was started in, else that folder.
export function projectRoot(start = process.cwd()) {
  const top = git(start, ['rev-parse', '--show-toplevel']);
  return top ? top.trim() : path.resolve(start);
}

const SOURCE = /\.(tsx|jsx|ts|js|mjs|cjs|vue|svelte|astro|html|json)$/;
const SKIP_DIR = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', '.output', '.turbo', '.cache', 'coverage', '.whippa-snippa', 'vendor', '.venv']);
const SKIP_FILE = /\.(test|spec|stories)\.\w+$|(^|\/)(e2e|__tests__|__mocks__)\/|\.min\.js$|(^|\/)package(-lock)?\.json$|\.d\.ts$/;

// Source files, relative to root. Uses git when it can (respects .gitignore), else walks the folder.
const fileCache = new Map();
export function sourceFiles(root) {
  const hit = fileCache.get(root);
  if (hit && Date.now() - hit.at < 10_000) return hit.files;
  let files;
  const listed = git(root, ['ls-files', '--cached', '--others', '--exclude-standard']);
  if (listed !== null) {
    files = listed.split('\n').filter((f) => f && !f.split('/').some((s) => SKIP_DIR.has(s)));
  } else {
    files = [];
    const walk = (dir, rel) => {
      let entries = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        if (files.length > 50_000) return;
        if (e.isDirectory()) {
          if (!SKIP_DIR.has(e.name) && !e.name.startsWith('.')) walk(path.join(dir, e.name), rel ? `${rel}/${e.name}` : e.name);
        } else if (e.isFile()) files.push(rel ? `${rel}/${e.name}` : e.name);
      }
    };
    walk(root, '');
  }
  files = files.filter((f) => SOURCE.test(f) && !SKIP_FILE.test(f));
  fileCache.set(root, { at: Date.now(), files });
  return files;
}

function readLines(root, file) {
  try {
    const full = path.join(root, file);
    if (fs.statSync(full).size > 1_000_000) return [];
    return fs.readFileSync(full, 'utf8').split('\n');
  } catch {
    return [];
  }
}

// ---- finding the code -------------------------------------------------------------------------

// A path the framework recorded (absolute, webpack://, /@fs/, file://) made relative to root,
// if that file is really there.
export function relativeSource(root, file) {
  if (!file) return null;
  let f = String(file).replace(/^webpack:\/\/[^/]*\//, '').replace(/^file:\/\//, '').replace(/^\/@fs/, '').replace(/[?#].*$/, '');
  f = f.replace(/\\/g, '/');
  const r = root.replace(/\\/g, '/');
  if (f.startsWith(r + '/')) f = f.slice(r.length + 1);
  f = f.replace(/^\.\//, '');
  if (fs.existsSync(path.join(root, f))) return f;
  // A path relative to some sub-package: find the tracked file it ends with.
  const tail = f.split('/').slice(-3).join('/');
  const match = sourceFiles(root).find((s) => s === f || s.endsWith('/' + tail));
  return match || null;
}

const clean = (c) => (typeof c === 'string' ? { name: c } : c || {});

export function findComponents(root, names) {
  const want = [...new Set(names)].filter((n) => /^[A-Z][A-Za-z0-9]*$/.test(n));
  if (!want.length) return {};
  const decl = new RegExp(`^\\s*(export\\s+)?(default\\s+)?(async\\s+)?(function|const|let|class)\\s+(${want.join('|')})\\b`);
  const hits = {};
  for (const file of sourceFiles(root)) {
    // A single-file component: Name.vue, Name.svelte, Name.astro.
    const m = file.match(/([A-Za-z0-9]+)\.(vue|svelte|astro)$/);
    if (m && want.includes(m[1]) && !hits[m[1]]) hits[m[1]] = { file, line: 1 };
    if (!/\.(tsx|jsx|ts|js|mjs)$/.test(file)) continue;
    const lines = readLines(root, file);
    for (let i = 0; i < lines.length; i++) {
      const d = lines[i].match(decl);
      if (d && !hits[d[5]]) hits[d[5]] = { file, line: i + 1 };
    }
    if (Object.keys(hits).length === want.length) break;
  }
  return hits;
}

// The file that draws the page at this URL, for the common file-based routers:
// Next (app/ and pages/), SvelteKit (routes/+page.svelte), Nuxt, Remix and Astro (pages/, routes/).
export function routeFile(root, url) {
  let want;
  try {
    want = new URL(url).pathname.replace(/\/$/, '').split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  let best = null;
  for (const f of sourceFiles(root)) {
    let segs = null;
    let m;
    if ((m = f.match(/(?:^|\/)app\/(.*?)\/?page\.(tsx|jsx|ts|js|mdx)$/))) segs = m[1];
    else if ((m = f.match(/(?:^|\/)routes\/(.*?)\/?\+page\.svelte$/))) segs = m[1];
    else if ((m = f.match(/(?:^|\/)pages\/(.*)\.(tsx|jsx|ts|js|vue|astro)$/)) && !/(^|\/)(_app|_document|api\/)/.test(m[1])) segs = m[1].replace(/(^|\/)index$/, '');
    else if ((m = f.match(/(?:^|\/)app\/routes\/(.*)\.(tsx|jsx|ts|js)$/))) segs = m[1].replace(/(^|[./])_index$/, '').replace(/\./g, '/');
    if (segs === null) continue;
    const parts = segs.split('/').filter((s) => s && !/^\(.*\)$/.test(s) && !s.startsWith('@'));
    const catchAll = parts.length && /^\[\.\.\..*\]$|^\[\[\.\.\..*\]\]$|^\$$/.test(parts.at(-1));
    if (catchAll ? want.length < parts.length - 1 : parts.length !== want.length) continue;
    let score = 0;
    let ok = true;
    parts.forEach((s, i) => {
      if (catchAll && i === parts.length - 1) return;
      if (s === want[i]) score += 2;
      else if (/^\[.*\]$|^\$|^:/.test(s)) score += 1;
      else ok = false;
    });
    if (ok && (!best || score > best.score)) best = { file: f, score };
  }
  return best && best.file;
}

export function findText(root, text) {
  const wanted = (text || '')
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s.length >= 4 && s.length <= 60 && !/^[\d\s.,%$()\-+:/]+$/.test(s))
    .slice(0, 6);
  if (!wanted.length) return [];
  const hits = [];
  const seen = new Set();
  const perText = new Map(wanted.map((w) => [w, 0]));
  for (const file of sourceFiles(root)) {
    const lines = readLines(root, file);
    for (let i = 0; i < lines.length; i++) {
      for (const w of wanted) {
        if (perText.get(w) >= 2 || !lines[i].includes(w)) continue;
        const key = `${file}:${i + 1}`;
        if (seen.has(key)) continue;
        seen.add(key);
        perText.set(w, perText.get(w) + 1);
        hits.push({ text: w, file, line: i + 1 });
      }
    }
    if (hits.length >= 6) break;
  }
  return hits.slice(0, 6);
}

export function resolveCode(root, probe, url) {
  const around = (probe.around || []).map(clean);
  const inside = (probe.inside || []).map(clean);
  const all = [...inside, ...around];
  // Exact locations the framework recorded win; the rest are found by name.
  const exact = {};
  for (const c of all) {
    const f = c.name && !exact[c.name] && relativeSource(root, c.file);
    if (f) exact[c.name] = { file: f, line: c.line || 1, exact: true };
  }
  const byName = findComponents(root, all.map((c) => c.name).filter((n) => n && !exact[n]));
  const where = (n) => exact[n] || byName[n];
  const library = /(^|\/)(components\/ui|ui)\//;
  const plumbing = /(Provider|Boundary|Router|Shell|Layout|Providers|Root|App|Suspense|Fragment|Transition)$/;
  const seen = new Set();
  const components = [
    ...inside.map((c) => ({ ...c, role: 'inside' })),
    ...around.map((c) => ({ ...c, role: 'around' })),
  ]
    .filter((c) => c.name && where(c.name) && !seen.has(c.name) && seen.add(c.name))
    .map((c) => ({ name: c.name, role: c.role, ui: library.test(where(c.name).file), ...where(c.name) }));
  // The component that owns the snip: the first app component drawn in it or around it,
  // skipping the UI library and app-wide wrappers. None means the page file draws it.
  const owner = components.find((c) => !c.ui && !plumbing.test(c.name)) || null;
  return {
    root,
    route: routeFile(root, url),
    owner,
    components: components.filter((c) => !plumbing.test(c.name)).slice(0, 10),
    text: findText(root, probe.text),
  };
}

// ---- batches ------------------------------------------------------------------------------------

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const attrString = (o) =>
  Object.entries(o || {})
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join('');

export function createStore(root) {
  const home = path.join(root, '.whippa-snippa');
  const BATCHES = path.join(home, 'batches');
  fs.mkdirSync(BATCHES, { recursive: true });
  // Snips are screenshots of your app: keep them out of git without touching your .gitignore.
  const ignore = path.join(home, '.gitignore');
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, '*\n');

  const openBatch = () => {
    const dirs = fs.readdirSync(BATCHES).filter((d) => fs.statSync(path.join(BATCHES, d)).isDirectory()).sort();
    const last = dirs.at(-1);
    return last && !fs.existsSync(path.join(BATCHES, last, 'brief.md')) ? last : null;
  };
  const readBatch = (name) => {
    const f = path.join(BATCHES, name, 'batch.json');
    return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { name, snips: [] };
  };
  const writeBatch = (b) => fs.writeFileSync(path.join(BATCHES, b.name, 'batch.json'), JSON.stringify(b, null, 2));
  const saveDataUrl = (file, dataUrl) => fs.writeFileSync(file, Buffer.from(String(dataUrl).split(',')[1] || '', 'base64'));

  // page.css: the page's whole stylesheet as the browser had it (latest snip wins), with its
  // root-relative urls pointed at the dev server. NN-markup.html: the snipped part on its own.
  const writeMarkup = (dir, id, m, url) => {
    const origin = new URL(url).origin;
    fs.writeFileSync(path.join(dir, 'page.css'), String(m.css || '').replace(/url\((['"]?)\//g, `url($1${origin}/`));
    fs.writeFileSync(
      path.join(dir, `${id}-markup.html`),
      `<!doctype html>
<html${attrString(m.htmlAttrs)}>
<head>
<meta charset="utf-8">
<title>Snip ${id}</title>
<link rel="stylesheet" href="page.css">
</head>
<body${attrString(m.bodyAttrs)}>
<div style="width:${Number(m.width) || 800}px">
${m.html || ''}
</div>
</body>
</html>
`,
    );
  };

  const writeBrief = (b) => {
    const dir = path.join(BATCHES, b.name);
    const L = [
      `# Snips ${b.name}`,
      '',
      `${b.snips.length} snips from ${root}. Each has a comment saying what should change, a screenshot`,
      'of the part (`NN-snip.png`), the whole screen with that part outlined (`NN-context.png`), and the',
      "real HTML of the part (`NN-markup.html`, which opens with `page.css`, the page's stylesheet).",
      'The files and lines below are where the code most likely is: candidates to confirm, except',
      'those marked exact, which the framework itself recorded.',
      '',
    ];
    b.snips.forEach((s, i) => {
      L.push(`## ${i + 1}. ${s.comment || '(no comment)'}`, '');
      L.push(`- Page: ${s.url}`);
      if (s.code.route) L.push(`- Page file: ${s.code.route}`);
      if (s.code.owner) L.push(`- Owner component: ${s.code.owner.name} (${s.code.owner.file}:${s.code.owner.line})${s.code.owner.exact ? ' [exact]' : ''}`);
      for (const c of s.code.components) L.push(`- ${c.role}: ${c.name} (${c.file}:${c.line})${c.exact ? ' [exact]' : ''}${c.ui ? ' [ui library]' : ''}`);
      for (const t of s.code.text) L.push(`- text "${t.text}": ${t.file}:${t.line}`);
      L.push(`- Snip: ${s.crop}`, `- In context: ${s.full}`);
      const mk = path.join(dir, `${s.id}-markup.html`);
      if (fs.existsSync(mk)) L.push(`- Real markup: ${mk}`);
      L.push('');
    });
    fs.writeFileSync(path.join(dir, 'brief.md'), L.join('\n'));
  };

  return {
    BATCHES,
    openBatch,
    current: () => {
      const name = openBatch();
      return name ? readBatch(name) : { name: null, snips: [] };
    },
    addSnip: (b) => {
      let name = openBatch();
      if (!name) {
        name = stamp();
        fs.mkdirSync(path.join(BATCHES, name), { recursive: true });
      }
      const batch = readBatch(name);
      const n = batch.snips.reduce((m, s) => Math.max(m, s.n), 0) + 1;
      const id = String(n).padStart(2, '0');
      const dir = path.join(BATCHES, name);
      saveDataUrl(path.join(dir, `${id}-snip.png`), b.crop);
      saveDataUrl(path.join(dir, `${id}-context.png`), b.full);
      const probe = b.probe || {};
      if (probe.markup) {
        writeMarkup(dir, id, probe.markup, b.url);
        delete probe.markup;
      }
      const snip = {
        n,
        id,
        at: new Date().toISOString(),
        comment: String(b.comment || '').trim(),
        url: b.url,
        title: b.title,
        rect: b.rect,
        viewport: b.viewport,
        crop: path.join(dir, `${id}-snip.png`),
        full: path.join(dir, `${id}-context.png`),
        probe,
        code: resolveCode(root, probe, b.url),
      };
      batch.snips.push(snip);
      writeBatch(batch);
      return snip;
    },
    deleteSnip: (id) => {
      const name = openBatch();
      if (!name) return null;
      const batch = readBatch(name);
      batch.snips = batch.snips.filter((s) => s.id !== id);
      for (const f of [`${id}-snip.png`, `${id}-context.png`, `${id}-markup.html`]) {
        const p = path.join(BATCHES, name, f);
        if (fs.existsSync(p)) fs.renameSync(p, path.join(BATCHES, name, `deleted-${f}`));
      }
      writeBatch(batch);
      return batch;
    },
    done: () => {
      const name = openBatch();
      if (!name) return null;
      const batch = readBatch(name);
      writeBrief(batch);
      return { name, count: batch.snips.length, brief: path.join(BATCHES, name, 'brief.md') };
    },
    image: (batch, file) => {
      const p = path.join(BATCHES, batch, file);
      return fs.existsSync(p) ? fs.readFileSync(p) : null;
    },
  };
}

// ---- http ---------------------------------------------------------------------------------------

// Only the extension may call the helper from a browser: a web page you visit cannot read your snips.
function send(res, code, body, type = 'application/json') {
  const origin = res.req.headers.origin || '';
  res.writeHead(code, {
    'Content-Type': type,
    ...(origin.startsWith('chrome-extension://') ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {});
      } catch (e) {
        reject(e);
      }
    });
  });
}

export function createServer(root) {
  const store = createStore(root);
  return http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, `http://localhost:${PORT}`);
      if (req.method === 'OPTIONS') return send(res, 204, '', 'text/plain');
      if (req.method === 'GET' && u.pathname === '/status') return send(res, 200, { ok: true, root, batch: store.openBatch(), batches: store.BATCHES });
      if (req.method === 'GET' && u.pathname === '/batch') return send(res, 200, store.current());
      if (req.method === 'POST' && u.pathname === '/resolve') {
        const b = await readBody(req);
        return send(res, 200, resolveCode(root, b.probe || {}, b.url));
      }
      if (req.method === 'POST' && u.pathname === '/snip') return send(res, 200, store.addSnip(await readBody(req)));
      if (req.method === 'DELETE' && u.pathname.startsWith('/snip/')) {
        const b = store.deleteSnip(u.pathname.split('/').pop());
        return b ? send(res, 200, b) : send(res, 404, { error: 'no open batch' });
      }
      if (req.method === 'POST' && u.pathname === '/done') {
        const d = store.done();
        return d ? send(res, 200, d) : send(res, 404, { error: 'no open batch' });
      }
      const img = u.pathname.match(/^\/img\/([\w-]+)\/([\w-]+\.png)$/);
      if (req.method === 'GET' && img) {
        const data = store.image(img[1], img[2]);
        if (data) return send(res, 200, data, 'image/png');
      }
      send(res, 404, { error: 'not found' });
    } catch (e) {
      send(res, 500, { error: String(e && e.message) });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const root = projectRoot(process.env.WHIPPA_ROOT || process.cwd());
  const server = createServer(root);
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is taken: a helper is probably already running (check http://localhost:${PORT}/status). Stop it first to serve a different project.`);
      process.exit(1);
    }
    throw e;
  });
  server.listen(PORT, '127.0.0.1', () => console.log(`whippa snippa helper on http://localhost:${PORT}\nProject: ${root}\nSnips go to: ${path.join(root, '.whippa-snippa', 'batches')}`));
}
