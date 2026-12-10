// whippa snippa: the on-page part. Alt+S (or the toolbar button) starts a snip.
(() => {
  if (window.__whippaSnippa) return;
  window.__whippaSnippa = true;

  const api = (path, method = 'GET', body) =>
    new Promise((resolve) =>
      chrome.runtime.sendMessage({ type: 'api', path, method, body }, (r) => resolve(r || { error: 'helper-down' })),
    );
  const capture = () => new Promise((resolve) => chrome.runtime.sendMessage({ type: 'capture' }, resolve));
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  const host = document.createElement('div');
  host.id = 'whippa-snippa-host';
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
<style>
  /* The tool's own look, not the page's: dark chrome so it never reads as part of the app under it.
     Inter 400/500, 12/13/14 px, hierarchy by ink. Selection is ink only (dimmed page, white edge). */
  :host { all: initial;
    --chrome: #18181a; --chrome-2: #232326; --rule: #34343a; --ink: #f4f4f5; --ink-2: #b4b4bb; --ink-3: #8b8b93;
    --field: #0f0f10; --dim: rgba(0, 0, 0, .45); --dim-soft: rgba(0, 0, 0, .18); }
  * { box-sizing: border-box; font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
  .chrome { background: var(--chrome); color: var(--ink); border: 1px solid var(--rule); border-radius: 10px;
    box-shadow: 0 12px 40px rgba(0,0,0,.35); }
  button { font: 500 13px/1 Inter, system-ui, sans-serif; border-radius: 6px; padding: 8px 12px; cursor: pointer;
    border: 1px solid var(--rule); background: var(--chrome-2); color: var(--ink); }
  button:hover { border-color: var(--ink-3); }
  button.primary { background: var(--ink); color: var(--chrome); border-color: var(--ink); }
  button:disabled { opacity: .4; cursor: default; }
  button:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  .pill { position: fixed; right: 16px; bottom: 16px; display: flex; gap: 6px; pointer-events: auto; padding: 6px; }
  .pill button { padding: 7px 10px; font-size: 12px; }
  .pill .key { font-weight: 400; color: var(--ink-3); margin-left: 6px; }
  .layer { position: fixed; inset: 0; pointer-events: auto; cursor: crosshair; display: none; }
  .hint { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); font: 400 13px/1.4 Inter, system-ui, sans-serif;
    padding: 8px 12px; pointer-events: none; display: none; }
  .box { position: fixed; pointer-events: none; display: none; border-radius: 2px;
    outline: 2px solid #fff; box-shadow: 0 0 0 3px #000, 0 0 0 9999px var(--dim-soft); }
  .box.held { box-shadow: 0 0 0 3px #000, 0 0 0 9999px var(--dim); }
  .panel { position: fixed; width: 360px; padding: 14px; pointer-events: auto; display: none; }
  .panel h2 { font: 500 14px/1.3 Inter, system-ui, sans-serif; margin: 0 0 10px; color: var(--ink); }
  .panel textarea { width: 100%; min-height: 88px; resize: vertical; font: 400 14px/1.45 Inter, system-ui, sans-serif;
    color: var(--ink); background: var(--field); border: 1px solid var(--rule); border-radius: 6px; padding: 8px 10px; }
  .panel textarea::placeholder { color: var(--ink-3); }
  .panel textarea:focus { outline: none; border-color: var(--ink-2); }
  .code { font: 400 12px/1.5 Inter, system-ui, sans-serif; color: var(--ink-2); margin: 10px 0 12px; word-break: break-all; }
  .code b { font-weight: 500; color: var(--ink); }
  .row { display: flex; gap: 8px; justify-content: flex-end; align-items: center; }
  .row .grow { flex: 1; font-size: 12px; color: var(--ink-3); }
  .list { position: fixed; right: 16px; bottom: 64px; width: 400px; max-height: 70vh; overflow: auto; pointer-events: auto; display: none; }
  .list header { padding: 12px 14px; border-bottom: 1px solid var(--rule); font: 500 14px/1.3 Inter, system-ui, sans-serif; color: var(--ink); }
  .item { display: grid; grid-template-columns: 96px 1fr auto; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--rule); align-items: start; }
  .item img { width: 96px; height: 64px; object-fit: cover; object-position: top left; border: 1px solid var(--rule); border-radius: 4px; background: #fff; }
  .item .c { font: 400 13px/1.4 Inter, system-ui, sans-serif; color: var(--ink); }
  .item .f { font: 400 12px/1.4 Inter, system-ui, sans-serif; color: var(--ink-3); margin-top: 4px; word-break: break-all; }
  .item button { padding: 5px 8px; font-size: 12px; }
  .list footer { padding: 12px 14px; display: flex; gap: 8px; justify-content: flex-end; }
  .empty { padding: 14px; font: 400 13px/1.4 Inter, system-ui, sans-serif; color: var(--ink-2); }
  .toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); pointer-events: none;
    font: 400 13px/1.45 Inter, system-ui, sans-serif; padding: 10px 14px; display: none; max-width: 520px; text-align: center; }
</style>
<div class="layer"></div>
<div class="box"></div>
<div class="hint chrome">Click a part of the page, or drag a box around it. Esc cancels.</div>
<div class="pill chrome"><button class="snip">whippa snippa<span class="key">Alt+S</span></button><button class="count">0 snips</button></div>
<div class="panel chrome">
  <h2>What should change here?</h2>
  <textarea placeholder="e.g. too much padding, the total should stand out, make this a dropdown"></textarea>
  <div class="code">Finding the code...</div>
  <div class="row"><span class="grow">Ctrl+Enter saves</span><button class="cancel">Cancel</button><button class="primary save">Save snip</button></div>
</div>
<div class="list chrome"><header></header><div class="items"></div>
  <footer><button class="close">Close</button><button class="primary done">Done, hand to Claude Code</button></footer></div>
<div class="toast chrome"></div>`;
  document.documentElement.appendChild(host);

  const $ = (s) => root.querySelector(s);
  const layer = $('.layer'), box = $('.box'), hint = $('.hint'), panel = $('.panel'), list = $('.list'), toast = $('.toast');
  const ta = $('textarea'), codeEl = $('.code');

  let mode = 'idle'; // idle | picking | commenting
  let start = null, hovered = null, current = null, snips = [], batchName = null;

  const show = (el, on, d = 'block') => (el.style.display = on ? d : 'none');
  const say = (msg, ms = 3500) => {
    toast.textContent = msg;
    show(toast, true);
    clearTimeout(say.t);
    say.t = setTimeout(() => show(toast, false), ms);
  };
  const place = (r) => Object.assign(box.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', display: 'block' });

  async function refresh() {
    const r = await api('/batch');
    if (r.error) {
      $('.count').textContent = 'Helper is off';
      $('.count').title = 'Ask Claude Code to "start the snip helper" in your project, or run the helper yourself (see the README).';
      return;
    }
    snips = r.data.snips || [];
    batchName = r.data.name;
    $('.count').textContent = snips.length === 1 ? '1 snip' : `${snips.length} snips`;
    $('.count').title = '';
  }

  // ---- picking ----
  function under(x, y) {
    layer.style.pointerEvents = 'none';
    host.style.display = 'none';
    const el = document.elementFromPoint(x, y);
    host.style.display = '';
    layer.style.pointerEvents = 'auto';
    return el;
  }
  function startPick() {
    if (mode !== 'idle') return;
    mode = 'picking';
    show(list, false);
    show(layer, true);
    show(hint, true);
  }
  function stopPick() {
    mode = 'idle';
    show(layer, false);
    show(hint, false);
    show(box, false);
    start = null;
  }
  layer.addEventListener('mousemove', (e) => {
    if (start) {
      const r = { x: Math.min(start.x, e.clientX), y: Math.min(start.y, e.clientY), w: Math.abs(e.clientX - start.x), h: Math.abs(e.clientY - start.y) };
      place(r);
      return;
    }
    hovered = under(e.clientX, e.clientY);
    if (hovered) {
      const b = hovered.getBoundingClientRect();
      place({ x: b.left, y: b.top, w: b.width, h: b.height });
    }
  });
  layer.addEventListener('mousedown', (e) => {
    e.preventDefault();
    start = { x: e.clientX, y: e.clientY };
  });
  layer.addEventListener('mouseup', (e) => {
    if (!start) return;
    let r = { x: Math.min(start.x, e.clientX), y: Math.min(start.y, e.clientY), w: Math.abs(e.clientX - start.x), h: Math.abs(e.clientY - start.y) };
    if (r.w < 6 && r.h < 6) {
      const b = (hovered || under(e.clientX, e.clientY)).getBoundingClientRect();
      r = { x: b.left, y: b.top, w: b.width, h: b.height };
    }
    // Keep it on screen.
    r.x = Math.max(0, r.x); r.y = Math.max(0, r.y);
    r.w = Math.min(r.w, innerWidth - r.x); r.h = Math.min(r.h, innerHeight - r.y);
    start = null;
    take(r);
  });

  // ---- capture ----
  function probe(rect) {
    return new Promise((resolve) => {
      const id = Math.random().toString(36).slice(2);
      const on = (e) => {
        if (e.source === window && e.data && e.data.type === 'whippa:probe-result' && e.data.id === id) {
          window.removeEventListener('message', on);
          resolve(e.data.probe);
        }
      };
      window.addEventListener('message', on);
      window.postMessage({ type: 'whippa:probe', rect, id }, '*');
      setTimeout(() => resolve({}), 1500);
    });
  }
  const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = src; });

  async function crops(dataUrl, r) {
    const img = await loadImg(dataUrl);
    const s = img.naturalWidth / innerWidth;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(r.w * s));
    c.height = Math.max(1, Math.round(r.h * s));
    c.getContext('2d').drawImage(img, r.x * s, r.y * s, r.w * s, r.h * s, 0, 0, c.width, c.height);
    const f = document.createElement('canvas');
    f.width = img.naturalWidth;
    f.height = img.naturalHeight;
    const g = f.getContext('2d');
    g.drawImage(img, 0, 0);
    // Same marker as on screen: a white edge with a black rim, readable on any page.
    g.strokeStyle = '#000';
    g.lineWidth = 6 * s;
    g.strokeRect(r.x * s, r.y * s, r.w * s, r.h * s);
    g.strokeStyle = '#fff';
    g.lineWidth = 2 * s;
    g.strokeRect(r.x * s, r.y * s, r.w * s, r.h * s);
    return { crop: c.toDataURL('image/png'), full: f.toDataURL('image/png') };
  }

  async function take(r) {
    mode = 'commenting';
    show(layer, false);
    show(hint, false);
    host.style.display = 'none';
    await frame();
    await wait(60);
    const shot = await capture();
    host.style.display = '';
    if (!shot || shot.error) {
      say('Could not take the screenshot: ' + ((shot && shot.error) || 'no reply'));
      stopPick();
      return;
    }
    place(r);
    box.classList.add('held');
    const p = await probe(r);
    const imgs = await crops(shot.dataUrl, r);
    current = { rect: r, probe: p, ...imgs };
    openPanel(r);
    api('/resolve', 'POST', { probe: { ...p, markup: undefined }, url: location.href }).then((res) => {
      if (!current) return;
      if (res.error) { codeEl.innerHTML = 'Helper is off, so the code is not found yet.'; return; }
      const d = res.data;
      const lines = [];
      if (d.owner) lines.push(`<b>${d.owner.name}</b><br>${d.owner.file}:${d.owner.line}`);
      else if (d.route) lines.push(`<b>Drawn by the page itself</b>`);
      if (d.route) lines.push(`Page: ${d.route}`);
      codeEl.innerHTML = lines.length ? lines.join('<br>') : 'Code not found; Claude will search for it.';
    });
  }

  function openPanel(r) {
    ta.value = '';
    codeEl.textContent = 'Finding the code...';
    const W = 360, H = 260, gap = 12;
    let x = r.x + r.w + gap, y = r.y;
    if (x + W > innerWidth - 8) x = r.x - W - gap;
    if (x < 8) { x = Math.min(Math.max(8, r.x), innerWidth - W - 8); y = r.y + r.h + gap; }
    if (y + H > innerHeight - 8) y = Math.max(8, innerHeight - H - 8);
    Object.assign(panel.style, { left: x + 'px', top: y + 'px' });
    show(panel, true);
    setTimeout(() => ta.focus(), 0);
  }

  async function save() {
    if (!current) return;
    const c = current;
    const body = {
      comment: ta.value,
      url: location.href,
      title: document.title,
      rect: c.rect,
      viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio },
      probe: c.probe,
      crop: c.crop,
      full: c.full,
    };
    closePanel();
    const r = await api('/snip', 'POST', body);
    if (r.error) return say('Helper is off, so that snip was not saved. Start it and snip again.', 6000);
    await refresh();
    say(`Saved snip ${snips.length}.`, 1800);
  }
  function closePanel() {
    current = null;
    show(panel, false);
    show(box, false);
    box.classList.remove('held');
    mode = 'idle';
  }

  $('.save').addEventListener('click', save);
  $('.cancel').addEventListener('click', closePanel);

  // ---- list and hand-off ----
  async function openList() {
    await refresh();
    $('.list header').textContent = batchName ? `This batch (${snips.length})` : 'No snips yet';
    const items = $('.items');
    items.innerHTML = '';
    if (!snips.length) items.innerHTML = '<div class="empty">Press Alt+S on any screen to snip it.</div>';
    for (const s of snips) {
      const row = document.createElement('div');
      row.className = 'item';
      const where = s.code.owner ? `${s.code.owner.name}, ${s.code.owner.file}` : s.code.route || new URL(s.url).pathname;
      row.innerHTML = `<img alt=""><div><div class="c"></div><div class="f"></div></div><button>Delete</button>`;
      row.querySelector('img').src = `http://localhost:4949/img/${batchName}/${s.id}-snip.png`;
      row.querySelector('.c').textContent = s.comment || '(no comment)';
      row.querySelector('.f').textContent = where;
      row.querySelector('button').addEventListener('click', async () => {
        await api('/snip/' + s.id, 'DELETE');
        openList();
      });
      items.appendChild(row);
    }
    $('.done').disabled = !snips.length;
    show(list, true);
  }
  $('.count').addEventListener('click', () => (list.style.display === 'block' ? show(list, false) : openList()));
  $('.close').addEventListener('click', () => show(list, false));
  $('.snip').addEventListener('click', startPick);
  $('.done').addEventListener('click', async () => {
    const r = await api('/done', 'POST');
    if (r.error || r.data.error) return say('Could not close the batch: ' + (r.error || r.data.error));
    show(list, false);
    // The brief's path rides along, so the line still leads somewhere if the skill is not picked up.
    const line = `fix my snips: ${r.data.name} (brief: ${r.data.brief})`;
    try { await navigator.clipboard.writeText(line); } catch {}
    say(`${r.data.count} snips ready. "fix my snips: ${r.data.name}" is copied: paste it to Claude Code.`, 8000);
    refresh();
  });

  // ---- keeping the overlay's events off the page ----
  // The page's dialogs (Radix) close on a pointerdown or a focus change outside themselves, and
  // catch Esc on the document before anything else. Events from inside the shadow root reach the
  // page retargeted to the host, so they all look "outside". Two places stop them:
  // - pointerdown and mousedown stop at the host, after the overlay's own listeners have run
  //   (the page listens for them in the bubbling phase);
  // - keydown, focusin and focusout stop at the window in the capture phase, before the page sees
  //   them at all, so the overlay handles its keys there itself.
  const fromUs = (e) => e.composedPath().includes(host);
  for (const type of ['pointerdown', 'mousedown']) host.addEventListener(type, (e) => e.stopPropagation());
  for (const type of ['focusin', 'focusout']) {
    window.addEventListener(
      type,
      (e) => {
        // focusout leaves a page element for the overlay: its relatedTarget is the host.
        if (fromUs(e) || e.relatedTarget === host) e.stopPropagation();
      },
      true,
    );
  }

  // ---- keys ----
  window.addEventListener(
    'keydown',
    (e) => {
      const shortcut = e.altKey && e.code === 'KeyS';
      if (!shortcut && mode === 'idle' && !fromUs(e)) return; // the page's own keys
      e.stopPropagation();
      if (shortcut) {
        e.preventDefault();
        startPick();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (mode === 'picking') stopPick();
        else if (mode === 'commenting') closePanel();
        else show(list, false);
      } else if (mode === 'commenting' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        save();
      }
    },
    true,
  );
  chrome.runtime.onMessage.addListener((m) => m.type === 'start' && startPick());

  refresh();
})();
