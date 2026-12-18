/**
 * Host half of the plugins-folders bundle.
 *
 * The grouping UI lives in the browser, but the inventory of installed bundles does not
 * always reach a third-party Client module (a non-host consumer can be refused by the
 * Client Remote namespace). So this half takes snapshots of the bundle inventory through
 * the Host service and embeds the latest one into the served index HTML as
 * `window.__DSH_PLUGINS_FOLDERS__`. The Client prefers the live Remote call and falls
 * back to this snapshot.
 *
 * Every step is defensive: the plugin exists to add one tab, so a missing service or a
 * failing inventory read must never keep the Host row from activating.
 */

import { spawn } from 'node:child_process';
import { appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 一键重启的本地路由（同源，只在 127.0.0.1 的 GUI 上可达）。 */
const RESTART_PATH = '/plugins-folders/restart';
const PING_PATH = '/plugins-folders/ping';
/** 重启前的对话盘点：界面上先列清单，主人点确认才真的重启。 */
const SESSIONS_PATH = '/plugins-folders/sessions';
/** 默认留 300ms：足够本地回环 202 响应送达浏览器、界面切到“重启中”。 */
const RESTART_DELAY_MS = 300;
/** 打包目录里随包分发的重启脚本。 */
const RESTART_SCRIPT = fileURLToPath(new URL('./restart.ps1', import.meta.url));
/** 找不到进程可执行文件时的兜底（本机安装位置）。 */
const FALLBACK_EXE = 'D:\\Users\\YF\\AppData\\Local\\Programs\\DeepSeek Harness\\DeepSeek Harness.exe';

/** @param {unknown[]} bundles */
function summarize(bundles) {
  const list = Array.isArray(bundles) ? bundles : [];
  const packages = [];
  for (const bundle of list) {
    if (!bundle || typeof bundle.name !== 'string') continue;
    if (bundle.installed === false) continue;
    const rows = Array.isArray(bundle.rows) ? bundle.rows : [];
    let enabled = bundle.enabled === true;
    if (!enabled) {
      for (const row of rows) {
        if (row && row.enabled === true) {
          enabled = true;
          break;
        }
      }
    }
    packages.push({
      name: bundle.name,
      meta: {
        title: bundle.meta && bundle.meta.title !== undefined ? bundle.meta.title : undefined,
        description:
          bundle.meta && bundle.meta.description !== undefined
            ? bundle.meta.description
            : typeof bundle.description === 'string'
              ? bundle.description
              : undefined,
        icon: bundle.meta && typeof bundle.meta.icon === 'string' ? bundle.meta.icon : undefined,
      },
      version: typeof bundle.version === 'string' ? bundle.version : '',
      enabled,
    });
  }
  packages.sort((left, right) => {
    const a = String(typeof left.meta.title === 'string' ? left.meta.title : left.name);
    const b = String(typeof right.meta.title === 'string' ? right.meta.title : right.name);
    return a.localeCompare(b);
  });
  return packages;
}

function injectSnapshot(html, payload) {
  if (!payload || typeof html !== 'string') return html;
  const json = JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
  const tag = `<script>window.__DSH_PLUGINS_FOLDERS__=${json};</script>`;
  const at = html.lastIndexOf('</head>');
  return at >= 0 ? html.slice(0, at) + tag + html.slice(at) : tag + html;
}

// ── 一键重启的宿主侧 ────────────────────────────────────────────────
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  try {
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'content-length': Buffer.byteLength(body),
    });
    res.end(body);
  } catch (error) {
    /* 客户端已经断开 */
  }
}

/**
 * 宿主插件跑在 Harness 自己的进程里，`process.execPath` 就是 Harness 的可执行文件。
 * 在纯 `node` 下跑（web profile）时它指向 node.exe，那种情况用本机兜底路径。
 */
function resolveLauncherExe() {
  const current = typeof process.execPath === 'string' ? process.execPath : '';
  if (current && !/[\\/]node(\.exe)?$/i.test(current) && existsSync(current)) return current;
  return existsSync(FALLBACK_EXE) ? FALLBACK_EXE : '';
}

/** 拉起子进程时的诊断日志（排查“点了没反应”用），写在临时目录。 */
export function spawnLogPath() {
  return join(process.env.TEMP || process.env.TMP || '.', 'dsh-plugins-folders-spawn.log');
}

/** @param {string} message */
function spawnLog(message) {
  try {
    appendFileSync(spawnLogPath(), `${new Date().toISOString()} ${message}\n`);
  } catch {
    /* 诊断日志写不进去不影响重启 */
  }
}

/** 起一个脱离当前进程的 PowerShell，由它稍后关掉 Harness 再重新拉起。 */
function armRestart(delayMs) {
  if (!existsSync(RESTART_SCRIPT)) throw new Error(`缺少重启脚本：${RESTART_SCRIPT}`);
  const exe = resolveLauncherExe();
  const args = [
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    RESTART_SCRIPT,
    '-DelayMs',
    String(delayMs),
  ];
  if (exe) args.push('-Exe', exe);
  // 实测（Windows + Electron 主进程里 spawn）：
  //  1) `detached: true` 会让 powershell 立刻退出，脚本第一行都不执行；
  //  2) `stdio: 'ignore'`（NUL 句柄、没有控制台）同样起不来；
  //  3) 直接 spawn powershell 虽然能跑，但 Harness 一退出它也跟着没了。
  // 可行组合：让 `cmd /c start /min` 另起一个自带控制台的 powershell，cmd 立刻退出，
  // 于是这个 powershell 与 Harness 没有依赖关系，Harness 关掉后它照样把新实例拉起来。
  const child = spawn('cmd.exe', ['/c', 'start', '', '/min', 'powershell.exe', ...args], {
    cwd: fileURLToPath(new URL('.', import.meta.url)),
    detached: false,
    stdio: 'pipe',
    windowsHide: true,
  });
  spawnLog(`spawn powershell pid=${child.pid} args=${args.join(' ')}`);
  child.on('error', (error) => spawnLog(`spawn error: ${error.message}`));
  child.on('exit', (code, signal) => spawnLog(`child exit code=${code} signal=${signal}`));
  if (child.stdout) child.stdout.on('data', (chunk) => spawnLog(`out: ${String(chunk).slice(0, 300)}`));
  if (child.stderr) child.stderr.on('data', (chunk) => spawnLog(`err: ${String(chunk).slice(0, 300)}`));
  child.unref();
  if (typeof child.stdout?.unref === 'function') child.stdout.unref();
  if (typeof child.stderr?.unref === 'function') child.stderr.unref();
  return { pid: child.pid, exe, script: RESTART_SCRIPT };
}

function readDelayMs(rawUrl) {
  try {
    const query = new URL(String(rawUrl || ''), 'http://127.0.0.1').searchParams;
    const msRaw = query.get('delayMs');
    if (msRaw !== null && msRaw !== '') {
      const ms = Number(msRaw);
      if (Number.isFinite(ms)) return Math.min(30000, Math.max(0, Math.round(ms)));
    }
    const secRaw = query.get('delay');
    if (secRaw !== null && secRaw !== '') {
      const sec = Number(secRaw);
      if (Number.isFinite(sec)) return Math.min(30000, Math.max(0, Math.round(sec * 1000)));
    }
    return RESTART_DELAY_MS;
  } catch (error) {
    return RESTART_DELAY_MS;
  }
}

function describeError(error) {
  return String((error && error.message) || error || 'unknown');
}

/**
 * 盘点这个 Host 进程里所有还活着的对话。
 *
 * 数据源是 `agents` 注册表（活着的 agent 就是活着的会话），标题走 `sessionTitle`
 * 服务的日志折叠。子对话靠 `session.header.origin === 'subagent'` 认，父会话 id 在
 * `header.parentSession`。任何一步拿不到都降级成空字段，不让盘点本身把路由搞挂。
 *
 * @param {any} ctx
 */
export function collectOpenSessions(ctx) {
  const sessions = [];
  let agents = null;
  try {
    agents = ctx.get('agents');
  } catch (error) {
    return { ok: false, error: describeError(error), sessions: [], counts: null };
  }
  if (!agents || typeof agents.list !== 'function') {
    return { ok: false, error: 'agents service unavailable', sessions: [], counts: null };
  }

  let titles = null;
  try {
    titles = ctx.get('sessionTitle');
  } catch (error) {
    titles = null;
  }

  let live = [];
  try {
    live = agents.list();
  } catch (error) {
    return { ok: false, error: describeError(error), sessions: [], counts: null };
  }

  for (const agent of live) {
    if (!agent || typeof agent.id !== 'string') continue;
    const session = agent.session;
    const header = (session && session.header) || {};
    let title = '';
    try {
      const snapshot = titles && typeof titles.get === 'function' ? titles.get(session) : undefined;
      if (snapshot && typeof snapshot.title === 'string') title = snapshot.title;
    } catch (error) {
      title = '';
    }
    sessions.push({
      id: agent.id,
      title,
      status: agent.status === 'running' ? 'running' : 'idle',
      kind: header.origin === 'subagent' ? 'sub' : 'main',
      parent: typeof header.parentSession === 'string' ? header.parentSession : null,
      depth: Number.isInteger(header.delegationDepth) ? header.delegationDepth : 0,
      cwd: typeof header.cwd === 'string' ? header.cwd : null,
    });
  }

  const rank = (item) => (item.status === 'running' ? 0 : 1);
  sessions.sort((left, right) => {
    if (rank(left) !== rank(right)) return rank(left) - rank(right);
    if (left.kind !== right.kind) return left.kind === 'main' ? -1 : 1;
    return String(left.title || left.id).localeCompare(String(right.title || right.id));
  });

  const counts = {
    total: sessions.length,
    running: sessions.filter((item) => item.status === 'running').length,
    idle: sessions.filter((item) => item.status !== 'running').length,
    main: sessions.filter((item) => item.kind === 'main').length,
    sub: sessions.filter((item) => item.kind === 'sub').length,
  };
  return { ok: true, at: Date.now(), pid: process.pid, counts, sessions };
}

function checkRouteAdmission(ctx, req, res, peer) {
  // DSH 0.3+: WebServer enforces `auth: 'required'` via `webserver/authorize`
  // and passes the admitted Peer directly as the 3rd handler argument.
  if (peer !== undefined && peer !== null) {
    if (!peer.principal || peer.principal.kind !== 'owner') {
      req.resume();
      sendJson(res, 403, { ok: false, error: 'owner access required' });
      return false;
    }
    return true;
  }
  // DSH 0.2.x fallback: invoke Host connection admission hooks directly.
  let connection = null;
  try {
    connection = ctx.get('connection');
  } catch {
    connection = null;
  }
  if (connection && typeof connection.requestRejection === 'function') {
    const rejection = connection.requestRejection(req);
    if (rejection) {
      const status =
        typeof rejection === 'number'
          ? rejection
          : typeof rejection.status === 'number'
            ? rejection.status
            : 403;
      req.resume();
      sendJson(res, status, { ok: false, error: 'forbidden' });
      return false;
    }
    return true;
  }
  if (connection && typeof connection.admit === 'function') {
    const decision = connection.admit(req);
    if (decision === true) return true;
    if (decision && typeof decision === 'object') {
      if (typeof decision.rejection === 'number') {
        req.resume();
        sendJson(res, decision.rejection, { ok: false, error: 'forbidden' });
        return false;
      }
      if (decision.ok === false || (typeof decision.status === 'number' && decision.status >= 400)) {
        req.resume();
        sendJson(res, typeof decision.status === 'number' ? decision.status : 403, {
          ok: false,
          error: 'forbidden',
        });
        return false;
      }
      if (decision.ok === true || decision.peer !== undefined || decision.principal !== undefined) {
        return true;
      }
    }
    const status = typeof decision === 'number' && decision >= 400 ? decision : 403;
    req.resume();
    sendJson(res, status, { ok: false, error: 'forbidden' });
    return false;
  }
  // Fail closed when neither WebServer peer admission nor connection hooks exist.
  req.resume();
  sendJson(res, 403, { ok: false, error: 'route admission unavailable' });
  return false;
}

/**
 * @param {any} ctx
 */
export function apply(ctx) {
  const state = { payload: null };

  // 诊断：宿主这半边到底有没有起来、webServer 在不在、路由注册成没成。
  try {
    const ws = ctx.get('webServer');
    const origin = ws && typeof ws.getOrigin === 'function' ? String(ws.getOrigin()) : '(no getOrigin)';
    spawnLog(
      `host-apply pid=${process.pid} webServer=${ws ? typeof ws : 'missing'} canRegister=${
        ws && typeof ws.register === 'function'
      } origin=${origin}`
    );
  } catch (error) {
    spawnLog(`host-apply probe failed: ${String((error && error.message) || error)}`);
  }

  const refresh = () => {
    const manager = ctx.get('pluginManager');
    if (!manager || typeof manager.listBundles !== 'function') return;
    Promise.resolve()
      .then(() => manager.listBundles({}))
      .then((bundles) => {
        state.payload = { at: Date.now(), packages: summarize(bundles) };
      })
      .catch((error) => {
        state.payload = {
          at: Date.now(),
          packages: [],
          error: String((error && error.message) || error || 'listBundles failed'),
        };
      });
  };

  try {
    refresh();
  } catch (error) {
    /* 清单读不到不影响页签本身 */
  }

  try {
    ctx.effect(() => ctx.on('plugin-manager/changed', refresh), 'plugins-folders: refresh on change');
  } catch (error) {
    /* 事件名在未来版本可能不同 */
  }

  // webServer 可能在插件 apply 之后才就绪。开机那一次就是这样：只 get 一次拿到 undefined，
  // 三条路由全部没注册，界面上点按钮就像没反应。改用 ctx.inject 等服务出现再注册。

  try {
    ctx.inject(['webServer'], (scope) => {
      const webServer = scope.get('webServer');
      spawnLog(`host-inject webServer ready pid=${process.pid}`);

      try {
        if (webServer && typeof webServer.tapIndex === 'function') {
          scope.effect(
            () => webServer.tapIndex((html) => injectSnapshot(html, state.payload)),
            'plugins-folders: index snapshot'
          );
        }
      } catch (error) {
        spawnLog(`host-inject index tap threw: ${describeError(error)}`);
      }

      // 一键重启：三条同源路由。各自 try，一条失败不影响其余。
      const disposers = [];

      const routes = [
        {
          path: PING_PATH,
          handler: (req, res, peer) => {
            if (!checkRouteAdmission(scope, req, res, peer)) return;
            req.resume();
            sendJson(res, 200, { ok: true, pid: process.pid, at: Date.now() });
          },
        },
        {
          path: SESSIONS_PATH,
          handler: (req, res, peer) => {
            if (!checkRouteAdmission(scope, req, res, peer)) return;
            req.resume();
            if (req.method !== 'GET') {
              res.setHeader('allow', 'GET');
              sendJson(res, 405, { ok: false, error: 'method not allowed' });
              return;
            }
            let snapshot;
            try {
              snapshot = collectOpenSessions(ctx);
            } catch (error) {
              snapshot = { ok: false, error: describeError(error), sessions: [], counts: null };
            }
            sendJson(res, snapshot.ok ? 200 : 503, snapshot);
          },
        },
        {
          path: RESTART_PATH,
          handler: (req, res, peer) => {
            if (!checkRouteAdmission(scope, req, res, peer)) return;
            req.resume();
            if (req.method !== 'POST') {
              res.setHeader('allow', 'POST');
              sendJson(res, 405, { ok: false, error: 'method not allowed' });
              return;
            }
            const delayMs = readDelayMs(req.url);
            let armed = null;
            try {
              armed = armRestart(delayMs);
            } catch (error) {
              sendJson(res, 500, {
                ok: false,
                error: String((error && error.message) || error || 'restart failed'),
              });
              return;
            }
            sendJson(res, 202, {
              ok: true,
              delay: Math.round((delayMs / 1000) * 100) / 100,
              delayMs,
              pid: process.pid,
              launcher: armed.pid,
              exe: armed.exe || null,
            });
          },
        },
      ];

      for (const route of routes) {
        try {
          disposers.push(
            webServer.register({
              kind: 'exact',
              path: route.path,
              auth: 'required',
              handler: route.handler,
            })
          );
        } catch (error) {
          spawnLog(`host-inject register ${route.path} threw: ${describeError(error)}`);
        }
      }
      spawnLog(`host-inject routes registered count=${disposers.length}`);

      scope.effect(
        () => () => {
          for (const dispose of disposers) {
            try {
              dispose();
            } catch (error) {
              /* 卸载阶段路由可能已经没了 */
            }
          }
        },
        'plugins-folders: restart routes'
      );
    });
    spawnLog('host-apply webServer inject scheduled');
  } catch (error) {
    spawnLog(`host-apply inject threw: ${describeError(error)}`);
  }
}
