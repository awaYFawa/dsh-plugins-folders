import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const read = file => readFileSync(join(root, file), 'utf8').replaceAll('\r\n', '\n');

export async function isolated(run) {
  const dir = mkdtempSync(join(tmpdir(), 'folders-test-'));
  const previous = process.cwd();
  process.chdir(dir);
  try {
    for (const key of ['DSH_HOME', 'TEMP', 'TMP', 'TMPDIR']) process.env[key] = dir;
    const require = createRequire(import.meta.url);
    const { chromium } = require('playwright-core');
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
    try {
      const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1100, height: 780 } });
      const errors = [];
      page.on('pageerror', err => errors.push(String(err)));
      await page.route('**/*', route => route.request().url() === 'https://folders.test/'
        ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><div id="root"></div>' })
        : route.abort());
      await page.goto('https://folders.test/');
      for (const pkg of ['react', 'react-dom']) {
        const path = join(dirname(require.resolve(pkg + '/package.json')), 'umd', pkg + '.production.min.js');
        await page.addScriptTag({ path });
      }
      await page.evaluate(() => {
        window.mount = (component, props = {}) => {
          window.unmount();
          window.renderer = ReactDOM.createRoot(document.querySelector('#root'));
          ReactDOM.flushSync(() => renderer.render(React.createElement(component, props)));
        };
        window.unmount = () => {
          if (window.renderer) renderer.unmount();
          window.renderer = null;
        };
        window.manager = {};
        window.__ModuleLoader__ = {
          load({ factory }) { window.ui = factory(() => React); },
        };
        window.mockCtx = { get: key => key === 'remote' ? { pluginManager: manager } : null };
      });
      await run(page, dir);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  } finally {
    process.chdir(previous);
    rmSync(dir, { recursive: true, force: true });
  }
}

// Expose closures only in the in-memory test copy. Exercise production hooks and DOM.
export async function client(page, code = read('client.js')) {
  const call = code.match(/manager\.installBundle\([^)]*\)/)?.[0];
  assert.ok(call, 'install call missing');
  const lookup = call.includes('plan.') ? 'const plan = record.plan;' : '';
  const script = code
    .replace('var hasTop =', 'window.panel = { scan, setReload, applyBatch, applyRemove, reinstall, undoLast, undo, records, notice, setQuery, busy, known, applyMove }; var hasTop =')
    .replace('return module.exports;', `
      ctxRef = window.mockCtx;
      return { cache: () => scanCache, CSS, RestartButton, FoldersPanel, fetchRemoteDedup, fromRemote, sortMembers,
        readRecords, reset: () => { recordsCache = null; scanCache = null; storeCache = null; },
        resetRecords: () => { recordsCache = null; },
        lookup: (record, manager) => { ${lookup} return ${call}; } };
    `);
  await page.addScriptTag({ content: script });
  await page.evaluate(() => {
    const style = document.querySelector('style') || document.head.appendChild(document.createElement('style'));
    style.textContent = ui.CSS;
  });
}
