// Runs in the page's own world, so it can read what dev builds of React, Vue and Svelte leave on
// the page: component names, and where the framework records it, the exact source file and line.
(() => {
  // ---- React ----
  const fiberOf = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const key = Object.keys(n).find((k) => k.startsWith('__reactFiber$'));
      if (key) return n[key];
    }
    return null;
  };
  const nameOf = (t) => {
    if (!t || typeof t === 'string') return null;
    if (typeof t === 'function') return t.displayName || t.name || null;
    return t.displayName || nameOf(t.render) || nameOf(t.type) || null;
  };
  // ---- Vue 3 and Vue 2 ----
  const vueOf = (el) => {
    for (let n = el; n; n = n.parentElement) {
      if (n.__vueParentComponent) return { v3: n.__vueParentComponent };
      if (n.__vue__) return { v2: n.__vue__ };
    }
    return null;
  };
  const baseName = (file) => (file ? file.split(/[\\/]/).pop().replace(/\.\w+$/, '') : null);

  // Components around an element, innermost first: { name, file?, line? }.
  // file and line are only known when the framework records them (React 18 dev, Vue, Svelte dev).
  const chain = (el, limit = 40) => {
    const out = [];
    const add = (c) => {
      if (!c.name || !/^[A-Z]/.test(c.name) || out.some((o) => o.name === c.name)) return;
      out.push(c);
    };
    for (let f = fiberOf(el); f && out.length < limit; f = f.return) {
      const n = nameOf(f.type);
      if (!n) continue;
      const src = f._debugSource;
      add(src ? { name: n, file: src.fileName, line: src.lineNumber } : { name: n });
    }
    const vue = vueOf(el);
    if (vue && vue.v3) {
      for (let i = vue.v3; i && out.length < limit; i = i.parent) {
        const t = i.type || {};
        const name = t.__name || t.name || baseName(t.__file);
        if (name) add({ name: name[0].toUpperCase() + name.slice(1), file: t.__file });
      }
    } else if (vue && vue.v2) {
      for (let i = vue.v2; i && out.length < limit; i = i.$parent) {
        const o = i.$options || {};
        const name = o.name || baseName(o.__file);
        if (name) add({ name: name[0].toUpperCase() + name.slice(1), file: o.__file });
      }
    }
    for (let n = el; n && out.length < limit; n = n.parentElement) {
      const loc = n.__svelte_meta && n.__svelte_meta.loc;
      if (loc && loc.file) add({ name: baseName(loc.file), file: loc.file, line: loc.line + 1 });
    }
    return out;
  };
  const within = (r, o, tol = 4) =>
    r.left >= o.left - tol && r.top >= o.top - tol && r.right <= o.right + tol && r.bottom <= o.bottom + tol;

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.type !== 'whippa:probe') return;
    const r = e.data.rect;
    const rect = { left: r.x, top: r.y, right: r.x + r.w, bottom: r.y + r.h };
    const stack = document
      .elementsFromPoint(r.x + r.w / 2, r.y + r.h / 2)
      .filter((el) => el.id !== 'whippa-snippa-host');
    // The smallest element that holds the whole snip.
    const container = stack.find((el) => within(rect, el.getBoundingClientRect())) || stack[0] || document.body;

    // Components drawn inside the snip, innermost owners first.
    const inside = [];
    const els = container.querySelectorAll('*');
    for (let i = 0; i < els.length && i < 600; i++) {
      const b = els[i].getBoundingClientRect();
      if (b.width === 0 || !within(b, rect, 2)) continue;
      const c = chain(els[i], 1)[0];
      if (c && !inside.some((o) => o.name === c.name)) inside.push(c);
    }
    // The real markup and the page's whole stylesheet, so the snip can be redrawn exactly.
    const css = [];
    for (const sheet of document.styleSheets) {
      try {
        for (const rule of sheet.cssRules) css.push(rule.cssText);
      } catch {}
    }
    const attrs = (el) => Object.fromEntries([...el.attributes].map((a) => [a.name, a.value]));
    const testids = [...container.querySelectorAll('[data-testid]')]
      .slice(0, 12)
      .map((el) => el.getAttribute('data-testid'));
    window.postMessage(
      {
        type: 'whippa:probe-result',
        id: e.data.id,
        probe: {
          around: chain(container),
          inside: inside.slice(0, 20),
          text: (container.innerText || '').slice(0, 600),
          tag: container.tagName.toLowerCase(),
          classes: String(container.className || '').slice(0, 200),
          testids,
          markup: {
            html: container.outerHTML.slice(0, 500000),
            width: Math.round(container.getBoundingClientRect().width),
            css: css.join('\n').slice(0, 6000000),
            htmlAttrs: attrs(document.documentElement),
            bodyAttrs: attrs(document.body),
          },
        },
      },
      '*',
    );
  });
})();
