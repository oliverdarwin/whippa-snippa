// Run from the repo root: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { resolveCode, routeFile, relativeSource, createStore } from '../plugin/helper/server.mjs';

function project(files, { git = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'whippa-'));
  for (const [f, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), body);
  }
  if (git) execFileSync('git', ['init', '-q'], { cwd: root });
  return root;
}

const app = {
  'src/app/page.tsx': 'export default function Home() {}',
  'src/app/(shop)/products/[id]/page.tsx': 'export default function Product() {}',
  'src/app/docs/[...slug]/page.tsx': 'export default function Docs() {}',
  'src/components/StatCard.tsx': '// card\nexport function StatCard() {\n  return <div>Monthly revenue</div>;\n}\n',
  'src/components/PriceTable.vue': '<template><table /></template>',
  'src/components/StatCard.test.tsx': 'export function StatCard() {}',
  'node_modules/lib/StatCard.js': 'export function StatCard() {}',
};

for (const git of [true, false]) {
  test(`finds components by name and text (${git ? 'git' : 'no git'})`, () => {
    const root = project(app, { git });
    const code = resolveCode(root, { inside: ['StatCard'], around: [{ name: 'PriceTable' }], text: 'Monthly revenue' }, 'http://localhost:3000/');
    assert.equal(code.owner.name, 'StatCard');
    assert.equal(code.owner.file, 'src/components/StatCard.tsx');
    assert.equal(code.owner.line, 2);
    assert.equal(code.components.find((c) => c.name === 'PriceTable').file, 'src/components/PriceTable.vue');
    assert.equal(code.route, 'src/app/page.tsx');
    assert.deepEqual(code.text[0], { text: 'Monthly revenue', file: 'src/components/StatCard.tsx', line: 3 });
  });
}

test('a location the framework recorded is exact', () => {
  const root = project(app);
  const code = resolveCode(root, { inside: [{ name: 'StatCard', file: path.join(root, 'src/components/StatCard.tsx'), line: 2 }] }, 'http://localhost:3000/');
  assert.deepEqual([code.owner.file, code.owner.line, code.owner.exact], ['src/components/StatCard.tsx', 2, true]);
  assert.equal(relativeSource(root, 'webpack://app/./src/components/StatCard.tsx'), 'src/components/StatCard.tsx');
  assert.equal(relativeSource(root, '/elsewhere/missing.tsx'), null);
});

test('matches the page file for common routers', () => {
  const root = project({
    ...app,
    'pages/about.tsx': '',
    'pages/blog/index.vue': '',
    'src/routes/settings/+page.svelte': '',
  });
  assert.equal(routeFile(root, 'http://localhost:3000/products/42'), 'src/app/(shop)/products/[id]/page.tsx');
  assert.equal(routeFile(root, 'http://localhost:3000/docs/a/b'), 'src/app/docs/[...slug]/page.tsx');
  assert.equal(routeFile(root, 'http://localhost:3000/about'), 'pages/about.tsx');
  assert.equal(routeFile(root, 'http://localhost:3000/blog'), 'pages/blog/index.vue');
  assert.equal(routeFile(root, 'http://localhost:5173/settings'), 'src/routes/settings/+page.svelte');
  assert.equal(routeFile(root, 'http://localhost:3000/nowhere'), null);
});

test('saves a batch inside the project and keeps it out of git', () => {
  const root = project(app);
  const store = createStore(root);
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  store.addSnip({ comment: ' tighter ', url: 'http://localhost:3000/', crop: png, full: png, probe: { inside: ['StatCard'] } });
  const done = store.done();
  assert.equal(done.count, 1);
  assert.match(fs.readFileSync(done.brief, 'utf8'), /## 1\. tighter/);
  assert.equal(fs.readFileSync(path.join(root, '.whippa-snippa/.gitignore'), 'utf8'), '*\n');
  assert.equal(execFileSync('git', ['status', '--porcelain', '.whippa-snippa'], { cwd: root, encoding: 'utf8' }), '');
});
