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

import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

const RESTART_PATH = '/plugins-folders/restart';
const PING_PATH = '/plugins-folders/ping';
const SESSIONS_PATH = '/plugins-folders/sessions';
const QUIT_TIMEOUT = 15000;
// A plugin reload can rotate this identifier without replacing the process.
// The client must also see a different PID before accepting a restart.
const bootId = randomUUID();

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

// Only Electron's packaged main process can request its own graceful exit.
// Never infer ownership from a window, an executable name or a caller-supplied PID.
function currentApp() {
  try {
    if (process.platform !== 'win32' || process.type !== 'browser' || !process.versions.electron) return null;
    const { app } = createRequire(import.meta.url)('electron');
    if (!app.isPackaged || !app.isReady() || app.getPath('exe') !== process.execPath ||
        !/[\\/]DeepSeek Harness\.exe$/i.test(process.execPath) ||
        !app.getAppMetrics().some(m => m.type === 'Browser' && m.pid === process.pid) ||
        typeof app.once !== 'function' || typeof app.removeListener !== 'function' ||
        typeof app.quit !== 'function' || typeof app.relaunch !== 'function') return null;
    return app;
  } catch {
    return null;
  }
}

// 'quit' follows the cancellable before-quit/window/will-quit handlers.
// Never leave a relaunch scheduled after a veto or a timeout.
function quitCurrentApp(app, release) {
  const deadline = Date.now() + QUIT_TIMEOUT;
  function cancel() {
    clearTimeout(timer);
    app.removeListener('quit', onQuit);
    release();
  }
  function onQuit(event, code) {
    clearTimeout(timer);
    if (code === 0 && Date.now() < deadline) {
      try {
        app.relaunch();
      } catch {
        // The application is already quitting. It can still be opened manually.
      }
    }
  }
  const timer = setTimeout(cancel, QUIT_TIMEOUT);
  try {
    app.once('quit', onQuit);
    app.quit();
  } catch {
    cancel();
    throw new Error('manual restart required');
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
    if (!Array.isArray(live)) throw new Error('invalid agent list');
  } catch (error) {
    return { ok: false, error: describeError(error), sessions: [], counts: null };
  }

  for (const agent of live) {
    if (!agent || typeof agent.id !== 'string' || !agent.id) {
      return { ok: false, error: 'invalid agent', sessions: [], counts: null };
    }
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
      status: typeof agent.status === 'string' && agent.status ? agent.status : 'unknown',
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
    idle: sessions.filter((item) => item.status === 'idle').length,
    other: sessions.filter((item) => !['running', 'idle'].includes(item.status)).length,
    main: sessions.filter((item) => item.kind === 'main').length,
    sub: sessions.filter((item) => item.kind === 'sub').length,
  };
  return { ok: true, at: Date.now(), bootId, pid: process.pid, platform: process.platform, counts, sessions };
}

// One active exit per loaded host module, even across route registrations.
let restarting = false;

function restartHandlers(ctx) {
  const tickets = new Map();
  function inventory() {
    try {
      return collectOpenSessions(ctx);
    } catch {
      return { ok: false };
    }
  }
  function ping(res) {
    const ready = !restarting && !!currentApp() && inventory().ok === true;
    sendJson(res, 200, { ok: true, bootId, pid: process.pid, ready, at: Date.now() });
  }
  function preview(res) {
    const snapshot = inventory();
    if (!snapshot.ok) return sendJson(res, 503, { ok: false, error: 'inventory' });
    if (!restarting && snapshot.counts.total === snapshot.counts.idle && currentApp()) {
      const token = randomUUID();
      if (tickets.size >= 32) tickets.delete(tickets.keys().next().value);
      tickets.set(token, { expires: Date.now() + 60000, sessions: JSON.stringify(snapshot.sessions) });
      snapshot.confirmation = token;
    }
    sendJson(res, 200, snapshot);
  }
  function submit(req, res) {
    const reject = (error, status = 409) => sendJson(res, status, { ok: false, error });
    if (restarting) return reject('busy');
    const token = req.headers?.['x-folders-confirm'];
    const ticket = tickets.get(token);
    if (!ticket) return reject('review');
    tickets.delete(token);
    restarting = true;
    const release = () => { restarting = false; };
    try {
      const app = currentApp();
      const snapshot = inventory();
      if (!snapshot.ok) {
        release();
        return reject('inventory', 503);
      }
      if (!app || Date.now() >= ticket.expires || snapshot.counts.total !== snapshot.counts.idle ||
          JSON.stringify(snapshot.sessions) !== ticket.sessions) {
        release();
        return reject('review');
      }
      tickets.clear();
      quitCurrentApp(app, release);
      sendJson(res, 202, { ok: true, bootId, pid: process.pid });
    } catch {
      release();
      reject('manual', 503);
    }
  }
  return { ping, preview, submit };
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

      try {
        if (webServer && typeof webServer.tapIndex === 'function') {
          scope.effect(
            () => webServer.tapIndex((html) => injectSnapshot(html, state.payload)),
            'plugins-folders: index snapshot'
          );
        }
      } catch (error) {
        /* Optional host integration unavailable. */
      }

      // 一键重启：三条同源路由。各自 try，一条失败不影响其余。
      const disposers = [];
      const restart = restartHandlers(ctx);

      const routes = [
        {
          path: PING_PATH,
          handler: (req, res, peer) => {
            if (!checkRouteAdmission(scope, req, res, peer)) return;
            req.resume();
            restart.ping(res);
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
            restart.preview(res);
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
            restart.submit(req, res);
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
          /* Optional host integration unavailable. */
        }
      }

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
  } catch (error) {
    /* Optional host integration unavailable. */
  }
}
