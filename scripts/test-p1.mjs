import { client, isolated } from './fixture.mjs';

await isolated(async page => {
  await client(page);
  const groups = await page.evaluate(browserTests);
  for (const group of groups) console.log('PASS', group);
  console.log('PASS', groups.length, 'groups, 0 failed, 0 skipped');
});

async function browserTests() {
  const passed = [];
  const check = (test, label) => { if (!test) throw new Error(label); };
  const tick = () => new Promise(resolve => setTimeout(resolve, 10));
  async function until(test, label) {
    for (let i = 0; i < 150; i++) {
      if (test()) return;
      await tick();
    }
    throw new Error(label + ' ' + document.body.innerText.slice(-250));
  }
  const el = selector => document.querySelector(selector);
  const ok = value => ({ ok: true, value });
  const applied = ok({ application: 'applied', changed: true });
  const idle = () => !Object.keys(panel.busy).length;
  const rows = ['a','b','c','d','e'].map(name => ({ name, version: '1.0.0', enabled: false }));
  localStorage.setItem('dsh.plugins-folders.v1', JSON.stringify({
    folders: [{ id: 'g', name: 'Group', items: ['a', 'b'] }],
  }));
  manager.listBundles = () => ok(rows);
  await ui.fetchRemoteDedup(true);
  mount(ui.FoldersPanel, { motionMode: 'reduce' });
  const group = () => el('.pf-group-check');
  el('.pf-card-title').click();
  await until(() => document.querySelectorAll('.pf-switch').length === 5, 'open group');
  const calls = [];
  const gates = [];
  manager.setBundleEnabled = (name, enabled) => {
    calls.push(name + enabled);
    return new Promise(resolve => gates.push(resolve));
  };
  manager.removeBundle = () => calls.push('remove');
  const stale = panel;
  group().click();
  group().click();
  el('.pf-switch').click();
  stale.applyBatch(['a','c'], false);
  stale.applyRemove(['b']);
  await until(() => gates.length && group().disabled, 'lock group');
  group().click();
  panel.applyBatch(['a','b'], false);
  panel.applyBatch(['c','c'], true);
  await until(() => panel.busy.c, 'queue c');
  check(calls.join() === 'atrue' && el('.pf-switch').disabled, 'overlapping requests');
  gates.shift()(applied);
  await until(() => gates.length, 'second package');
  check(calls.join() === 'atrue,btrue', 'batch interleaved');
  gates.shift()(ok({ application: 'failed' }));
  await until(() => gates.length && !panel.busy.b, 'third package');
  check(!panel.undo && panel.busy.c && !panel.known.b.enabled, 'old completion changed new action');
  gates.shift()(applied);
  await until(idle, 'release all');
  check(calls.join() === 'atrue,btrue,ctrue' && panel.undo.names.join() === 'c', 'latest Undo');
  passed.push('G4 rapid group/row/batch/remove exclusion, FIFO, deduplication and latest Undo');

  manager.setBundleEnabled = name => {
    if (name === 'b') throw new Error('sync');
    if (name === 'd') return ok({ application: 'cancelled' });
    if (name === 'e') return ok({ application: 'applied', changed: false });
    return ok({ application: 'restart-required', changed: true });
  };
  await panel.applyBatch(['a','b','c','d','e'], true);
  await until(() => idle() && panel.notice.includes('sync'), 'fault cleanup');
  check(!panel.undo && !panel.known.d.enabled && !panel.known.b.enabled, 'no-op Undo');
  await panel.applyBatch(['a','d'], false);
  await until(() => idle() && panel.undo?.names.join() === 'a', 'restart undo');
  check(panel.notice.includes('重启'), 'restart notice');
  passed.push('G4 sync throw, cancellation, no-op, restart-required and lock recovery');

  const refresh = () => ReactDOM.flushSync(() => panel.setReload(n => n + 1));
  const requests = [];
  manager.listBundles = () => new Promise((resolve, reject) => requests.push({ resolve, reject }));
  const target = { spec: 'a', version: '1.0.0', options: { ref: 'main' } };
  rows[0].installTarget = target;
  refresh();
  refresh();
  await until(() => requests.length === 2, 'two refreshes');
  requests[1].resolve(ok(rows));
  await until(() => panel.known.a.installTarget?.spec === 'a', 'latest success');
  requests[0].resolve(ok([{ name: 'obsolete' }]));
  await tick();
  check(!panel.known.obsolete && ui.cache().items[0].name === 'a', 'late success');
  refresh();
  refresh();
  await until(() => requests.length === 4, 'next pair');
  target.spec = 'github:example/a';
  requests[3].resolve(ok(rows));
  await until(() => panel.known.a.installTarget.spec === target.spec, 'target only');
  requests[2].reject(new Error('late'));
  await tick();
  check(!panel.scan.readOnly && !ui.cache().readOnly, 'late rejection');
  passed.push('G5 out-of-order success and rejection discarded in cache and panel, spec-only change');

  manager.listBundles = () => ok(rows);
  target.options.ref = 'stable';
  check(panel.known.a.installTarget.options.ref === 'main', 'mutated previous target');
  refresh();
  await until(() => panel.known.a.installTarget.options.ref === 'stable', 'nested target only');
  for (const reason of ['policy', 'profile', '']) {
    rows[0].readOnlyReason = reason;
    refresh();
    await until(() => panel.known.a.readOnlyReason === reason, 'readOnlyReason ' + reason);
  }
  passed.push('G5 readOnlyReason changes with unchanged readOnly flag');

  let reads = 0;
  let finishRead, finishWrite;
  manager.listBundles = () => ++reads === 1
    ? new Promise(resolve => { finishRead = resolve; }) : ok(rows);
  manager.setBundleEnabled = () => new Promise(resolve => { finishWrite = resolve; });
  refresh();
  await until(() => finishRead, 'start inventory');
  panel.applyBatch(['a'], true);
  await until(() => finishWrite && panel.known.a.enabled, 'optimistic write');
  finishRead(ok([{ name: 'before-write' }]));
  await tick();
  check(reads === 1 && panel.known.a.enabled && ui.cache().items[0].enabled, 'read crossed pending write');
  rows[0].enabled = true;
  finishWrite(applied);
  await until(() => idle() && reads === 2, 'resample after write');
  check(panel.known.a.enabled && ui.cache().items[0].enabled, 'lost committed write');
  passed.push('G5 inventory overlapping an optimistic write resamples after FIFO drain');

  let writes = 0;
  manager.installBundle = manager.removeBundle = manager.setBundleEnabled = () => { writes++; };
  const writable = panel;
  manager.listBundles = () => { throw new Error('offline'); };
  refresh();
  await until(() => panel.scan.readOnly && el('[role=alert]'), 'failed refresh');
  check(ui.cache().readOnly && group().disabled && el('.pf-switch').disabled &&
    el('[role=alert]').textContent.includes('仅供查看'), 'stale UI');
  const record = { name: 'gone', plan: { spec: 'gone@1.0.0', options: {} } };
  for (const p of [panel, writable]) {
    await p.applyBatch(['a'], false);
    await p.applyRemove(['a']);
    await p.reinstall(record);
    p.undoLast();
  }
  check(!writes, 'stale writes');
  mount(ui.FoldersPanel, { motionMode: 'reduce' });
  check(panel.scan.readOnly && group().disabled, 'remount stale cache');
  manager.listBundles = () => ok(rows);
  el('[role=alert] button').click();
  await until(() => !panel.scan.readOnly && !group().disabled, 'recover');
  check(!el('[role=alert]') && !ui.cache().readOnly, 'stale prompt retained');
  passed.push('G5 forced failure locks writes including old handlers, remount stays read-only until retry');
  ui.cache().at -= 60000;
  manager.listBundles = () => ok(null);
  mount(ui.FoldersPanel, { motionMode: 'reduce' });
  check(panel.scan.readOnly && group().disabled, 'expired cache writable');
  await until(() => ui.cache().readOnly, 'invalid successful response');
  check(panel.known.a.enabled && el('[role=alert]'), 'invalid response erased inventory');
  manager.listBundles = () => ok(rows);
  el('[role=alert] button').click();
  await until(() => !panel.scan.readOnly, 'retry expired snapshot');
  passed.push('G5 expired cache starts locked and malformed inventory cannot erase it');
  unmount();
  return passed;
}
