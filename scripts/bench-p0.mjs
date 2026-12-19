import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { client, isolated, root } from './fixture.mjs';

const baseline = '3edc3baa9574210a2ac69cada96d3afa049c8f46';
const before = execFileSync('git', ['show', baseline + ':client.js'], { cwd: root, encoding: 'utf8' });

await isolated(async page => {
  await client(page, before);
  await page.evaluate(() => { window.base = ui; });
  await client(page);
  console.log('Chromium', page.context().browser().version(), 'React 18.3.1 production / baseline', baseline);
  const result = await page.evaluate(async () => {
    const list = Array.from({ length: 600 }, (_, i) => ({
      name: 'addon-' + (i * 317 % 601), enabled: i % 3 === 0,
      meta: { title: '插件 ' + (i * 317 % 601), description: 'Group ' + i % 10 },
      version: '1.2.3', installTarget: { spec: 'github:example/a' + i, version: '1.2.3' },
    }));
    manager.listBundles = () => ({ ok: true, value: list });
    const history = Array.from({ length: 30 }, (_, i) => ({
      name: 'pkg' + i, title: 'Pkg ' + i, version: '1.2.3', at: i,
      spec: ['github:example/pkg' + i, 'file:/tmp/mock/pkg' + i, 'pkg' + i + '@1.2.3'][i % 3],
    }));
    localStorage.setItem('dsh.plugins-folders.uninstalled.v1', JSON.stringify(history));
    const start = () => performance.now();
    const layout = () => document.body.offsetHeight;
    // The mock retains submitted arguments so both sides must materialize options.
    const rpc = { installBundle(spec, options) { this.last = options; return spec.length; } };
    let checksum = 0;
    async function sample(lib) {
      lib.reset();
      let t = start();
      for (let i = 0; i < 800; i++) checksum += (await lib.fromRemote()).items.length;
      const scan = (start() - t) / 800;
      await lib.fetchRemoteDedup(true);
      const records = lib.readRecords();
      t = start();
      for (let i = 0; i < 200000; i++) {
        checksum += lib.lookup(records[i % records.length], rpc);
      }
      if (lib === ui && rpc.last.expected?.version !== "1.2.3") throw new Error("missing pin");
      const lookup = (start() - t) / 200000;
      let render = 0, search = 0;
      for (let i = 0; i < 4; i++) {
        unmount();
        layout();
        lib.resetRecords(); // include cold history parsing and validation in first layout
        t = start();
        mount(lib.FoldersPanel, { motionMode: 'reduce' });
        checksum += layout();
        render += start() - t;
        if (document.querySelectorAll('.pf-switch').length !== 10) throw new Error('first frame row budget');
        t = start();
        for (const query of ['group 2', 'addon-51', 'group 7', '']) {
          ReactDOM.flushSync(() => panel.setQuery(query));
          checksum += layout();
        }
        search += start() - t;
      }
      unmount();
      return { scan, render: render / 4, search: search / 16, lookup };
    }
    const runs = [[], []];
    for (let i = 0; i < 26; i++) {
      for (const index of i % 2 ? [1, 0] : [0, 1]) {
        const metrics = await sample([base, ui][index]);
        if (i >= 5) runs[index].push(metrics);
      }
    }
    if (!checksum) throw new Error('no work');
    return runs;
  });
  console.log('600 bundles / 30 history records / 5 warmups + 21 paired rounds alternating order');
  console.log('metric: median before -> after (p90 before -> after), ms/op');
  const regressions = [];
  for (const key of Object.keys(result[0][0])) {
    const [old, current] = result.map(rows => rows.map(row => row[key]).sort((a,b) => a-b));
    const fmt = n => n.toFixed(key === 'lookup' ? 7 : 4);
    console.log(key, fmt(old[10]), '->', fmt(current[10]), '(' + fmt(old[18]), '->', fmt(current[18]) + ')');
    assert.ok(current[10] > 0);
    if (current[10] > old[10]) regressions.push(key);
  }
  assert.deepEqual(regressions, [], 'median performance regressions');
  console.log('PASS 4 benchmarks, 0 failed, 0 skipped');
});
