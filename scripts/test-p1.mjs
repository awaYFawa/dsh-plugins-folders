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
  unmount();
  return passed;
}
