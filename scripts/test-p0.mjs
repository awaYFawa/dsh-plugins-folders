import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { join } from 'node:path';
import { client, isolated, read, root } from './fixture.mjs';

let passed = 0;
function pass(message) { console.log('PASS', ++passed, message); }

function host(dir) {
  const code = read('index.js');
  assert.doesNotMatch(code, /child_process|process\.kill|node:fs|restart\.ps1|Stop-Process/i);
  assert.equal(existsSync(join(root, 'restart.ps1')), false);
  const files = ['primary.lock', 'other.lock', 'SingletonLock', 'SingletonCookie'];
  for (const file of files) writeFileSync(file, file);
  const calls = [];
  const instances = [101, 102, 500].map(pid => ({ pid, exe: pid === 500 ? 'writer.exe' : 'DeepSeek Harness.exe' }));
  const proc = { pid: 101, platform: 'win32', type: 'browser', versions: { electron: 'mock' },
    execPath: 'C:/Mock/DeepSeek Harness.exe' };
  let browserPid = 101;
  const app = Object.assign(new EventEmitter(), {
    isPackaged: true, isReady: () => true, getPath: () => 'C:/Mock/DeepSeek Harness.exe',
    getAppMetrics: () => [{ type: 'Browser', pid: browserPid }],
    quit: () => calls.push(['quit', proc.pid]), relaunch: () => calls.push(['relaunch', proc.pid]),
  });
  let now = 1, timeout;
  const apply = runInNewContext(code.replace(/^import .*$/gm, '').replaceAll('export function', 'function')
    .replaceAll('import.meta.url', '"file:///fake"') + '\napply', {
    process: proc, Buffer, randomUUID, Date: { now: () => now },
    createRequire: () => name => { assert.equal(name, 'electron'); return { app }; },
    setTimeout: (fn, ms) => { timeout = { fn, ms }; return timeout; },
    clearTimeout: () => { timeout = null; },
  });
  let live = [], reads = 0;
  const agents = { list() { reads++; if (live instanceof Error) throw live; return live; } };
  const routes = {};
  const webServer = { register({ path, handler, auth }) {
    assert.equal(auth, 'required');
    routes[path.split('/').pop()] = handler;
    return () => {};
  } };
  const ctx = { get: key => ({ agents, webServer })[key], inject: (_, cb) => cb(ctx), effect() {} };
  apply(ctx);
  function request(path, token, role = 'owner') {
    let status, result;
    routes[path]({ method: path === 'sessions' ? 'GET' : 'POST', resume() {},
      headers: { 'x-folders-confirm': token } },
    { writeHead(code) { status = code; }, end(body) { result = JSON.parse(body); } },
    { principal: { kind: role } });
    return { status, ...result };
  }
  const get = () => request('sessions');
  const post = token => request('restart', token);
  const ticket = () => { const t = get().confirmation; assert.ok(t); return t; };
  assert.equal(request('sessions', null, 'guest').status, 403);
  assert.equal(post().status, 409);
  assert.equal(post('injected').status, 409);
  pass('G2 owner admission, missing and invalid confirmation refused');
  for (const [key, value] of [['platform', 'linux'], ['type', 'renderer'], ['execPath', 'node.exe']]) {
    const old = proc[key]; proc[key] = value;
    assert.equal(get().confirmation, undefined); proc[key] = old;
  }
  browserPid = 102;
  assert.equal(get().confirmation, undefined);
  browserPid = 101;
  app.isPackaged = false;
  assert.equal(get().confirmation, undefined);
  app.isPackaged = true;
  pass('G1 unsupported OS, renderer, wrong exe/PID and unpackaged app allow inventory only');
  for (const bad of [null, [null], {}, new Error('inventory down')]) {
    live = bad; assert.equal(get().status, 503);
  }
  live = [{ id: 'main', status: 'running' }, { id: 'child', status: 'waiting',
    session: { header: { origin: 'subagent', parentSession: 'main' } } }, { id: 'unknown' }];
  const snapshot = get();
  assert.deepEqual(snapshot.counts, { total: 3, running: 1, idle: 0, other: 2, main: 2, sub: 1 });
  assert.equal(snapshot.confirmation, undefined);
  pass('G2 inventory failure, running, waiting, missing status and subagent counts');
  live = [];
  let t = ticket();
  const before = reads;
  live = [{ id: 'a', status: 'idle' }];
  assert.equal(post(t).status, 409);
  assert.equal(reads, before + 1);
  assert.equal(post(t).status, 409);
  t = ticket(); live[0].status = 'running';
  assert.equal(post(t).status, 409);
  live[0].status = 'idle'; t = ticket(); live[0].id = 'b';
  assert.equal(post(t).status, 409);
  t = ticket(); now += 60001;
  assert.equal(post(t).status, 409);
  t = ticket(); browserPid = 102;
  assert.equal(post(t).status, 409);
  browserPid = 101;
  t = ticket(); live = new Error('lost');
  assert.equal(post(t).status, 503);
  assert.deepEqual(calls, []);
  pass('G2 fresh inventory, added idle session, status/ID changes, replay, expiry, PID drift and failed recheck');
  live = [];
  t = ticket();
  const second = ticket();
  const graceful = app.quit;
  let nested;
  app.quit = () => { nested = post(second); graceful(); };
  assert.equal(post(t).status, 202);
  app.quit = graceful;
  assert.equal(nested.error, 'busy');
  assert.equal(post(second).error, 'busy');
  assert.equal(post(t).error, 'busy');
  assert.equal(get().confirmation, undefined);
  now += timeout.ms;
  timeout.fn();
  app.emit('quit', {}, 0);
  assert.deepEqual(calls, [['quit', 101]]);
  assert.equal(post(second).status, 409);
  pass('G1/G2 concurrent requests excluded, veto/timeout disarms late quit and releases mutex');
  const quit = app.quit;
  app.quit = () => { throw new Error('refused'); };
  assert.equal(post(ticket()).status, 503);
  assert.equal(app.listenerCount('quit'), 0);
  app.quit = quit;
  assert.equal(post(ticket()).status, 202);
  app.emit('quit', {}, 0);
  app.emit('quit', {}, 0);
  assert.deepEqual(calls, [['quit', 101], ['quit', 101], ['relaunch', 101]]);
  for (const file of files) assert.equal(readFileSync(file, 'utf8'), file);
  assert.ok(readdirSync(dir).length >= 4);
  assert.ok(instances.slice(1).every(other => calls.every(([, pid]) => pid !== other.pid)));
  pass('G1 two same-name instances + unrelated writer, 4 locks intact, quit exception, one clean relaunch');
}

await isolated(async (page, dir) => {
  host(dir);
  await client(page);
  for (const result of await page.evaluate(browserTests)) pass(result);
});
console.log('PASS', passed, 'groups, 0 failed, 0 skipped');

async function browserTests() {
  const passed = [];
  const check = (value, label) => { if (!value) throw new Error(label); };
  const tick = () => new Promise(resolve => setTimeout(resolve, 12));
  async function until(fn, message) {
    for (let i = 0; i < 100; i++) {
      if (fn()) return;
      await tick();
    }
    throw new Error(message + ' ' + document.body.innerText.slice(-300));
  }
  const el = selector => document.querySelector(selector);
  const restart = () => el('.pf-restart-btn').click();
  for (const mode of ['empty', 'idle', 'unknown', 'failure']) {
    let posts = 0;
    window.fetch = async (path, opts) => {
      if (opts.method === 'POST') {
        posts++;
        check(opts.headers['x-folders-confirm'] === 'reviewed', 'token missing');
        return Response.json({ ok: false, error: 'review' }, { status: 409 });
      }
      const idle = mode === 'idle';
      const sessions = mode === 'empty' ? [] : [{ id: 'one', status: idle ? 'idle' : 'waiting' }];
      return Response.json({ ok: mode !== 'failure', pid: 123, bootId: 'preview', platform: 'win32', sessions,
        counts: { total: sessions.length, running: 0, idle: +idle, main: sessions.length, sub: 0 },
        confirmation: idle || !sessions.length ? 'reviewed' : undefined });
    };
    mount(ui.RestartButton);
    restart();
    await until(() => el('[role=dialog]'), mode);
    check(!posts, 'silent restart');
    if (mode === 'idle' || mode === 'empty') {
      const confirm = el('.pf-restart-go');
      check(confirm, 'missing confirmation');
      confirm.click(); confirm.click();
      await until(() => el('[role=alert]'), 'stale review');
      check(posts === 1 && document.body.innerText.includes('重新盘点'), 'duplicate/review');
    } else {
      check(!el('.pf-restart-go') && document.body.innerText.includes('手动'), 'manual guidance');
      if (mode === 'unknown') check(el('.pf-sess-state').textContent === '其他状态', 'waiting treated as idle');
    }
  }
  unmount();
  passed.push('G2 React dialog: idle/empty explicit confirmation, double click, stale review, unknown/failure manual only');

  const key = 'dsh.plugins-folders.uninstalled.v1';
  const records = () => JSON.parse(localStorage.getItem(key));
  const version = '1.2.3';
  const ok = value => ({ ok: true, value });
  const applied = { application: 'applied', changed: true };
  const bundle = (name, source, props) => ({ name, source, version, installed: true, ...props });
  let bundles = [
    bundle('demo', 'github:example/demo#v1', { installTarget: { spec: 'wrong', version } }),
    bundle('repo', 'git+https://user:secret@code.test/team/repo.git?token=secret#main'),
    bundle('local', 'file:C:\\mock plugins\\local'),
    bundle('@demo/example', '@demo/example@^1.0.0', { registry: 'https://user:secret@registry.test/npm/?auth=secret' }),
    bundle('target', null, { installTarget: { spec: 'target', version } }),
    bundle('missing'), bundle('invalid', 'other@1.2.3'), bundle('moved', 'github:old/repo'),
    bundle('link', 'link:/tmp/test'), bundle('conflict', '', { installTarget: { spec: 'repo', version: '0.1.0' } }),
    bundle('no-version', 'github:a/b', { version: '' }), bundle('quota', 'quota@1.2.3'),
  ];
  let installs = [], removals = [], changes = [], fail = '';
  let installResult;
  Object.assign(manager, {
    listBundles: ({ names }) => ok(bundles.filter(row => !names || names.includes(row.name))),
    removeBundle(name) {
      check(records().some(entry => entry.name === name), 'history not saved before RPC');
      removals.push(name);
      bundles = bundles.filter(entry => entry.name !== name);
      return ok(applied);
    },
    installBundle(spec, options) {
      installs.push({ spec, options });
      return installResult ? installResult() : ok({ ...applied, bundle: options.expected.name, version });
    },
    setBundleEnabled(name, enabled) {
      changes.push([name, enabled]);
      return ok(name === fail ? { application: 'failed' } : applied);
    },
  });
  async function show() {
    unmount(); ui.reset();
    await ui.fetchRemoteDedup(true);
    mount(ui.FoldersPanel, { motionMode: 'reduce' });
  }
  localStorage.setItem(key, JSON.stringify([
    { name: 'legacy', version, spec: 'legacy' },
    { name: 'old', version, spec: 'https://user:secret@github.com/a/b?token=secret#v1', icon: 'https://a?secret' },
  ]));
  await show();
  check(!localStorage.getItem(key).includes('secret'), 'legacy leakage');
  const historyToggle = document.querySelectorAll('.pf-card-head [aria-expanded]')[1];
  historyToggle.click();
  await until(() => el('.pf-row .pf-btn-primary'), 'history did not expand');
  check([...document.querySelectorAll('.pf-row .pf-btn-primary')].some(b => b.disabled && b.title.includes('重新选择')), 'missing disabled tooltip');
  historyToggle.click();
  await until(() => !el('.pf-row .pf-btn-primary'), 'history did not collapse');
  passed.push('DawnUI history expand/collapse, legacy missing source disabled with guidance');
  const original = Storage.prototype.setItem;
  Storage.prototype.setItem = () => { throw new Error('quota'); };
  try { await panel.applyRemove(['quota']); } finally { Storage.prototype.setItem = original; }
  check(!removals.length, 'removed despite quota');
  passed.push('G3 legacy sanitation, storage quota prevents destructive RPC');
  const names = bundles.map(row => row.name).filter(n => n !== 'quota');
  bundles.find(row => row.name === 'moved').source = 'github:new/repo';
  await panel.applyRemove(names);
  await until(() => panel.records.length === names.length + 2, 'history not rendered');
  check(removals.length === names.length && !localStorage.getItem(key).includes('secret'), 'preflight/secret');
  await show();
  const find = name => panel.records.find(row => row.name === name);
  for (const name of ['missing', 'legacy', 'invalid', 'conflict', 'no-version']) {
    check(find(name) && !find(name).spec, 'untrusted ' + name);
    await panel.reinstall(find(name));
  }
  await until(() => panel.notice.includes('重新选择'), 'source prompt');
  check(!installs.length, 'bare fallback');
  passed.push('G3 missing, bare legacy, conflicting target, wrong package and absent version blocked');
  for (const [name, spec] of [
    ['demo', 'github:example/demo#v1'], ['repo', 'git+https://code.test/team/repo.git#main'],
    ['local', 'file:C:\\mock plugins\\local'], ['@demo/example', '@demo/example@1.2.3'],
    ['target', 'target@1.2.3'], ['link', 'link:/tmp/test'], ['moved', 'github:new/repo'],
  ]) {
    const entry = find(name);
    await Promise.all([panel.reinstall(entry), panel.reinstall(entry)]);
    const call = installs.pop();
    check(!installs.length && call?.spec === spec, 'target or duplicate ' + JSON.stringify(call));
    check(call.options.expected.name === name && call.options.expected.version === version, 'expected');
    if (name === '@demo/example') check(call.options.registry === 'https://registry.test/npm/' && call.options.saveExact, 'registry');
    check(!records().some(row => row.name === name), 'verified history retained');
    await until(() => !find(name), 'record not removed');
  }
  passed.push('G3 fresh source before removal, persistence/remount, GitHub/Git ref, file/link, scoped registry, installTarget, double submit');
  const entry = find('old');
  const good = { ...applied, bundle: 'old', version };
  manager.waitForInstall = () => ok(null);
  const failures = [
    () => { throw new Error('secret'); }, () => Promise.reject(new Error('secret')),
    () => ({ ok: false }), () => ok(null), () => ok({}), () => ok({ requestId: 'pending' }),
    ...[{ stage: 'remove' }, { packageResult: { exitCode: 0, unmet: 'unexpected-package' } },
      { packageResult: { exitCode: 1 } }, { packageResult: { exitCode: 0, timedOut: true } },
      { packageResult: { exitCode: 0, kind: 'network' } }, { packageResult: { exitCode: 0, incompatible: ['other'] } },
      { application: 'failed' }, { application: 'cancelled' }, { application: 'overridden' },
      { application: 'unknown' }, { changed: false }, { version: '1.2.4' }, { bundle: 'other' },
      { version: undefined }, { error: { code: 'unexpected-package' } }].map(diff => () => ok({ ...good, ...diff })),
  ];
  for (installResult of failures) {
    await panel.reinstall(entry);
    check(records().some(row => row.name === 'old'), 'lost history');
  }
  await until(() => panel.notice.includes('保留记录'), 'failure notice');
  check(!document.body.innerText.includes('secret'), 'error leakage');
  installResult = () => ok({ requestId: 'done' });
  manager.waitForInstall = () => ok({ ...good, packageResult: { exitCode: 0 }, application: 'restart-required' });
  await panel.reinstall(entry);
  check(!records().some(row => row.name === 'old'), 'settled success');
  passed.push('G3 21 injected failed/ambiguous outcomes preserve history, verified async restart-required clears it');

  bundles = [bundle('alpha', '', { enabled: true }), bundle('beta'), bundle('gamma')];
  localStorage.setItem('dsh.plugins-folders.v1', JSON.stringify({ folders: [{ id: 'g', name: 'Group', items: ['alpha','beta'] }] }));
  await show();
  const group = () => el('.pf-group-check');
  check(group().dataset.state === 'some' && el('.pf-card-title').textContent === 'Group', 'mixed');
  document.body.setAttribute('data-ds-dark-theme', '');
  el('.pf-card-title').click();
  await until(() => document.querySelectorAll('.pf-switch').length === 3, 'expand group');
  document.body.removeAttribute('data-ds-dark-theme');
  for (const state of ['all', 'none', 'some']) {
    group().click();
    await until(() => group().dataset.state === state && !Object.keys(panel.busy).length, 'group ' + state);
  }
  ReactDOM.flushSync(() => panel.setQuery('gamma'));
  check(document.body.innerText.includes('gamma') && !document.body.innerText.includes('alpha'), 'search');
  ReactDOM.flushSync(() => panel.setQuery(''));
  passed.push('DawnUI group mixed → all → none → mixed and search/clear');
  changes = []; fail = 'gamma';
  panel.applyBatch(['beta', 'gamma'], true);
  await until(() => changes.length === 2 && !Object.keys(panel.busy).length, 'batch');
  check(panel.undo?.count === 1 && panel.undo.names[0] === 'beta' && !panel.known.gamma.enabled, 'failed item in undo');
  panel.undoLast();
  await until(() => changes.length === 3 && !Object.keys(panel.busy).length, 'undo');
  check(JSON.stringify(changes[2]) === '["beta",false]', 'undo wrong target');
  panel.applyBatch(['gamma'], true);
  await until(() => changes.length === 4 && !Object.keys(panel.busy).length, 'all failed');
  check(!panel.undo, 'undo on all failed');
  passed.push('Batch partial failure rolls back gamma and undoes only beta, all failed has no Undo');
  unmount();
  return passed;
}
