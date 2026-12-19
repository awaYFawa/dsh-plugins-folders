/**
 * @YFawa/dsh-plugins-folders — 浏览器半边（client bundle）
 *
 * 右下角浮动按钮 → 右侧抽屉：用文件夹给已安装插件分类，并直接管理它们的开关。
 *
 * 能力：
 *   - 新建 / 重命名 / 删除文件夹；把插件移入文件夹或移回「未分类」
 *   - 每行自带开关（remote.pluginManager.setBundleEnabled），单条即时启停
 *   - 分组标题带整组开关：全开 → 一键全关，否则一键全开
 *   - 每行复选框 + 批量操作条：批量启用 / 批量停用 / 批量移动到文件夹
 *   - 已启用的插件排在前面；行内显示头像、简介、版本与状态
 *
 * 写操作一律串行执行，随即重新拉取清单；`application` 不是 `applied` 的结果
 * 会作为提示显示（例如需要重启）。
 */
window.__ModuleLoader__.load({
  id: "@YFawa/dsh-plugins-folders",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;

    var React = require("react");
    var h = React.createElement;
    var useState = React.useState;
    var useEffect = React.useEffect;
    var useMemo = React.useMemo;
    var useCallback = React.useCallback;
    var useRef = React.useRef;
    var useLayoutEffect = React.useLayoutEffect;

    var STORAGE_KEY = "dsh.plugins-folders.v1";
    var RECORD_KEY = "dsh.plugins-folders.uninstalled.v1";
    var MOTION_KEY = "dsh.plugins-folders.motion.v1";
    var SELF = "@YFawa/dsh-plugins-folders";

    function readMotionMode() {
      try {
        return window.localStorage.getItem(MOTION_KEY) === "reduce" ? "reduce" : "full";
      } catch (e) {
        return "full";
      }
    }

    function isReducedMotion(mode) {
      if (mode === "reduce") return true;
      try {
        return document.documentElement && document.documentElement.classList.contains("uim-rm");
      } catch (e) {
        return false;
      }
    }

    // ── 文案 ──────────────────────────────────────────────────────────
    var DICT = {
      zh: {
        launcher: "插件分组",
        title: "插件分组",
        intro: "已启用的插件排在前面。开关直接作用于真实插件，分组只影响本页展示。",
        close: "关闭",
        newFolder: "新建文件夹",
        folderNamePlaceholder: "例如：界面增强",
        create: "创建",
        save: "保存",
        cancel: "取消",
        rename: "重命名",
        remove: "删除",
        confirmRemove: "确认删除",
        unclassified: "未分类",
        moveTo: "所在分组",
        moveManyTo: "移动到…",
        open: "打开",
        empty: "还没有已安装的插件。",
        emptyFolder: "这个文件夹还是空的。",
        loading: "正在读取插件列表…",
        failed: "读取插件列表失败：",
        retry: "重试",
        count: "个插件",
        enabled: "已启用",
        disabled: "已停用",
        enable: "启用",
        disable: "停用",
        crashed: "分组面板渲染出错：",
        expand: "展开",
        collapse: "收起",
        noFolderYet: "还没有文件夹",
        selectAll: "全选",
        clearSelection: "清空",
        selected: "已选",
        items: "项",
        groupOn: "整组启用",
        groupOff: "整组停用",
        staleScan: "无法刷新插件列表，当前快照仅供查看。",
        readOnly: "这个插件由上级配置接管，页面不能改它的开关",
        busy: "处理中…",
        done: "完成",
        restartHint: "改动已保存，需要重启 Harness 才生效",
        confirmAsk: "即将对",
        confirmYes: "确认执行",
        undoToggle: "已切换开关",
        undoMove: "已移动分组",
        undo: "撤销",
        undoDone: "已撤销",
        uninstall: "卸载插件",
        uninstallAsk: "即将卸载",
        uninstallHint: "卸载后无法从这里撤销",
        cannotUninstall: "不能卸载分组插件自己",
        manageRow: "右键可管理这个插件",
        searchPlaceholder: "搜索插件名称或简介",
        clearSearch: "清空搜索",
        noMatch: "没有匹配的插件",
        uninstalled: "已卸载",
        reinstall: "重新安装",
        removeRecord: "移除记录",
        reinstallHint: "按卸载前的安装地址重新安装",
        uninstallRecorded: "已记入卸载记录",
        chooseSource: "缺少可靠来源或版本，请在插件页重新选择安装来源。",
        historyError: "无法保存卸载记录，请检查浏览器存储。",
        refreshBeforeRemove: "卸载未确认，请检查清单和浏览器存储后重试 · ",
        installUnverified: "安装失败或包名、版本未核实，已保留记录。",

        restart: "重启 Harness",
        restartOther: "其他状态",
        restartManual: "无法确认自动重启。请等待任务完成并保存所有窗口的工作，手动正常退出当前实例，确认退出后重新打开。",
        restartReview: "盘点已变化或确认已失效，请重新盘点。",
        restartLocked: "已有重启请求，请等待结果。",
        restartBusy: "正在重启…",
        restartWaiting: "等 Harness 起来后自动刷新",
        restartFailed: "未能确认重启",
        restartTimeout: "未检测到就绪的新实例。",
        restartUnsupported: "自动重启仅支持 Windows 桌面版。",
        restartChecking: "先查一下…",
        restartCheckTitle: "重启前先看一眼",
        restartCheckNote: "仅列出当前宿主的会话。请检查所有窗口并保存工作，确认后将再次盘点。",
        restartCheckFailed: "无法盘点会话。",
        restartCheckEmpty: "现在没有活着的对话。",
        restartConfirm: "确认重启",
        restartTotal: "共",
        restartTagMain: "主对话",
        restartTagSub: "子对话",
        restartTagRunning: "运行中",
        restartTagIdle: "闲置",
        motionFull: "流畅动效",
        motionReduce: "减弱动效",
        motionTip: "切换物理弹簧动效 / 减弱动效（不依赖 Windows 窗口动画开关）",
      },
      en: {
        launcher: "Plugin folders",
        title: "Plugin folders",
        intro: "Enabled plugins come first. Switches act on the real plugin; grouping only changes this view.",
        close: "Close",
        newFolder: "New folder",
        folderNamePlaceholder: "e.g. Interface",
        create: "Create",
        save: "Save",
        cancel: "Cancel",
        rename: "Rename",
        remove: "Delete",
        confirmRemove: "Confirm delete",
        unclassified: "Uncategorized",
        moveTo: "Folder",
        moveManyTo: "Move to…",
        open: "Open",
        empty: "No installed plugins yet.",
        emptyFolder: "This folder is still empty.",
        loading: "Reading the plugin list…",
        failed: "Could not read the plugin list: ",
        retry: "Retry",
        count: "plugins",
        enabled: "Enabled",
        disabled: "Disabled",
        enable: "Enable",
        disable: "Disable",
        crashed: "The folders panel failed to render: ",
        expand: "Expand",
        collapse: "Collapse",
        noFolderYet: "No folders yet",
        selectAll: "Select all",
        clearSelection: "Clear",
        selected: "Selected",
        items: "items",
        groupOn: "Enable all",
        groupOff: "Disable all",
        staleScan: "Could not refresh plugins. This snapshot is read-only.",
        readOnly: "A higher configuration layer owns this plugin's switch",
        busy: "Working…",
        done: "Done",
        restartHint: "Saved — restart Harness for this change to take effect",
        confirmAsk: "Apply to",
        confirmYes: "Confirm",
        undoToggle: "Toggled",
        undoMove: "Moved",
        undo: "Undo",
        undoDone: "Undone",
        motionFull: "Motion",
        motionReduce: "Reduced",
        motionTip: "Toggle spring motion / reduced motion",
        uninstall: "Uninstall plugin",
        uninstallAsk: "Uninstall",
        uninstallHint: "Uninstalling cannot be undone here",
        cannotUninstall: "The folders plugin cannot uninstall itself",
        manageRow: "Right-click to manage this plugin",
        searchPlaceholder: "Search plugin name or description",
        clearSearch: "Clear search",
        noMatch: "No matching plugins",
        uninstalled: "Uninstalled",
        reinstall: "Reinstall",
        removeRecord: "Remove entry",
        reinstallHint: "Reinstall from the address recorded at uninstall",
        uninstallRecorded: "Saved to uninstall history",
        chooseSource: "Missing verified source or version. Choose the source again on the Plugins page.",
        historyError: "Could not save uninstall history. Check browser storage.",
        refreshBeforeRemove: "Removal unconfirmed. Check inventory and browser storage, then retry · ",
        installUnverified: "Install failed or package and version unverified. Record kept.",

        restart: "Restart Harness",
        restartOther: "Other",
        restartManual: "Automatic restart unconfirmed. Wait for all tasks and save work in every window. Quit this instance normally and reopen it only after it exits.",
        restartReview: "Sessions changed or confirmation expired. Check again.",
        restartLocked: "A restart is already pending. Wait for it to finish.",
        restartBusy: "Restarting…",
        restartWaiting: "Waiting for Harness, then reloading",
        restartFailed: "Restart unconfirmed",
        restartTimeout: "No new instance was ready in time. ",
        restartUnsupported: "Automatic restart requires the Windows desktop app. ",
        restartChecking: "Checking…",
        restartCheckTitle: "Before restarting",
        restartCheckNote: "Only this host is listed. Check all windows and save your work. Confirmation triggers another check.",
        restartCheckFailed: "Session check failed. ",
        restartCheckEmpty: "No live conversations right now.",
        restartConfirm: "Confirm restart",
        restartTotal: "Total",
        restartTagMain: "Main",
        restartTagSub: "Sub",
        restartTagRunning: "Running",
        restartTagIdle: "Idle",
      },
    };

    var ctxRef = null;

    function currentLang() {
      try {
        var locale = ctxRef && ctxRef.get ? ctxRef.get("locale") : null;
        var snapshot = null;
        if (locale) {
          if (typeof locale.getLocale === "function") snapshot = locale.getLocale();
          else if (typeof locale.getSnapshot === "function") snapshot = locale.getSnapshot();
        }
        var id = snapshot && (snapshot.id || snapshot.localeId || snapshot.locale || snapshot.current);
        if (typeof id === "string") return id.toLowerCase().indexOf("en") === 0 ? "en" : "zh";
      } catch (error) {
        /* 读不到语言就按中文渲染 */
      }
      return "zh";
    }

    function text() {
      return DICT[currentLang()] || DICT.zh;
    }

    // ── 数据：宿主插件清单 ────────────────────────────────────────────
    function shortName(name) {
      var value = String(name || "");
      if (value.charAt(0) === "@") {
        var slash = value.indexOf("/");
        if (slash >= 0) value = value.slice(slash + 1);
      }
      return value.replace(/^dsh-(?:host-|client-)?/, "");
    }

    function localeText(value) {
      if (typeof value === "string") return value;
      if (value && typeof value === "object") {
        var lang = currentLang();
        var keys = lang === "en" ? ["en", "en-US", "zh", "zh-CN"] : ["zh", "zh-CN", "en", "en-US"];
        for (var index = 0; index < keys.length; index += 1) {
          if (typeof value[keys[index]] === "string") return value[keys[index]];
        }
        var names = Object.keys(value);
        for (var position = 0; position < names.length; position += 1) {
          if (typeof value[names[position]] === "string") return value[names[position]];
        }
      }
      return undefined;
    }

    function getManager() {
      try {
        var remote = ctxRef && ctxRef.get ? ctxRef.get("remote") : null;
        return (remote && remote.pluginManager) || null;
      } catch (error) {
        return null;
      }
    }

    var lastDetailNav = { name: "", at: 0 };

    function openPluginDetail(packageName) {
      if (typeof packageName !== "string" || !packageName) return false;
      var now = Date.now();
      if (lastDetailNav.name === packageName && now - lastDetailNav.at < 350) return false;
      try {
        var nav = ctxRef && ctxRef.get ? ctxRef.get("pluginNavigation") : null;
        if (!nav || typeof nav.openBundle !== "function") return false;
        lastDetailNav = { name: packageName, at: now };
        nav.openBundle(packageName);
        return true;
      } catch (error) {
        return false;
      }
    }

    function itemFrom(name, meta, version, enabled, readOnlyReason, installTarget) {
      return {
        name: name,
        title: localeText(meta && meta.title) || shortName(name),
        description: localeText(meta && meta.description) || "",
        icon: typeof (meta && meta.icon) === "string" ? meta.icon : "",
        version: typeof version === "string" ? version : "",
        enabled: enabled === true,
        readOnly: typeof readOnlyReason === "string" && readOnlyReason.length > 0,
        installTarget: installTarget || null,
        readOnlyReason: typeof readOnlyReason === "string" ? readOnlyReason : "",
      };
    }

    function fromInjection() {
      try {
        var payload = window.__DSH_PLUGINS_FOLDERS__;
        if (!payload || !Array.isArray(payload.packages)) return null;
        var items = [];
        for (var index = 0; index < payload.packages.length; index += 1) {
          var entry = payload.packages[index];
          if (!entry || typeof entry.name !== "string") continue;
          items.push(itemFrom(entry.name, entry.meta, entry.version, entry.enabled, "host-snapshot"));
        }
        return items;
      } catch (error) {
        return null;
      }
    }

    async function fromRemote() {
      var manager = getManager();
      if (!manager || typeof manager.listBundles !== "function") {
        throw new Error("remote.pluginManager 不可用");
      }
      // Consume both failures even if one adapter throws synchronously.
      var pluginsCall = typeof manager.listPlugins === "function"
        ? Promise.resolve().then(function () { return manager.listPlugins(); }) : null;
      var bundlesCall = Promise.resolve().then(function () { return manager.listBundles({}); });
      var outcome = await Promise.all([bundlesCall, pluginsCall]);
      var bundles = outcome[0];
      if (!bundles || bundles.ok !== true || !Array.isArray(bundles.value)) {
        var failure = bundles && bundles.error;
        throw new Error((failure && (failure.message || failure.code)) || "宿主没有返回插件列表");
      }
      var live = outcome[1] && outcome[1].ok === true ? outcome[1].value || [] : [];
      var byEntry = {};
      for (var index = 0; index < live.length; index += 1) {
        if (live[index] && typeof live[index].entryId === "string") {
          byEntry[live[index].entryId] = live[index];
        }
      }
      var list = bundles.value;
      var items = new Array(list.length);
      var count = 0;
      for (var position = 0; position < list.length; position += 1) {
        var bundle = list[position];
        if (!bundle || typeof bundle.name !== "string") continue;
        if (bundle.installed === false) continue;
        var rows = bundle.rows;
        var enabled = bundle.enabled === true;
        if (!enabled && Array.isArray(rows)) {
          for (var rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
            var row = rows[rowIndex];
            var entry = row && typeof row.entryId === "string" ? byEntry[row.entryId] : null;
            if ((entry && entry.enabled === true) || (row && row.enabled === true)) {
              enabled = true;
              break;
            }
          }
        }
        var meta = bundle.meta;
        if ((!meta || meta.description === undefined) && typeof bundle.description === "string") {
          meta = { title: meta && meta.title, description: bundle.description, icon: meta && meta.icon };
        }
        items[count++] = itemFrom(bundle.name, meta, bundle.version, enabled, bundle.readOnlyReason, bundle.installTarget);
      }
      items.length = count;
      return { source: "remote", items: items };
    }

    /** DSH 0.3 的远程调用统一返回 { ok, value } / { ok: false, error }。 */
    function unwrapRemote(answer, fallback) {
      if (!answer || typeof answer !== "object" || answer.ok !== true) {
        var failure = answer && typeof answer === "object" ? answer.error : null;
        var message = failure && (failure.message || failure.code);
        throw new Error(message || fallback || "宿主没有返回结果");
      }
      return answer.value;
    }

    /** 把 ChangeResult 的失败/取消变成异常，成功原样返回。 */
    function checkChange(result) {
      if (result && typeof result === "object") {
        if (result.application === "failed" || result.application === "cancelled") {
          var code = result.error && result.error.code;
          throw new Error(result.application + (code ? " · " + code : ""));
        }
      }
      return result;
    }

    // Reserve packages before React commits busy flags. Share the FIFO across remounts.
    var reserved = new Set();
    var writeQueue = Promise.resolve();
    var scanCache = null;
    var inflightRemote = null;
    var requestSeq = 0;
    var CACHE_TTL_MS = 30000;
    var FIRST_FRAME_ROWS = 10;
    var CHUNK_ROWS = 20;

    function scanItemsEqual(a, b) {
      if (a === b) return true;
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
      for (var i = 0; i < a.length; i += 1) {
        var x = a[i];
        var y = b[i];
        if (
          x.name !== y.name ||
          x.enabled !== y.enabled ||
          x.version !== y.version ||
          x.readOnlyReason !== y.readOnlyReason ||
          (x.installTarget !== y.installTarget &&
            JSON.stringify(x.installTarget) !== JSON.stringify(y.installTarget)) ||
          x.title !== y.title ||
          x.icon !== y.icon ||
          x.description !== y.description
        ) {
          return false;
        }
      }
      return true;
    }

    function freshScan() {
      return scanCache && !scanCache.readOnly && !reserved.size &&
        Date.now() - scanCache.at < CACHE_TTL_MS;
    }

    function getInitialScan() {
      if (scanCache) {
        return {
          status: "ready",
          source: scanCache.source,
          items: scanCache.items,
          error: "",
          readOnly: !freshScan(),
        };
      }
      var injected = fromInjection();
      if (injected && injected.length > 0) {
        return { status: "ready", source: "host", items: injected, error: "", readOnly: true };
      }
      return { status: "loading", source: "", items: [], error: "", readOnly: false };
    }

    // A successful inventory overlapping a write may describe the pre-write state.
    // Sample again after the FIFO drains, unless a newer request already owns the cache.
    async function readInventory(seq) {
      while (seq === requestSeq) {
        if (reserved.size) {
          await writeQueue;
          continue;
        }
        var queue = writeQueue;
        var result = await fromRemote();
        if (seq !== requestSeq) return null;
        if (queue !== writeQueue) continue;
        // Keep a snapshot even if a manager reuses and mutates its target objects.
        for (var item of result.items) {
          if (item.installTarget && typeof item.installTarget === "object") {
            item.installTarget = JSON.parse(JSON.stringify(item.installTarget));
          }
        }
        scanCache = { source: result.source, items: result.items, readOnly: false, at: Date.now(), seq: seq };
        return scanCache;
      }
      return null;
    }

    function fetchRemoteDedup(force) {
      if (!force && inflightRemote) return inflightRemote;
      var seq = ++requestSeq;
      inflightRemote = readInventory(seq).catch(function (error) {
        if (seq !== requestSeq) return null;
        if (scanCache) scanCache = assign({}, scanCache, { readOnly: true, seq: seq });
        throw error;
      }).finally(function () {
        if (seq === requestSeq) inflightRemote = null;
      });
      return inflightRemote;
    }

    function prewarmScan() {
      readStore();
      readRecords();
      if (freshScan()) return;
      if (inflightRemote) return;
      var manager = getManager();
      if (!manager || typeof manager.listBundles !== "function") return;
      fetchRemoteDedup(false).catch(function () {
        /* 预热失败静默忽略，打开抽屉时仍会正常兜底 */
      });
    }

    async function collect(force) {
      var request = fetchRemoteDedup(force === true);
      var seq = requestSeq;
      try {
        return await request;
      } catch (error) {
        if (seq !== requestSeq) return null;
        if (scanCache) return scanCache;
        var injected = fromInjection();
        if (injected && injected.length) {
          return { source: "host", items: injected, readOnly: true, seq: seq };
        }
        return { source: "none", items: [], seq: seq, error: String((error && error.message) || error || "unknown") };
      }
    }

    /** 打开/关闭一个 bundle；非 applied 的结果当作失败上报。 */
    function callSetEnabled(name, enabled) {
      var manager = getManager();
      if (!manager || typeof manager.setBundleEnabled !== "function") {
        return Promise.reject(new Error("remote.pluginManager.setBundleEnabled 不可用"));
      }
      return Promise.resolve().then(function () { return manager.setBundleEnabled(name, enabled); }).then(function (answer) {
        var result = checkChange(unwrapRemote(answer, "启用/停用失败"));
        if (!result || result.error || (result.application !== "applied" &&
            result.application !== "restart-required")) throw new Error("Unconfirmed change");
        return result;
      });
    }

    // ── 分组存储 ──────────────────────────────────────────────────────
    var idSeq = 0;

    function newId() {
      idSeq += 1;
      return "f" + Date.now().toString(36) + idSeq.toString(36);
    }

    function normalize(store) {
      var source = store && Array.isArray(store.folders) ? store.folders : [];
      var seenIds = {};
      var folders = [];
      for (var index = 0; index < source.length; index += 1) {
        var folder = source[index];
        if (!folder || typeof folder.name !== "string") continue;
        var id = typeof folder.id === "string" && folder.id ? folder.id : newId();
        if (seenIds[id]) id = newId();
        seenIds[id] = true;
        var items = [];
        var seenItems = {};
        var rawItems = Array.isArray(folder.items) ? folder.items : [];
        for (var itemIndex = 0; itemIndex < rawItems.length; itemIndex += 1) {
          var name = rawItems[itemIndex];
          if (typeof name !== "string" || seenItems[name]) continue;
          seenItems[name] = true;
          items.push(name);
        }
        folders.push({ id: id, name: folder.name, items: items });
      }
      return { version: 1, folders: folders };
    }

    var storeCache = null;

    function readStore() {
      if (storeCache) return storeCache;
      try {
        var raw = window.localStorage.getItem(STORAGE_KEY);
        storeCache = raw ? normalize(JSON.parse(raw)) : { version: 1, folders: [] };
        return storeCache;
      } catch (error) {
        return { version: 1, folders: [] };
      }
    }

    function writeStore(store) {
      storeCache = store;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      } catch (error) {
        /* 隐私模式等场景写入失败时，本次会话仍然可用 */
      }
    }

    // ── 卸载记录 ──────────────────────────────────────────────────────
    // Only the uninstall path needs provenance. Fetch it fresh, never from a UI snapshot.
    var PACKAGE = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/i;
    var VERSION = /^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/;

    function cleanURL(raw) {
      try {
        var url = new URL(raw);
        if (!/^(?:https?|git|git\+(?:https?|ssh)):$/.test(url.protocol) || !url.hostname) return "";
        if (url.protocol !== "git+ssh:" || url.username !== "git") url.username = "";
        url.password = "";
        url.search = "";
        if (url.hash && !/^#[\w./+~-]+(?:&path:[\w./~-]+)?$/.test(url.hash)) return "";
        return url.href;
      } catch (error) {
        return "";
      }
    }

    function installSource(name, version, raw, registry) {
      if (typeof raw !== "string" || !raw || typeof version !== "string" ||
          !PACKAGE.test(name) || !VERSION.test(version) ||
          /[\x00-\x1f]/.test(raw) || raw !== raw.trim()) return null;
      if (/^(?:file|link):(?:[a-z]:[\\/]|\/(?!\/)|\/\/\/|\\\\)/i.test(raw)) {
        return /[?]|^file:\/\/[^/]*@/i.test(raw) ? null : { kind: "local", spec: raw };
      }
      if (raw.startsWith(name + "@")) {
        var range = raw.slice(name.length + 1);
        var alias = /^(npm:(?:@[\w.-]+\/)?[\w.-]+@)/.exec(range);
        if (alias) range = range.slice(alias[1].length);
        if (!/^[\w*~^<>=+.| -]+$/.test(range) || (VERSION.test(range) && range !== version)) return null;
        var endpoint = registry ? cleanURL(registry) : "";
        if (registry && (!/^https?:\/\//.test(endpoint) || endpoint.includes("#"))) return null;
        return { kind: "registry", spec: raw, registry: endpoint, pinned: name + "@" + (alias ? alias[1] : "") + version };
      }
      var spec = raw.replace(/\?[^#]*/, "");
      if (/^(?:(?:github|gitlab|bitbucket):[\w.-]+\/|git@[\w.-]+:)[\w./-]+(?:#[\w./+~-]+(?:&path:[\w./~-]+)?)?$/.test(spec)) {
        return { kind: "git", spec: spec };
      }
      spec = cleanURL(raw);
      if (!spec || !/^\/[^/]+\/.+/.test(new URL(spec).pathname)) return null;
      return { kind: /\.(?:tgz|tar\.gz)(?:#|$)/.test(spec) ? "tarball" : "git", spec: spec };
    }

    function historyEntry(bundle, item) {
      var target = bundle.installTarget || {};
      var version = bundle.version || (!bundle.source && target.version);
      var raw = bundle.source || target.spec;
      if (!bundle.source && target.version && target.version !== version) raw = "";
      if (!bundle.source && raw === bundle.name && target.version === version) raw += "@" + version;
      var source = installSource(bundle.name, version, raw, bundle.registry || target.registry);
      var record = {
        name: bundle.name,
        title: /:\/\//.test(item.title) ? shortName(bundle.name) : item.title,
        version: typeof version === "string" && VERSION.test(version) ? version : "",
        icon: /^data:image\//.test(item.icon) ? item.icon : "",
        kind: source ? source.kind : "",
        spec: source ? source.spec : "",
        registry: source && source.registry || "",
        at: Date.now(),
      };
      // Derived options live only in memory. Never trust an options object from storage.
      if (source) Object.defineProperty(record, "plan", { value: buildPlan(record, source) });
      return record;
    }

    function buildPlan(record, source) {
      var options = { expected: { name: record.name, version: record.version } };
      if (source.registry) options.registry = source.registry;
      if (source.kind === "registry") options.saveExact = true;
      return { spec: source.pinned || source.spec, options: options };
    }

    async function installRecorded(manager, record, plan) {
      var result = unwrapRemote(await manager.installBundle(plan.spec, plan.options));
      var id = result && (result.installRequestId || result.requestId);
      if (id && !result.application) result = unwrapRemote(await manager.waitForInstall(id));
      var run = result && result.packageResult;
      if (!result || result.error || result.changed !== true ||
          (result.stage !== undefined && result.stage !== "install" && result.stage !== "enable") ||
          (run && (run.exitCode !== 0 || run.unmet || run.timedOut || run.kind || (run.incompatible && run.incompatible.length))) ||
          (result.application !== "applied" && result.application !== "restart-required") ||
          result.bundle !== record.name || result.version !== record.version) {
        throw new Error("Unverified install");
      }
      return result;
    }

    var recordsCache = null;

    function loadRecords() {
      var raw = window.localStorage.getItem(RECORD_KEY);
      if (!raw) return [];
      var list = JSON.parse(raw);
      if (!Array.isArray(list)) throw new Error("Invalid history");
      return list.map(function (entry) {
        if (!entry || typeof entry.name !== "string") throw new Error("Invalid record");
        // v1 used the bare package name when no source was known. Never infer a registry from it.
        var clean = historyEntry({
          name: entry.name, version: entry.version, source: entry.spec, registry: entry.registry,
        }, { title: typeof entry.title === "string" && entry.title || shortName(entry.name), icon: entry.icon });
        clean.at = typeof entry.at === "number" ? entry.at : 0;
        return clean;
      });
    }

    function readRecords() {
      if (recordsCache) return recordsCache;
      try {
        recordsCache = loadRecords();
        if (recordsCache.length && JSON.stringify(recordsCache) !== window.localStorage.getItem(RECORD_KEY)) {
          writeRecords(recordsCache);
        }
        return recordsCache;
      } catch (error) {
        return recordsCache || [];
      }
    }

    function writeRecords(records) {
      window.localStorage.setItem(RECORD_KEY, JSON.stringify(records));
      recordsCache = records;
      return records;
    }

    // ── 样式（注入 document.head）────────────────────────────────────
    var CSS = [
      ".pf-page{position:relative;width:100%;height:100%;min-height:0;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base,transparent);color:var(--dsw-alias-label-primary);overflow:hidden;box-sizing:border-box}",
      ".pf-page *,.pf-page *::before,.pf-page *::after{box-sizing:border-box}",
      ".pf-page-head{display:flex;align-items:center;gap:10px;padding:14px 24px;flex:none;border-bottom:1px solid var(--dsw-alias-border-l1)}",
      ".pf-page-head svg{color:var(--dsw-alias-brand-primary);flex:none}",
      ".pf-page-title{font-size:16px;font-weight:600;flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pf-page-body{flex:1 1 auto;min-height:0;overflow:auto;padding:16px 24px 80px;scrollbar-gutter:stable;overscroll-behavior:contain}",
      ".pf-page-inner{max-width:960px;width:100%;margin:0 auto}",
      "body[data-ds-dark-theme] .pf-page-head{border-bottom:0;box-shadow:inset 0 -1px 0 rgba(255,255,255,.06);background:linear-gradient(180deg,rgba(255,255,255,.02),transparent)}",
      ".pf-icon-btn{appearance:none;border:1px solid transparent;padding:0;background:transparent;color:var(--dsw-alias-label-secondary);border-radius:8px;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none;transition:background-color .16s var(--pf-out),color .16s var(--pf-out)}",
      ".pf-icon-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary)}",
      ".pf-icon-btn:disabled{opacity:.45;cursor:default}",
      ".pf-restart{position:relative;flex:none;margin-left:-4px}",
      ".pf-restart-btn{appearance:none;display:inline-flex;align-items:center;gap:5px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);border-radius:8px;padding:4px 9px;font-size:12px;line-height:1.4;cursor:pointer;white-space:nowrap;transition:background-color .16s var(--pf-out),border-color .16s var(--pf-out),transform .12s var(--pf-out)}",
      ".pf-restart-btn:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);border-color:var(--dsw-alias-brand-primary)}",
      ".pf-restart-btn:active{transform:scale(.97)}",
      ".pf-restart-btn:disabled{opacity:.6;cursor:default}",
      ".pf-restart-btn.is-busy{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}",
      ".pf-restart-pop{position:absolute;right:0;top:calc(100% + 8px);z-index:30;width:244px;display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-1,#fff));box-shadow:0 12px 32px rgba(0,0,0,.28);text-align:left}",
      ".pf-restart-pop-title{font-size:12px;font-weight:600;line-height:1.5;color:var(--dsw-alias-label-primary)}",
      ".pf-restart-pop-note{font-size:11px;line-height:1.6;color:var(--dsw-alias-label-secondary);word-break:break-word}",
      ".pf-restart-pop-actions{display:flex;justify-content:flex-end;gap:6px}",
      ".pf-restart-cancel{appearance:none;border-radius:7px;padding:4px 10px;font-size:12px;line-height:1.4;cursor:pointer;white-space:nowrap}",
      ".pf-restart-cancel{border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary)}",
      ".pf-restart-cancel:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}",
      ".pf-restart-dock{position:absolute;right:16px;bottom:16px;z-index:20;pointer-events:auto;animation:pf-fade-in .24s var(--pf-out)}",
      ".pf-restart-dock .pf-restart-btn{border-radius:999px;padding:9px 15px 9px 12px;font-size:12px;font-weight:500;background:var(--dsw-alias-bg-overlay);box-shadow:0 6px 20px rgba(0,0,0,.18)}",
      ".pf-restart-dock .pf-restart-btn:hover{box-shadow:0 10px 26px rgba(0,0,0,.22)}",
      ".pf-restart-dock .pf-restart-pop{top:auto;right:0;bottom:calc(100% + 10px);width:320px;max-width:calc(100vw - 48px);max-height:calc(100vh - 48px);overflow:auto}",
      ".pf-restart-pop .pf-sess-count{margin-top:2px;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}",
      ".pf-sess-list{list-style:none;margin:0;padding:4px 0 0;display:flex;flex-direction:column;gap:1px;max-height:200px;overflow:auto;overscroll-behavior:contain}",
      ".pf-sess-item{display:flex;align-items:center;gap:6px;padding:4px 2px;border-bottom:.5px solid var(--dsw-alias-border-l2);font-size:11px;line-height:1.4;min-width:0}",
      ".pf-sess-item:last-child{border-bottom:0}",
      ".pf-sess-tag{flex:none;font-size:10px;line-height:1.5;padding:0 4px;border-radius:4px;border:.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}",
      ".pf-sess-tag.is-main{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,transparent)}",
      ".pf-sess-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary)}",
      ".pf-sess-state{flex:none;font-size:10px;line-height:1.5}",
      ".pf-sess-state.is-running{color:var(--dsw-alias-state-success-primary,#22c55e)}",
      // 浅底上的 #22c55e 只有 1.9:1，压暗一档到 5:1 以上
      "body:not([data-ds-dark-theme]) .pf-sess-state.is-running{color:#166534}",
      ".pf-sess-state.is-idle{color:var(--dsw-alias-label-secondary)}",
      ".pf-restart-go{appearance:none;border-radius:7px;padding:4px 10px;font-size:12px;line-height:1.4;cursor:pointer;white-space:nowrap;border:1px solid var(--dsw-alias-brand-primary);background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground,#fff)}",
      ".pf-restart-go:hover{filter:brightness(1.06)}",
      ".pf-restart-warn{color:var(--dsw-alias-state-error-primary,#e5484d)}",
      "body:not([data-ds-dark-theme]) .pf-restart-warn{color:#b91c1c}",
      ".pf-drawer-body{flex:1 1 auto;overflow:auto;padding:12px 14px 74px}",
      ".pf-root{display:flex;flex-direction:column;gap:12px;color:var(--dsw-alias-label-primary);font:inherit}",
      ".pf-head{display:flex;align-items:flex-start;gap:10px;flex-wrap:wrap}",
      ".pf-head-text{display:flex;flex-direction:column;gap:4px;min-width:160px;flex:1 1 180px}",
      ".pf-sub{font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary)}",
      ".pf-root .pf-btn{appearance:none;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);border-radius:8px;padding:5px 11px;font-size:12px;line-height:1.4;cursor:pointer;white-space:nowrap;transition:background-color .16s var(--pf-out),border-color .16s var(--pf-out),transform .12s var(--pf-out)}",
      ".pf-root .pf-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);border-color:var(--dsw-alias-border-l2)}",
      ".pf-root .pf-btn:active{transform:scale(.97)}",
      ".pf-root .pf-btn:disabled{opacity:.45;cursor:default}",
      ".pf-root .pf-btn-primary{appearance:none;border:1px solid var(--dsw-alias-brand-primary);background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground,#fff);border-radius:8px;padding:5px 12px;font-size:12px;line-height:1.4;cursor:pointer;white-space:nowrap;transition:filter .16s var(--pf-out),transform .12s var(--pf-out)}",
      ".pf-root .pf-btn-primary:hover{filter:brightness(1.1)}",
      ".pf-root .pf-btn-primary:active{transform:scale(.97)}",
      ".pf-root .pf-btn-primary:disabled{opacity:.5;cursor:default;filter:none}",
      ".pf-root .pf-btn-danger{appearance:none;border:1px solid var(--dsw-alias-state-error-primary);background:transparent;color:var(--dsw-alias-state-error-primary);border-radius:8px;padding:5px 11px;font-size:12px;line-height:1.4;cursor:pointer;white-space:nowrap;transition:background-color .16s var(--pf-out),transform .12s var(--pf-out)}",
      ".pf-root .pf-btn-danger:hover{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent)}",
      ".pf-root .pf-input{appearance:none;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-radius:8px;padding:5px 9px;font-size:12px;line-height:1.5;outline:none;min-width:0;transition:border-color .16s var(--pf-out),box-shadow .16s var(--pf-out)}",
      ".pf-root .pf-input:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent)}",
      ".pf-topbar{position:sticky;top:-12px;z-index:7;margin:0 -14px;padding:10px 14px 8px;display:flex;flex-direction:column;gap:8px;background:var(--dsw-alias-bg-overlay);box-shadow:0 10px 14px -12px rgba(0,0,0,.4)}",
      ".pf-confirm{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-layer-1));border-radius:10px;animation:pf-fade-in .22s var(--pf-out)}",
      ".pf-confirm-text{font-size:12px;line-height:1.5;flex:1 1 160px}",
      ".pf-undo{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 10px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);border-radius:10px;animation:pf-fade-in .22s var(--pf-out)}",
      ".pf-undo-text{font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary);flex:1 1 140px}",
      ".pf-search{display:flex;align-items:center;gap:6px}",
      ".pf-search-input{flex:1 1 auto;padding:6px 10px;font-size:12px}",
      ".pf-search-input::-webkit-search-cancel-button{display:none}",
      ".pf-batch{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);border-radius:10px;animation:pf-fade-in .22s var(--pf-out)}",
      ".pf-batch-count{font-size:12px;font-weight:600;margin-right:2px}",
      ".pf-notice{font-size:12px;line-height:1.5;color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);border-radius:8px;padding:7px 9px}",
      ".pf-root .pf-card{border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);border-radius:12px;padding:4px 10px 6px;transition:border-color .2s var(--pf-out)}",
      ".pf-root .pf-card:hover{border-color:var(--dsw-alias-border-l2)}",
      ".pf-root .pf-card-head{display:flex;align-items:center;gap:6px;padding:7px 4px;user-select:none;border-radius:8px;transition:background-color .16s var(--pf-out)}",
      ".pf-root .pf-card-head:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}",
      ".pf-caret{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;color:var(--dsw-alias-label-secondary);transition:transform .3s cubic-bezier(.22,1,.36,1);flex:none}",
      ".pf-root .pf-card[data-open='true'] .pf-caret{transform:rotate(90deg)}",
      ".pf-folder{display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-brand-primary);flex:none}",
      ".pf-card-title{font-size:13px;font-weight:600;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pf-count{font-size:11px;color:var(--dsw-alias-label-secondary);flex:none}",
      ".pf-card-body{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows .34s cubic-bezier(.22,1,.36,1),opacity .24s var(--pf-out)}",
      ".pf-root .pf-card[data-open='true'] .pf-card-body{grid-template-rows:1fr;opacity:1}",
      ".pf-card-inner{overflow:hidden;min-height:0;transition:transform .34s cubic-bezier(.22,1,.36,1)}",
      ".pf-root .pf-card[data-open='true'] .pf-card-inner{transform:none}",
      ".pf-root .pf-card[data-open='false'] .pf-card-inner{transform:translateY(-6px)}",
      ".pf-rows{display:flex;flex-direction:column;gap:2px;padding:2px 0 4px}",
      ".pf-row{display:flex;align-items:center;gap:9px;min-width:0;padding:8px 6px;border-radius:10px;background:transparent;content-visibility:auto;contain-intrinsic-size:auto 52px;transition:background-color .18s var(--pf-out)}",
      ".pf-root .pf-row:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}",
      ".pf-check{appearance:none;flex:none;width:16px;height:16px;margin:0;border:0;border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-label-primary) 26%,transparent);cursor:pointer;position:relative;transition:background-color .18s var(--pf-out),box-shadow .18s var(--pf-out),transform .16s var(--pf-spring)}",
      ".pf-check:hover{box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent)}",
      ".pf-check:active{transform:scale(.88)}",
      ".pf-check:checked{background:var(--dsw-alias-brand-primary);box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 1px 4px color-mix(in srgb,var(--dsw-alias-brand-primary) 35%,transparent)}",
      ".pf-check::after{content:'';position:absolute;inset:0;background:no-repeat center/12px 12px url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M2.4 6.2 4.9 8.7 9.6 3.5' fill='none' stroke='%23ffffff' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\");opacity:0;transform:scale(.55);transition:opacity .16s var(--pf-out),transform .24s var(--pf-spring)}",
      ".pf-check:checked::after{opacity:1;transform:scale(1)}",
      "body[data-ds-dark-theme] .pf-check:checked::after{filter:invert(1)}",
      ".pf-art{flex:none;width:36px;height:36px;border:.5px solid var(--dsw-alias-border-l3,var(--dsw-alias-border-l1));border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-bg-layer-2);display:inline-flex;align-items:center;justify-content:center;overflow:hidden;transition:border-color .16s var(--pf-out),box-shadow .18s var(--pf-out),background-color .18s var(--pf-out)}",
      ".pf-root .pf-row:hover .pf-art{border-color:var(--dsw-alias-border-l2)}",
      ".pf-art img{width:28px;height:28px;object-fit:contain;display:block}",
      ".pf-art svg{width:24px;height:24px;display:block;color:var(--dsw-alias-label-secondary)}",
      ".pf-art[data-gen='true']{background:linear-gradient(135deg,var(--pf-g1,#6366f1),var(--pf-g2,#4338ca));border:0;box-shadow:inset 0 1px 0 rgba(255,255,255,.34),inset 0 -1px 0 rgba(0,0,0,.18),0 2px 6px rgba(0,0,0,.16)}",
      ".pf-art[data-gen='true'] svg{width:24px;height:24px;color:#ffffff;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.22));transition:transform .26s var(--pf-spring)}",
      ".pf-root .pf-row:hover .pf-art[data-gen='true'] svg{transform:scale(1.09)}",
      ".pf-root .pf-row:hover .pf-art[data-gen='true']{box-shadow:inset 0 1px 0 rgba(255,255,255,.45),inset 0 -1px 0 rgba(0,0,0,.2),0 4px 10px rgba(0,0,0,.24)}",
      ".pf-art-link{appearance:none;padding:0;font:inherit;cursor:pointer;outline:none}",
      ".pf-art-link:hover{border-color:var(--dsw-alias-brand-primary)}",
      ".pf-art-link:focus-visible{box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 48%,transparent)}",
      ".pf-main{display:flex;flex-direction:column;gap:2px;flex:1 1 auto;min-width:0}",
      ".pf-title-line{display:flex;align-items:center;gap:6px;min-width:0}",
      ".pf-title{font-size:12.5px;font-weight:500;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pf-title-link{appearance:none;border:0;padding:0;margin:0;background:transparent;text-align:left;cursor:pointer;outline:none;max-width:100%;transition:color .14s var(--pf-out)}",
      ".pf-title-link:hover,.pf-title-link:focus-visible{color:var(--dsw-alias-brand-primary);text-decoration:underline;text-underline-offset:2px}",
      ".pf-ver{font-size:10.5px;color:var(--dsw-alias-label-secondary);flex:none}",
      ".pf-desc{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}",
      ".pf-switch{appearance:none;flex:none;width:36px;height:20px;padding:0;border:0;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 24%,transparent);position:relative;cursor:pointer;transition:background-color .2s cubic-bezier(.22,1,.36,1)}",
      ".pf-switch::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-switch-thumb,#fff);box-shadow:0 1px 2px rgba(0,0,0,.25);transition:transform .22s cubic-bezier(.22,1,.36,1)}",
      ".pf-switch[aria-checked='true']{background:var(--dsw-alias-brand-primary)}",
      ".pf-switch[aria-checked='true']::after{transform:translateX(16px)}",
      ".pf-switch:hover{filter:brightness(1.05)}",
      ".pf-switch:disabled{opacity:.45;cursor:default}",
      ".pf-group-check{flex:none;width:20px;height:20px;padding:0;border:0;border-radius:6px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-label-primary) 26%,transparent);color:var(--dsw-alias-label-primary-foreground,#fff);position:relative;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;overflow:hidden;transition:box-shadow .18s var(--pf-out),background-color .2s var(--pf-out),transform .16s var(--pf-spring)}",
      ".pf-group-check:hover{box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent)}",
      ".pf-group-check:active{transform:scale(.88)}",
      ".pf-group-check[data-state='some']{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,transparent);color:var(--dsw-alias-brand-primary)}",
      ".pf-group-check[data-state='all']{background:var(--dsw-alias-brand-primary);box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 2px 8px color-mix(in srgb,var(--dsw-alias-brand-primary) 34%,transparent)}",
      ".pf-group-check:disabled{opacity:.42;cursor:default}",
      ".pf-group-check svg{position:relative;z-index:1;width:100%;height:100%;display:block;pointer-events:none}",
      ".pf-group-check .pf-gc-tick{fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:14;stroke-dashoffset:14;transition:stroke-dashoffset .26s var(--pf-out)}",
      ".pf-group-check[data-state='all'] .pf-gc-tick{stroke-dashoffset:0;transition-delay:.04s}",
      ".pf-group-check .pf-gc-dash{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;opacity:0;transform-origin:center;transform:scaleX(.4);transition:opacity .18s var(--pf-out),transform .24s var(--pf-spring)}",
      ".pf-group-check[data-state='some'] .pf-gc-dash{opacity:1;transform:scaleX(1)}",
      ".pf-root .pf-picker{appearance:none;display:inline-flex;align-items:center;gap:5px;justify-content:space-between;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border-radius:8px;padding:4px 7px;font-size:11px;line-height:1.5;max-width:104px;cursor:pointer;outline:none;transition:background-color .16s var(--pf-out),border-color .16s var(--pf-out)}",
      ".pf-root .pf-picker:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);border-color:var(--dsw-alias-border-l2)}",
      ".pf-root .pf-picker[data-open='true']{border-color:var(--dsw-alias-brand-primary)}",
      ".pf-picker-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pf-picker-caret{display:inline-flex;align-items:center;justify-content:center;width:12px;height:12px;color:var(--dsw-alias-label-secondary);flex:none;transition:transform .18s var(--pf-out)}",
      ".pf-root .pf-picker[data-open='true'][data-placement='up'] .pf-picker-caret{transform:rotate(180deg)}",
      ".pf-root .pf-picker[data-open='true'][data-placement='down'] .pf-picker-caret{transform:rotate(0deg)}",
      ".pf-menu{position:fixed;z-index:90;transform-origin:top center;animation:pf-menu-in .22s cubic-bezier(.34,1.25,.64,1)}",
      ".pf-menu[data-placement='up']{transform-origin:bottom center;animation-name:pf-menu-in-up}",
      "@keyframes pf-menu-in{from{opacity:0;transform:translateY(-8px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}",
      "@keyframes pf-menu-in-up{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}",
      ".pf-menu-title{font-size:11px;line-height:1.4;color:var(--dsw-alias-label-secondary);padding:5px 9px 6px;border-bottom:1px solid var(--dsw-alias-border-l1);margin-bottom:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pf-option-danger{color:var(--dsw-alias-state-error-primary)}",
      ".pf-option-danger:hover{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent)}",
      ".pf-option:disabled{opacity:.5;cursor:default}",
      ".pf-menu-inner{border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-overlay);border-radius:10px;padding:4px;box-shadow:0 12px 32px rgba(0,0,0,.22);max-height:260px;overflow:auto}",
      ".pf-option{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;text-align:left;border:0;background:transparent;color:var(--dsw-alias-label-primary);border-radius:8px;padding:7px 9px;font-size:12px;line-height:1.5;cursor:pointer;transition:background-color .14s var(--pf-out)}",
      ".pf-option:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}",
      ".pf-option[data-current='true']{font-weight:600}",
      ".pf-option[data-current='true']::after{content:'';margin-left:auto;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-brand-primary)}",
      ".pf-drag-wrap{touch-action:none}",
      ".pf-drag-wrap[data-dragging='true'] .pf-card{border-color:var(--dsw-alias-border-l2);box-shadow:0 12px 30px rgba(0,0,0,.2);transform:scale(1.008);transition:box-shadow .24s cubic-bezier(.22,1,.36,1),transform .24s cubic-bezier(.22,1,.36,1),border-color .24s cubic-bezier(.22,1,.36,1)}",
      ".pf-drag-wrap[data-dragging='true'] .pf-card-head{cursor:grabbing}",
      ".pf-empty{font-size:12px;color:var(--dsw-alias-label-secondary);padding:8px 2px 10px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
      // 深色：宿主的 bg-overlay 在深色下是中灰(约 #61666b)，红字压上去只有 1.7:1；
      // 抽屉改底色、浮层改层 2，让文字与状态色都落在深底上。浅色一行不受影响。
      "body[data-ds-dark-theme] .pf-drawer,body[data-ds-dark-theme] .pf-topbar{background:var(--dsw-alias-bg-base)}",
      "body[data-ds-dark-theme] .pf-launcher,body[data-ds-dark-theme] .pf-restart-dock .pf-restart-btn,body[data-ds-dark-theme] .pf-restart-pop,body[data-ds-dark-theme] .pf-menu-inner{background:var(--dsw-alias-bg-layer-2)}",
      // 深色下 brand 是近白，滑块再用 switch-thumb 的灰只有 2:1，开状态改反色更清楚
      "body[data-ds-dark-theme] .pf-switch[aria-checked='true']::after{background:var(--dsw-alias-label-primary-foreground,#0f1115)}",
      // ── DawnUI 精密仪器视觉 Token、毛玻璃、物理弹簧与降级规范 ──
      ":root{--pf-out:cubic-bezier(.2,.8,.2,1);--pf-io:cubic-bezier(.6,0,.2,1);--pf-spring:cubic-bezier(.34,1.56,.64,1);--pf-spring-soft:cubic-bezier(.22,1.24,.36,1);--pf-snap:cubic-bezier(.16,1,.3,1)}",
      ".pf-launcher,.pf-menu-inner,.pf-restart-pop{backdrop-filter:saturate(1.5) blur(18px);-webkit-backdrop-filter:saturate(1.5) blur(18px)}",
      ".pf-drawer::before{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;backdrop-filter:saturate(1.5) blur(18px);-webkit-backdrop-filter:saturate(1.5) blur(18px)}",
      ".pf-mask{background:rgba(0,0,0,.34);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);animation:pf-fade-in .26s var(--pf-out)}",
      ".pf-drawer{width:min(448px,94vw);animation:pf-drawer-in .36s var(--pf-snap)}",
      "@keyframes pf-drawer-in{from{opacity:0;transform:translateX(52px) scale(.985)}to{opacity:1;transform:none}}",
      "@keyframes pf-drawer-out{from{opacity:1;transform:none}to{opacity:0;transform:translateX(44px) scale(.988)}}",
      "@keyframes pf-fade-out{from{opacity:1}to{opacity:0}}",
      "@keyframes pf-card-in{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:none}}",
      "@keyframes pf-card-impact{0%{opacity:1;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 65%,transparent),0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent)}100%{opacity:0;box-shadow:inset 0 0 0 1px transparent,0 0 0 0 transparent}}",
      "@keyframes pf-row-in{0%{opacity:0;transform:translateY(-10px) translateX(-4px) scale(.975)}68%{opacity:1;transform:translateY(1.5px) scale(1.003)}100%{opacity:1;transform:none}}",
      "@keyframes pf-switch-ring{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,transparent)}100%{box-shadow:0 0 0 7px transparent}}",
      "@keyframes pf-check-pop{0%{transform:scale(.82)}55%{transform:scale(1.14)}100%{transform:scale(1)}}",
      "body[data-ds-dark-theme] .pf-drawer{background:rgba(17,18,20,.93);border-left:0;box-shadow:inset 1px 0 0 rgba(255,255,255,.07),-22px 0 56px rgba(0,0,0,.52)}",
      "body[data-ds-dark-theme] .pf-drawer-head{border-bottom:0;box-shadow:inset 0 -1px 0 rgba(255,255,255,.06);background:linear-gradient(180deg,rgba(255,255,255,.025),transparent)}",
      "body[data-ds-dark-theme] .pf-topbar{background:rgba(17,18,20,.95)}",
      ".pf-drawer-head{padding:12px 16px;gap:8px}",
      ".pf-head-pill{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px;border-radius:999px;font-size:11px;font-weight:500;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);box-shadow:inset 0 0 0 .75px color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent)}",
      ".pf-head-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-success-primary,#22c55e);box-shadow:0 0 6px color-mix(in srgb,var(--dsw-alias-state-success-primary,#22c55e) 70%,transparent)}",
      ".pf-motion-btn{appearance:none;display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border:0;border-radius:999px;font-size:11px;font-weight:500;cursor:pointer;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);box-shadow:inset 0 0 0 .75px color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);transition:background-color .18s var(--pf-out),color .18s var(--pf-out),transform .16s var(--pf-spring),box-shadow .18s var(--pf-out)}",
      ".pf-motion-btn:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent)}",
      ".pf-motion-btn:active{transform:scale(.94)}",
      ".pf-motion-btn[data-active='true']{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent);box-shadow:inset 0 0 0 .75px color-mix(in srgb,var(--dsw-alias-brand-primary) 34%,transparent)}",
      ".pf-search-wrap{position:relative;flex:1 1 auto;display:flex;align-items:center;min-width:0}",
      ".pf-search-icon{position:absolute;left:10px;pointer-events:none;display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-secondary);opacity:.72}",
      ".pf-root .pf-search-input{width:100%;padding:7px 10px 7px 32px;font-size:12px;border-radius:10px}",
      ".pf-root .pf-card{position:relative;border-radius:13px;padding:5px 10px 6px;transition:border-color .22s var(--pf-out),box-shadow .26s var(--pf-out),background-color .22s var(--pf-out)}",
      "body[data-ds-dark-theme] .pf-root .pf-card{background:#17181b;border:0;box-shadow:inset 0 1px 0 rgba(255,255,255,.04),inset 0 0 0 .75px #272930}",
      "body[data-ds-dark-theme] .pf-root .pf-card:hover{background:#1a1c20;box-shadow:inset 0 1px 0 rgba(255,255,255,.055),inset 0 0 0 .75px #353842}",
      "body[data-ds-dark-theme] .pf-root .pf-card[data-open='true']{background:#191b1f;box-shadow:inset 0 1px 0 rgba(255,255,255,.06),inset 0 0 0 .75px color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,#2f323b),0 8px 24px rgba(0,0,0,.22)}",
      ".pf-root .pf-card::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0}",
      ".pf-root .pf-card[data-impact='open']::after{animation:pf-card-impact .34s var(--pf-out)}",
      ".pf-root .pf-card-head{padding:7px 6px;border-radius:9px;transition:background-color .18s var(--pf-out)}",
      ".pf-count{display:inline-flex;align-items:center;gap:5px;font-size:10.5px;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}",
      ".pf-count-dot{width:6px;height:6px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-label-primary) 28%,transparent);flex:none;transition:background-color .22s var(--pf-out),box-shadow .22s var(--pf-out)}",
      ".pf-count[data-state='all'] .pf-count-dot{background:var(--dsw-alias-state-success-primary,#22c55e);box-shadow:0 0 6px color-mix(in srgb,var(--dsw-alias-state-success-primary,#22c55e) 75%,transparent)}",
      ".pf-count[data-state='some'] .pf-count-dot{background:var(--dsw-alias-brand-primary);box-shadow:0 0 6px color-mix(in srgb,var(--dsw-alias-brand-primary) 65%,transparent)}",
      "body[data-ds-dark-theme] .pf-root .pf-input,body[data-ds-dark-theme] .pf-root .pf-picker{background:#1d1f24;border:0;box-shadow:inset 0 0 0 .75px #2e313a}",
      "body[data-ds-dark-theme] .pf-root .pf-input:focus{box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary),0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,transparent)}",
      "body[data-ds-dark-theme] .pf-art{background:#23262d;border:0;box-shadow:inset 0 1px 0 rgba(255,255,255,.05),inset 0 0 0 .75px #323640}",
      "body[data-ds-dark-theme] .pf-art[data-gen='true']{background:linear-gradient(135deg,var(--pf-g1,#6366f1),var(--pf-g2,#4338ca));border:0;box-shadow:inset 0 1px 0 rgba(255,255,255,.28),inset 0 -1px 0 rgba(0,0,0,.26),0 2px 8px rgba(0,0,0,.32)}",
      "body[data-ds-dark-theme] .pf-root .pf-row:hover .pf-art[data-gen='true']{box-shadow:inset 0 1px 0 rgba(255,255,255,.4),inset 0 -1px 0 rgba(0,0,0,.28),0 4px 12px rgba(0,0,0,.42)}",
      ".pf-count,.pf-ver,.pf-batch-count,.pf-search-count,.pf-sess-count{font-variant-numeric:tabular-nums}",
      ".pf-search-count{flex:none;font-size:11px;line-height:1.4;padding:3px 8px;border-radius:99px;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent)}",
      ".pf-hl{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,transparent);color:inherit;border-radius:3px;padding:0 2px}",
      ".pf-group-check[data-state='all'],.pf-group-check[data-state='some']{animation:pf-check-pop .24s var(--pf-spring)}",
      ".pf-group-check::before{display:none}",
      "@keyframes pf-shake{0%,100%{transform:translateX(0)}22%{transform:translateX(-3px)}52%{transform:translateX(3px)}78%{transform:translateX(-1.5px)}}",
      "@keyframes pf-flash-bg{0%{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 18%,transparent)}100%{background:transparent}}",
      "@keyframes pf-spin{to{transform:rotate(360deg)}}",
      ".pf-row[data-flash='true']{animation:pf-flash-bg .52s var(--pf-out)}",
      ".pf-card[data-flash='true'] .pf-card-head{animation:pf-flash-bg .52s var(--pf-out)}",
      ".pf-row[data-error='true']{background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--dsw-alias-state-error-primary,#e5484d) 10%,transparent) 0 6px,transparent 6px 12px);animation:pf-shake .34s var(--pf-out)}",
      ".pf-row-status{display:inline-flex;align-items:center;gap:5px;flex:none;font-size:11px;line-height:1.3}",
      ".pf-spinner{width:12px;height:12px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);border-top-color:var(--dsw-alias-brand-primary);animation:pf-spin .78s cubic-bezier(.55,.15,.45,.85) infinite;flex:none}",
      "@keyframes pf-badge-in{0%{opacity:0;transform:scale(.78) translateX(-3px)}100%{opacity:1;transform:none}}",
      ".pf-saved-badge{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#22c55e) 16%,transparent);color:var(--dsw-alias-state-success-primary,#22c55e);box-shadow:inset 0 0 0 .75px color-mix(in srgb,var(--dsw-alias-state-success-primary,#22c55e) 38%,transparent);flex:none;animation:pf-badge-in .24s var(--pf-spring)}",
      ".pf-saved-badge svg{width:12px;height:12px;display:block}",
      "body:not([data-ds-dark-theme]) .pf-saved-badge{color:#15803d;background:rgba(22,163,74,.12);box-shadow:inset 0 0 0 .75px rgba(22,163,74,.32)}",
      ".pf-row-err{display:flex;align-items:center;gap:6px;margin-top:3px;font-size:11px;color:var(--dsw-alias-state-error-primary,#e5484d)}",
      "body:not([data-ds-dark-theme]) .pf-row-err{color:#b91c1c}",
      ".pf-retry-link{appearance:none;border:0;background:transparent;color:inherit;text-decoration:underline;cursor:pointer;padding:0;font-size:11px;font-weight:600}",
      ".pf-root .pf-input[data-invalid='true']{box-shadow:inset 0 0 0 1px var(--dsw-alias-state-error-primary,#e5484d);border-color:var(--dsw-alias-state-error-primary,#e5484d);animation:pf-shake .3s var(--pf-out)}",
      // ── 物理弹簧容器 + DawnUI 树形分支轨 + 错峰入场 + 冲击帧 ──
      ".pf-mask[data-closing='true']{animation:pf-fade-out .22s var(--pf-out) forwards;pointer-events:none}",
      ".pf-drawer[data-closing='true']{animation:pf-drawer-out .24s var(--pf-io) forwards;pointer-events:none}",
      ".pf-caret{transition:transform .36s var(--pf-spring),color .18s var(--pf-out)}",
      ".pf-root .pf-card[data-open='true'] .pf-caret{transform:rotate(90deg);color:var(--dsw-alias-brand-primary)}",
      ".pf-spring-body{display:block;overflow:hidden;contain:layout style;will-change:height,opacity}",
      ".pf-spring-inner{display:block;padding-top:0}",
      ".pf-rows{--pf-tree-c:color-mix(in srgb,var(--dsw-alias-brand-primary) 24%,var(--dsw-alias-bg-layer-1,#fff));position:relative;display:flex;flex-direction:column;gap:3px;padding:2px 0 5px 32px}",
      "body[data-ds-dark-theme] .pf-rows{--pf-tree-c:color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,#191b1f)}",
      ".pf-rows::before{content:'';position:absolute;left:calc(var(--pf-trunk-x,20px) - .5px);top:0;width:0;height:max(0px,calc(var(--pf-trunk-h,0px) - 7px));border-left:1px solid var(--pf-tree-c);pointer-events:none}",
      ".pf-row{position:relative;padding:8px 8px;border-radius:10px;content-visibility:visible;transition:background-color .18s var(--pf-out),box-shadow .18s var(--pf-out)}",
      ".pf-row::before{content:'';position:absolute;left:calc(var(--pf-trunk-x,20px) - 32.5px);top:calc(50% - 10.5px);width:10px;height:11px;border-left:1px solid var(--pf-tree-c);border-bottom:1px solid var(--pf-tree-c);border-bottom-left-radius:7px;box-sizing:border-box;pointer-events:none}",
      ".pf-root .pf-row:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent)}",
      ".pf-row[data-enabled='true'] .pf-art{box-shadow:inset 0 0 0 .75px color-mix(in srgb,var(--dsw-alias-brand-primary) 34%,transparent)}",
      ".pf-switch{transition:background-color .22s var(--pf-out),filter .16s var(--pf-out)}",
      ".pf-switch::after{transition:transform .28s var(--pf-spring),width .16s var(--pf-out)}",
      ".pf-switch:not(:disabled):active::after{width:20px}",
      ".pf-switch[aria-checked='true']:not(:disabled):active::after{transform:translateX(12px)}",
      ".pf-switch[data-impact='true']{animation:pf-switch-ring .36s var(--pf-out)}",
      ".pf-menu{animation:pf-menu-in .24s var(--pf-spring)}",
      // 显式减弱动效（DawnUI html.uim-rm 或抽屉顶部动效开关；不被 Windows MinAnimate=0 误杀）
      "html.uim-rm .pf-launcher,html.uim-rm .pf-mask,html.uim-rm .pf-drawer,html.uim-rm .pf-card,html.uim-rm .pf-spring-body,html.uim-rm .pf-caret,html.uim-rm .pf-row,html.uim-rm .pf-rows::before,html.uim-rm .pf-row::before,html.uim-rm .pf-switch,html.uim-rm .pf-switch::after,html.uim-rm .pf-group-check,html.uim-rm .pf-group-check::before,html.uim-rm .pf-group-check::after,html.uim-rm .pf-menu,html.uim-rm .pf-spinner,html.uim-rm .pf-saved-badge,.pf-drawer[data-motion='reduce'],.pf-drawer[data-motion='reduce'] *,.pf-drawer[data-motion='reduce'] *::before,.pf-drawer[data-motion='reduce'] *::after,.pf-mask[data-motion='reduce']{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}",
    ].join("");

    // ── 图标 ──────────────────────────────────────────────────────────
    function caretIcon() {
      return h(
        "svg",
        { viewBox: "0 0 16 16", width: 12, height: 12, "aria-hidden": true, fill: "currentColor" },
        h("path", { d: "M6.15 3.2 10.95 8 6.15 12.8 5.05 11.7 8.75 8 5.05 4.3Z" })
      );
    }

    function chevronDown() {
      return h(
        "svg",
        { viewBox: "0 0 16 16", width: 12, height: 12, "aria-hidden": true, fill: "currentColor" },
        h("path", { d: "M3.2 6.15 8 10.95 12.8 6.15 11.7 5.05 8 8.75 4.3 5.05Z" })
      );
    }

    function folderGlyph(size) {
      var s = typeof size === "number" && size > 0 ? size : 16;
      return h(
        "svg",
        { viewBox: "0 0 16 16", width: s, height: s, "aria-hidden": true, fill: "currentColor" },
        h("path", {
          d: "M1.6 4.1c0-.7.5-1.2 1.2-1.2h3.1c.3 0 .6.2.8.4l.7 1h5.8c.7 0 1.2.5 1.2 1.2v6.4c0 .7-.5 1.2-1.2 1.2H2.8c-.7 0-1.2-.5-1.2-1.2V4.1Z",
          opacity: 0.9,
        })
      );
    }

    function FolderNavIcon(props) {
      var s = props && typeof props.size === "number" ? props.size : 16;
      return folderGlyph(s);
    }

    function closeIcon() {
      return h(
        "svg",
        { viewBox: "0 0 16 16", width: 12, height: 12, "aria-hidden": true, fill: "currentColor" },
        h("path", {
          d: "M4.2 3.1 8 6.9l3.8-3.8 1.1 1.1L9.1 8l3.8 3.8-1.1 1.1L8 9.1l-3.8 3.8-1.1-1.1L6.9 8 3.1 4.2Z",
        })
      );
    }

    function pencilIcon() {
      return h(
        "svg",
        { viewBox: "0 0 16 16", width: 12, height: 12, "aria-hidden": true, fill: "currentColor" },
        h("path", {
          d: "M11.3 1.9a1.4 1.4 0 0 1 2 0l.8.8a1.4 1.4 0 0 1 0 2l-7.6 7.6-3.1.9.9-3.1 7-7.2Zm-6 6.7-.5 1.6 1.6-.5 5.8-5.8-1.1-1.1-5.8 5.8Z",
        })
      );
    }

    function trashIcon() {
      return h(
        "svg",
        { viewBox: "0 0 16 16", width: 12, height: 12, "aria-hidden": true, fill: "currentColor" },
        h("path", {
          d: "M6 2h4l.6 1H13v1.4H3V3h2.4L6 2Zm-1.6 4h7.2l-.5 7.2a1 1 0 0 1-1 .8H5.9a1 1 0 0 1-1-.8L4.4 6Z",
        })
      );
    }

    function searchIcon() {
      return h(
        "svg",
        { viewBox: "0 0 16 16", width: 12, height: 12, "aria-hidden": true, fill: "none", stroke: "currentColor", strokeWidth: 1.6 },
        h("circle", { cx: 7, cy: 7, r: 4.5 }),
        h("path", { d: "M10.4 10.4 13.6 13.6", strokeLinecap: "round" })
      );
    }

    function savedTickIcon() {
      return h(
        "svg",
        { viewBox: "0 0 12 12", "aria-hidden": true, fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" },
        h("path", { d: "M2.4 6.2 4.9 8.7 9.6 3.5" })
      );
    }

    function groupCheckGlyph() {
      return h(
        "svg",
        { viewBox: "0 0 20 20", "aria-hidden": true },
        h("path", { className: "pf-gc-tick", d: "M6.4 10.2 8.9 12.7 13.6 7.5" }),
        h("path", { className: "pf-gc-dash", d: "M7 10h6" })
      );
    }

    function motionIcon() {
      return h(
        "svg",
        { viewBox: "0 0 16 16", width: 12, height: 12, "aria-hidden": true, fill: "none", stroke: "currentColor", strokeWidth: 1.5 },
        h("path", { d: "M2 10.5c1.6-4.8 3.2-4.8 4.8 0s3.2 4.8 4.8 0c.7-2.1 1.5-3.2 2.4-3.2", strokeLinecap: "round" })
      );
    }

    // ── DawnUI 可重定向物理阻尼弹簧（移植自 dawnui/lib/set-07/kit.js） ──
    function createSpring(initial, response, damping) {
      var TAU = Math.PI * 2;
      var s = { v: initial, t: initial, vel: 0, k: 0, c: 0 };
      s.tune = function (r, d) {
        s.k = Math.pow(TAU / r, 2);
        s.c = (2 * d * TAU) / r;
        return s;
      };
      s.to = function (target) {
        s.t = target;
        return s;
      };
      s.jump = function (val) {
        s.v = val;
        s.t = val;
        s.vel = 0;
        return s;
      };
      s.step = function (dt) {
        if (s.v === s.t && s.vel === 0) return s.v;
        var n = Math.max(1, Math.ceil(dt * 240));
        var hStep = dt / n;
        for (var i = 0; i < n; i += 1) {
          s.vel += (-s.k * (s.v - s.t) - s.c * s.vel) * hStep;
          s.v += s.vel * hStep;
        }
        if (Math.abs(s.v - s.t) < 0.5 && Math.abs(s.vel) < 4) {
          s.v = s.t;
          s.vel = 0;
        }
        return s.v;
      };
      s.rest = function () {
        return s.v === s.t && s.vel === 0;
      };
      return s.tune(response || 0.34, damping || 0.78);
    }

    /**
     * 可中断物理弹簧折叠容器：
     * - 折叠态不挂载子节点（首屏 0 隐藏 DOM）
     * - 展开用 240Hz 子步阻尼弹簧驱动 height + opacity + 树形分支轨 --pf-branch-p
     * - 收起保留当前高度与速度反向收敛，到达 0 后卸载子节点
     */
    function SpringFolderBody(props) {
      var open = props.open;
      var reduced = props.reduced;
      var mountedState = useState(open);
      var mounted = mountedState[0];
      var setMounted = mountedState[1];
      var bodyRef = useRef(null);
      var innerRef = useRef(null);
      var springRef = useRef(null);
      var targetHRef = useRef(0);
      var rafRef = useRef(0);
      var initialOpenRef = useRef(open);
      var prevOpenRef = useRef(open);

      if (open && !mounted) {
        setMounted(true);
      }

      useLayoutEffect(
        function () {
          var inner = innerRef.current;
          if ((!mounted && !open) || !inner) return undefined;
          function syncMetrics() {
            var hRect = inner.getBoundingClientRect().height;
            if (hRect > 0) {
              targetHRef.current = hRect;
              if (open && springRef.current && rafRef.current && Math.abs(hRect - springRef.current.t) > 0.5) {
                springRef.current.to(hRect);
              }
            }
            var rowsEl = inner.querySelector(".pf-rows");
            if (!rowsEl) return;
            var card = inner.closest(".pf-card");
            var caret = card ? card.querySelector(".pf-caret") : null;
            var lastRow = rowsEl.lastElementChild;
            var height = lastRow ? lastRow.offsetTop + lastRow.offsetHeight / 2 : 0;
            if (caret) {
              var cRect = caret.getBoundingClientRect();
              var rRect = rowsEl.getBoundingClientRect();
              if (cRect.width > 0 && rRect.width > 0) {
                var cx = Math.round((cRect.left + cRect.width / 2 - rRect.left) * 2) / 2;
                rowsEl.style.setProperty("--pf-trunk-x", cx + "px");
              }
            }
            rowsEl.style.setProperty("--pf-trunk-h", height + "px");
          }
          syncMetrics();
          if (typeof ResizeObserver === "function") {
            var ro = new ResizeObserver(syncMetrics);
            ro.observe(inner);
            return function () { ro.disconnect(); };
          }
          return undefined;
        },
        [mounted, open, props.children]
      );

      useLayoutEffect(
        function () {
          var body = bodyRef.current;
          var inner = innerRef.current;
          var wasOpen = prevOpenRef.current;
          prevOpenRef.current = open;
          if (!body) return undefined;
          if (rafRef.current) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = 0;
          }

          // 首次挂载且默认展开：直接自然高度，零重排开销
          if (open && wasOpen && initialOpenRef.current && !springRef.current) {
            body.style.height = "auto";
            body.style.opacity = "1";
            body.style.overflow = "visible";
            body.style.setProperty("--pf-branch-p", "1");
            return undefined;
          }
          initialOpenRef.current = false;

          if (reduced) {
            if (open) {
              body.style.height = "auto";
              body.style.opacity = "1";
              body.style.overflow = "visible";
              body.style.setProperty("--pf-branch-p", "1");
            } else {
              body.style.height = "0px";
              body.style.opacity = "0";
              body.style.overflow = "hidden";
              body.style.setProperty("--pf-branch-p", "0");
              setMounted(false);
            }
            return undefined;
          }

          var measured = inner ? inner.getBoundingClientRect().height : 0;
          if (measured > 0) targetHRef.current = measured;
          var currentH = body.getBoundingClientRect().height;
          if (!springRef.current) {
            springRef.current = createSpring(open ? 0 : measured, 0.3, 1.0);
          }
          var sp = springRef.current;

          if (open) {
            // 展开：临界阻尼（damping=1.0）零过冲零回弹；从收起态首次打开强制从 0px 起步
            if (!wasOpen && sp.rest()) {
              sp.jump(0);
            }
            sp.tune(0.3, 1.0).to(measured);
            body.style.overflow = "hidden";
            body.style.height = Math.max(0, Math.min(measured, sp.v)).toFixed(2) + "px";
            body.style.opacity = sp.v <= 1 ? "0" : body.style.opacity;
            body.style.setProperty("--pf-branch-p", sp.v <= 1 ? "0" : "1");
          } else {
            if (sp.rest()) {
              sp.jump(currentH > 0 ? currentH : measured);
            }
            sp.tune(0.22, 1.0).to(0);
            body.style.overflow = "hidden";
          }

          var refTarget = Math.max(1, open ? measured : Math.max(currentH, measured, 1));
          var lastTs = performance.now();

          function tick(ts) {
            var dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
            lastTs = ts;
            if (open && targetHRef.current > 0) {
              refTarget = Math.max(1, targetHRef.current);
            }
            var val = sp.step(dt);
            var clamped = open ? Math.max(0, Math.min(sp.t, val)) : Math.max(0, val);
            var prog = Math.max(0, Math.min(1, clamped / refTarget));
            if (bodyRef.current) {
              bodyRef.current.style.height = clamped.toFixed(2) + "px";
              bodyRef.current.style.opacity = Math.min(1, prog * 1.35).toFixed(3);
              bodyRef.current.style.setProperty("--pf-branch-p", prog.toFixed(3));
            }
            if (!sp.rest()) {
              rafRef.current = requestAnimationFrame(tick);
            } else {
              rafRef.current = 0;
              if (open) {
                if (bodyRef.current) {
                  bodyRef.current.style.height = "auto";
                  bodyRef.current.style.opacity = "1";
                  bodyRef.current.style.overflow = "visible";
                  bodyRef.current.style.setProperty("--pf-branch-p", "1");
                }
              } else {
                if (bodyRef.current) {
                  bodyRef.current.style.height = "0px";
                  bodyRef.current.style.opacity = "0";
                  bodyRef.current.style.setProperty("--pf-branch-p", "0");
                }
                setMounted(false);
              }
            }
          }

          rafRef.current = requestAnimationFrame(tick);
          return function () {
            if (rafRef.current) {
              cancelAnimationFrame(rafRef.current);
              rafRef.current = 0;
            }
          };
        },
        [open, reduced]
      );

      if (!mounted && !open) return null;
      return h(
        "div",
        { ref: bodyRef, className: "pf-spring-body" },
        h("div", { ref: innerRef, className: "pf-spring-inner" }, props.children())
      );
    }

    var SEMANTIC_ART_RULES = [
      { id: "wechat", g1: "#2dd46f", g2: "#059669", re: /wxauto|wechat|微信/i },
      { id: "chat", g1: "#38bdf8", g2: "#2563eb", re: /qqbot|\bqq\b|telegram|discord|slack|feishu|dingtalk|im channel|聊天|消息/i },
      { id: "radar", g1: "#22d3ee", g2: "#0f766e", re: /price[-_ ]?radar|radar|比价|购物|京东|淘宝/i },
      { id: "meter", g1: "#fbbf24", g2: "#d97706", re: /cost|meter|balance|quota|billing|qianfan|token plan|费用|余额|计费|额度/i },
      { id: "media", g1: "#f472b6", g2: "#9333ea", re: /media[-_ ]?gen|image|生图|画图|draw|paint|flux/i },
      { id: "video", g1: "#fb7185", g2: "#e11d48", re: /bili|douyin|video|ffmpeg|视频|弹幕|抖音|剪辑|转码/i },
      { id: "search", g1: "#2dd4bf", g2: "#0284c7", re: /search|searx|bing|duckduckgo|搜索/i },
      { id: "shield", g1: "#fb923c", g2: "#dc2626", re: /purge|guard|shield|security|backup|回滚|净化|备份/i },
      { id: "input", g1: "#60a5fa", g2: "#2563eb", re: /better[-_ ]?input|\binput\b|prompt|markdown|editor|输入|提示词/i },
      { id: "skin", g1: "#f472b6", g2: "#6366f1", re: /skin|theme|fantasy|glass|wallpaper|font|外观|皮肤|主题/i },
      { id: "mem-provider", g1: "#818cf8", g2: "#4338ca", re: /mnemon-provider|hindsight|retaindb|byterover|honcho|openviking|supermemory|holographic|\bmem0\b/i },
      { id: "mem-strategy", g1: "#c084fc", g2: "#7e22ce", re: /mnemon-strategy|strategy|capture|three-tier|light-context|scoped|策略/i },
      { id: "mem-skills", g1: "#34d399", g2: "#0d9488", re: /source-skills|\bskills?\b|技能/i },
      { id: "graph", g1: "#a78bfa", g2: "#6d28d9", re: /synapse|graph|mindmap|non-linear|拓扑|脑图/i },
      { id: "memory", g1: "#60a5fa", g2: "#4f46e5", re: /mnemon|memory|context|documents|记忆|知识|文档/i },
      { id: "mobile", g1: "#38bdf8", g2: "#0369a1", re: /mobile|tailcat|tunnel|relay|remote|手机|隧道|远程/i },
      { id: "desktop", g1: "#38bdf8", g2: "#1d4ed8", re: /windows|desktop|win32|automation|桌面|自动化/i },
      { id: "settings", g1: "#64748b", g2: "#334155", re: /settings|config|slots|protocol|sdk|schema|paths|brand|cosmokit|设置|配置|协议/i },
      { id: "model", g1: "#818cf8", g2: "#7c3aed", re: /free[-_ ]?model|\bmodel\b|\bllm\b|subagent|agent|claude|codex|gemini|模型|代理/i },
      { id: "update", g1: "#4ade80", g2: "#16a34a", re: /update|upgrade|sync|market|更新|同步/i },
      { id: "browser", g1: "#4b8df0", g2: "#3550db", re: /browser|cdp|chrome|网页|浏览器/i },
      { id: "audio", g1: "#fb7185", g2: "#db2777", re: /audio|voice|tts|asr|speech|music|语音|音频/i },
    ];
    var FALLBACK_GRADIENTS = [
      ["#60a5fa", "#4f46e5"],
      ["#38bdf8", "#0284c7"],
      ["#34d399", "#059669"],
      ["#fbbf24", "#d97706"],
      ["#f472b6", "#db2777"],
      ["#a78bfa", "#7c3aed"],
    ];

    function hashGradient(seed) {
      var str = String(seed || "");
      var acc = 0;
      for (var i = 0; i < str.length; i += 1) acc = (acc * 31 + str.charCodeAt(i)) | 0;
      return FALLBACK_GRADIENTS[Math.abs(acc) % FALLBACK_GRADIENTS.length];
    }

    var searchText = new WeakMap();
    var artwork = new WeakMap();
    function pickSemanticArt(item) {
      var cached = artwork.get(item);
      if (cached) return cached;
      var spec = resolveArt(item);
      artwork.set(item, spec);
      return spec;
    }

    function resolveArt(item) {
      var primary = [
        item && item.name ? item.name : "",
        item && item.title ? item.title : "",
      ].join(" ");
      for (var i = 0; i < SEMANTIC_ART_RULES.length; i += 1) {
        if (SEMANTIC_ART_RULES[i].re.test(primary)) {
          return { id: SEMANTIC_ART_RULES[i].id, g1: SEMANTIC_ART_RULES[i].g1, g2: SEMANTIC_ART_RULES[i].g2 };
        }
      }
      var secondary = [
        item && item.description ? item.description : "",
        item && item.spec ? item.spec : "",
      ].join(" ");
      for (var j = 0; j < SEMANTIC_ART_RULES.length; j += 1) {
        if (SEMANTIC_ART_RULES[j].re.test(secondary)) {
          return { id: SEMANTIC_ART_RULES[j].id, g1: SEMANTIC_ART_RULES[j].g1, g2: SEMANTIC_ART_RULES[j].g2 };
        }
      }
      var pair = hashGradient(item && (item.name || item.title));
      return { id: "module", g1: pair[0], g2: pair[1] };
    }

    function semanticSvg(id) {
      var base = {
        viewBox: "0 0 24 24",
        "aria-hidden": true,
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.85,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      };
      if (id === "wechat") {
        return h("svg", base,
          h("path", { d: "M3.5 10c0-3.1 2.9-5.6 6.6-5.6s6.6 2.5 6.6 5.6-2.9 5.6-6.6 5.6c-.9 0-1.8-.2-2.6-.5L4.6 16.6l.8-2.3C4.2 13.2 3.5 11.7 3.5 10z", fill: "#ffffff", stroke: "none" }),
          h("path", { d: "M15.4 11.2c2.8.3 5 2.2 5 4.5 0 1.2-.6 2.3-1.5 3.1l.6 1.8-2.2-1c-.7.2-1.4.4-2.1.4-2.5 0-4.6-1.3-5.1-3.1", fill: "#ffffff", fillOpacity: 0.45, stroke: "none" }),
          h("circle", { cx: 8, cy: 9.8, r: 1.05, fill: "#059669", stroke: "none" }),
          h("circle", { cx: 12.1, cy: 9.8, r: 1.05, fill: "#059669", stroke: "none" })
        );
      }
      if (id === "chat") {
        return h("svg", base,
          h("path", { d: "M12 3.6v2.6", strokeWidth: 2 }),
          h("circle", { cx: 12, cy: 3.1, r: 1.2, fill: "#ffffff", stroke: "none" }),
          h("rect", { x: 4, y: 6.4, width: 16, height: 11.8, rx: 3.8, fill: "#ffffff", fillOpacity: 0.94, stroke: "none" }),
          h("circle", { cx: 9.2, cy: 11.8, r: 1.35, fill: "#2563eb", stroke: "none" }),
          h("circle", { cx: 14.8, cy: 11.8, r: 1.35, fill: "#2563eb", stroke: "none" }),
          h("path", { d: "M9.4 15.1c.8.6 1.7.9 2.6.9s1.8-.3 2.6-.9", stroke: "#2563eb", strokeWidth: 1.7 })
        );
      }
      if (id === "radar") {
        return h("svg", base,
          h("circle", { cx: 12, cy: 12, r: 8.6, fill: "#ffffff", fillOpacity: 0.16, strokeWidth: 1.6 }),
          h("circle", { cx: 12, cy: 12, r: 4.8, strokeOpacity: 0.65, strokeWidth: 1.5 }),
          h("path", { d: "M12 12L17.8 6.2A8.6 8.6 0 0 1 20.6 12Z", fill: "#ffffff", fillOpacity: 0.35, stroke: "none" }),
          h("path", { d: "M12 12l5.8-5.8", strokeWidth: 2 }),
          h("circle", { cx: 12, cy: 12, r: 1.7, fill: "#ffffff", stroke: "none" }),
          h("circle", { cx: 16.9, cy: 7.1, r: 1.5, fill: "#ffffff", stroke: "none" })
        );
      }
      if (id === "meter") {
        return h("svg", base,
          h("path", { d: "M4.2 15.8a8 8 0 1 1 15.6 0", strokeWidth: 2.3, strokeOpacity: 0.95 }),
          h("path", { d: "M6.5 15.8a5.6 5.6 0 0 1 11 0", fill: "#ffffff", fillOpacity: 0.22, stroke: "none" }),
          h("path", { d: "M12 14.8l4.1-4.8", strokeWidth: 2.2 }),
          h("circle", { cx: 12, cy: 14.8, r: 2, fill: "#ffffff", stroke: "none" }),
          h("rect", { x: 8.2, y: 18, width: 7.6, height: 2, rx: 1, fill: "#ffffff", fillOpacity: 0.85, stroke: "none" })
        );
      }
      if (id === "video") {
        return h("svg", base,
          h("path", { d: "M8.6 4.2l2.2 2.4M15.4 4.2l-2.2 2.4", strokeWidth: 1.9 }),
          h("rect", { x: 3.4, y: 6.4, width: 17.2, height: 12.8, rx: 3.4, fill: "#ffffff", fillOpacity: 0.94, stroke: "none" }),
          h("path", { d: "M10.2 9.8l5.2 3-5.2 3z", fill: "#e11d48", stroke: "none" })
        );
      }
      if (id === "media") {
        return h("svg", base,
          h("rect", { x: 3.6, y: 4.8, width: 16.8, height: 14.4, rx: 3.2, fill: "#ffffff", fillOpacity: 0.22, strokeWidth: 1.8 }),
          h("path", { d: "M4.6 16.5l4.4-4.6 3.3 3.2 2.5-2.4 4.6 4.1V17a2 2 0 0 1-2 2H6.6a2 2 0 0 1-2-2z", fill: "#ffffff", fillOpacity: 0.92, stroke: "none" }),
          h("path", { d: "M15.6 7l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z", fill: "#ffffff", stroke: "none" })
        );
      }
      if (id === "search") {
        return h("svg", base,
          h("circle", { cx: 10.6, cy: 10.6, r: 6.4, fill: "#ffffff", fillOpacity: 0.22, strokeWidth: 2.1 }),
          h("path", { d: "M15.4 15.4L20 20", strokeWidth: 2.5 }),
          h("path", { d: "M7.6 10.6h6M10.6 7.6c1.2 1.5 1.2 4.5 0 6", strokeWidth: 1.4, strokeOpacity: 0.85 })
        );
      }
      if (id === "input") {
        return h("svg", base,
          h("rect", { x: 3.4, y: 6.4, width: 17.2, height: 11.6, rx: 3, fill: "#ffffff", fillOpacity: 0.22, strokeWidth: 1.85 }),
          h("path", { d: "M7.2 10l2.6 2.2-2.6 2.2M11.6 14.4h4.8", strokeWidth: 2 }),
          h("path", { d: "M17.2 3.2l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6z", fill: "#ffffff", stroke: "none" })
        );
      }
      if (id === "skin") {
        return h("svg", base,
          h("path", { d: "M12 3.8a8.2 8.2 0 1 0 0 16.4c1.3 0 2.2-.8 2.2-1.9 0-.5-.2-.9-.5-1.3-.3-.3-.4-.6-.4-1 0-1 .8-1.7 1.8-1.7h1.6c2.1 0 3.5-1.5 3.5-3.4 0-4.1-3.7-7.1-8.2-7.1z", fill: "#ffffff", fillOpacity: 0.94, stroke: "none" }),
          h("circle", { cx: 8.2, cy: 10.6, r: 1.25, fill: "#ec4899", stroke: "none" }),
          h("circle", { cx: 11.4, cy: 7.9, r: 1.25, fill: "#6366f1", stroke: "none" }),
          h("circle", { cx: 15.4, cy: 9.6, r: 1.25, fill: "#f59e0b", stroke: "none" })
        );
      }
      if (id === "shield") {
        return h("svg", base,
          h("path", { d: "M12 3.4l7.2 2.8v5.4c0 4.6-3.1 8-7.2 9.2-4.1-1.2-7.2-4.6-7.2-9.2V6.2z", fill: "#ffffff", fillOpacity: 0.94, stroke: "none" }),
          h("path", { d: "M8.8 12.1l2.2 2.2 4.3-4.5", stroke: "#ea580c", strokeWidth: 2.3 })
        );
      }
      if (id === "graph") {
        return h("svg", base,
          h("path", { d: "M7.2 8.2l9.6 7.6M16.8 8.2l-9.6 7.6M12 6.5v11", strokeWidth: 1.7, strokeOpacity: 0.72 }),
          h("circle", { cx: 6.8, cy: 8, r: 2.3, fill: "#ffffff", fillOpacity: 0.82, stroke: "none" }),
          h("circle", { cx: 17.2, cy: 8, r: 2.3, fill: "#ffffff", fillOpacity: 0.82, stroke: "none" }),
          h("circle", { cx: 6.8, cy: 16, r: 2.3, fill: "#ffffff", fillOpacity: 0.82, stroke: "none" }),
          h("circle", { cx: 17.2, cy: 16, r: 2.3, fill: "#ffffff", fillOpacity: 0.82, stroke: "none" }),
          h("circle", { cx: 12, cy: 12, r: 3, fill: "#ffffff", stroke: "none" })
        );
      }
      if (id === "mem-provider") {
        return h("svg", base,
          h("ellipse", { cx: 12, cy: 6.6, rx: 6.8, ry: 2.6, fill: "#ffffff", stroke: "none" }),
          h("path", { d: "M5.2 8.6v3.2c0 1.4 3 2.6 6.8 2.6s6.8-1.2 6.8-2.6V8.6c-1.5 1.1-4 1.7-6.8 1.7s-5.3-.6-6.8-1.7z", fill: "#ffffff", fillOpacity: 0.72, stroke: "none" }),
          h("path", { d: "M5.2 13.8v3.2c0 1.4 3 2.6 6.8 2.6s6.8-1.2 6.8-2.6v-3.2c-1.5 1.1-4 1.7-6.8 1.7s-5.3-.6-6.8-1.7z", fill: "#ffffff", fillOpacity: 0.48, stroke: "none" })
        );
      }
      if (id === "mem-strategy") {
        return h("svg", base,
          h("path", { d: "M4.8 7.4h14.4M4.8 12h14.4M4.8 16.6h14.4", strokeWidth: 2, strokeOpacity: 0.55 }),
          h("circle", { cx: 9, cy: 7.4, r: 2.3, fill: "#ffffff", stroke: "none" }),
          h("circle", { cx: 15.4, cy: 12, r: 2.3, fill: "#ffffff", stroke: "none" }),
          h("circle", { cx: 10.4, cy: 16.6, r: 2.3, fill: "#ffffff", stroke: "none" })
        );
      }
      if (id === "mem-skills") {
        return h("svg", base,
          h("path", { d: "M12 3.8l2.2 5.4 5.4 2.2-5.4 2.2L12 19l-2.2-5.4-5.4-2.2 5.4-2.2z", fill: "#ffffff", stroke: "none" }),
          h("circle", { cx: 18, cy: 6, r: 1.5, fill: "#ffffff", fillOpacity: 0.78, stroke: "none" })
        );
      }
      if (id === "memory") {
        return h("svg", base,
          h("path", { d: "M12 4.2l8 4.2-8 4.2-8-4.2z", fill: "#ffffff", stroke: "none" }),
          h("path", { d: "M4.5 12.2l7.5 4 7.5-4", strokeWidth: 2, strokeOpacity: 0.85 }),
          h("path", { d: "M4.5 15.8l7.5 4 7.5-4", strokeWidth: 2, strokeOpacity: 0.55 })
        );
      }
      if (id === "mobile") {
        return h("svg", base,
          h("rect", { x: 6.8, y: 3.4, width: 10.4, height: 17.2, rx: 2.6, fill: "#ffffff", fillOpacity: 0.94, stroke: "none" }),
          h("rect", { x: 8.6, y: 6.2, width: 6.8, height: 9.8, rx: 1, fill: "#0369a1", fillOpacity: 0.28, stroke: "none" }),
          h("rect", { x: 10.4, y: 17.4, width: 3.2, height: 1.4, rx: 0.7, fill: "#0369a1", stroke: "none" })
        );
      }
      if (id === "desktop") {
        return h("svg", base,
          h("rect", { x: 4, y: 4, width: 7.2, height: 7.2, rx: 1.8, fill: "#ffffff", stroke: "none" }),
          h("rect", { x: 12.8, y: 4, width: 7.2, height: 7.2, rx: 1.8, fill: "#ffffff", fillOpacity: 0.72, stroke: "none" }),
          h("rect", { x: 4, y: 12.8, width: 7.2, height: 7.2, rx: 1.8, fill: "#ffffff", fillOpacity: 0.72, stroke: "none" }),
          h("rect", { x: 12.8, y: 12.8, width: 7.2, height: 7.2, rx: 1.8, fill: "#ffffff", stroke: "none" })
        );
      }
      if (id === "model") {
        return h("svg", base,
          h("path", { d: "M12 3.6l7.4 4.2v8.4L12 20.4l-7.4-4.2V7.8z", fill: "#ffffff", fillOpacity: 0.24, strokeWidth: 1.8 }),
          h("path", { d: "M12 7.2l1.4 3.4 3.4 1.4-3.4 1.4-1.4 3.4-1.4-3.4-3.4-1.4 3.4-1.4z", fill: "#ffffff", stroke: "none" })
        );
      }
      if (id === "update") {
        return h("svg", base,
          h("path", { d: "M18.8 9.4A7.2 7.2 0 0 0 6.3 7.3L4.8 9M5.2 14.6a7.2 7.2 0 0 0 12.5 2.1L19.2 15", strokeWidth: 2.1 }),
          h("path", { d: "M4.8 5.4V9h3.6M19.2 18.6V15h-3.6", strokeWidth: 2.1 }),
          h("circle", { cx: 12, cy: 12, r: 2, fill: "#ffffff", stroke: "none" })
        );
      }
      if (id === "browser") {
        return h("svg", base,
          h("rect", { x: 3.6, y: 4.8, width: 16.8, height: 14.4, rx: 3, fill: "#ffffff", fillOpacity: 0.22, strokeWidth: 1.9 }),
          h("path", { d: "M4 9.2h16", strokeWidth: 1.7, strokeOpacity: 0.75 }),
          h("path", { d: "M12.2 11.4l5.6 2.6-2.5.9-.9 2.5z", fill: "#ffffff", stroke: "none" })
        );
      }
      if (id === "audio") {
        return h("svg", base,
          h("rect", { x: 4.4, y: 9.6, width: 2.2, height: 4.8, rx: 1.1, fill: "#ffffff", fillOpacity: 0.72, stroke: "none" }),
          h("rect", { x: 7.9, y: 6.8, width: 2.2, height: 10.4, rx: 1.1, fill: "#ffffff", fillOpacity: 0.9, stroke: "none" }),
          h("rect", { x: 10.9, y: 4.4, width: 2.2, height: 15.2, rx: 1.1, fill: "#ffffff", stroke: "none" }),
          h("rect", { x: 13.9, y: 7.4, width: 2.2, height: 9.2, rx: 1.1, fill: "#ffffff", fillOpacity: 0.9, stroke: "none" }),
          h("rect", { x: 17.4, y: 9.8, width: 2.2, height: 4.4, rx: 1.1, fill: "#ffffff", fillOpacity: 0.72, stroke: "none" })
        );
      }
      if (id === "settings") {
        return h("svg", base,
          h("path", { d: "M12 3.8l7 4v8.4l-7 4-7-4V7.8z", fill: "#ffffff", fillOpacity: 0.92, stroke: "none" }),
          h("circle", { cx: 12, cy: 12, r: 3.1, fill: "#334155", stroke: "none" })
        );
      }
      return h("svg", base,
        h("path", { d: "M12 3.8l7.2 4.1v8.2L12 20.2l-7.2-4.1V7.9z", fill: "#ffffff", fillOpacity: 0.24, strokeWidth: 1.8 }),
        h("path", { d: "M12 3.8l7.2 4.1L12 12 4.8 7.9z", fill: "#ffffff", fillOpacity: 0.88, stroke: "none" }),
        h("path", { d: "M12 12v8.2", strokeWidth: 1.8 })
      );
    }

    var glyphs = new Map();
    function artGlyph(id) {
      if (!glyphs.has(id)) glyphs.set(id, semanticSvg(id));
      return glyphs.get(id);
    }

    function assign(target) {
      for (var index = 1; index < arguments.length; index += 1) {
        var source = arguments[index];
        if (!source) continue;
        var keys = Object.keys(source);
        for (var keyIndex = 0; keyIndex < keys.length; keyIndex += 1) {
          target[keys[keyIndex]] = source[keys[keyIndex]];
        }
      }
      return target;
    }

    /** 已启用的排前面，其次按标题；同状态保持名称顺序。 */
    var compareTitles;
    function sortMembers(list) {
      if (!compareTitles) compareTitles = new Intl.Collator("zh-Hans-CN").compare;
      return list.slice().sort(function (left, right) {
        if (left.enabled !== right.enabled) return left.enabled ? -1 : 1;
        return compareTitles(left.title, right.title);
      });
    }

    /**
     * FLIP：重排后用位移反向补偿再过渡回原位，让卡片"滑"过去而不是瞬移。
     *
     * 两个关键点（都是踩过的坑）：
     *  1. 位置一律用 `offsetTop` 量 —— `getBoundingClientRect().top` 会把正在播放的
     *     transform 和滚动位置一起算进去，导致 delta 累积、卡片来回乱跳；
     *  2. 只有拖动进行中才播放动画，其余渲染（搜索、展开、菜单）只更新快照，
     *     否则任何无关重渲染都会误判成"位移"并抖一下。
     *
     * @param refs - 保存每一行 DOM 的 ref map
     * @param previous - 上一帧的位置快照（会被就地更新）
     * @param active - 是否处于拖动中；false 时只记录位置
     */
    function animateReorder(refs, previous, active) {
      var measured = {};
      Object.keys(refs.current).forEach(function (id) {
        var element = refs.current[id];
        if (!element) return;
        measured[id] = typeof element.offsetTop === "number" ? element.offsetTop : 0;
      });
      if (!active) {
        /* 非拖动：只更新快照，并清掉上一轮可能残留的补偿位移，
           否则动画被打断的元素会永久停在半路上。 */
        Object.keys(refs.current).forEach(function (id) {
          var element = refs.current[id];
          if (element && element.style && element.style.transform) {
            element.style.transform = "";
            element.style.transition = "";
          }
        });
        previous.current = measured;
        return;
      }
      Object.keys(measured).forEach(function (id) {
        var last = previous.current[id];
        var next = measured[id];
        if (last === undefined || next === undefined) return;
        var delta = last - next;
        if (Math.abs(delta) < 3) return;
        var element = refs.current[id];
        if (!element || !element.style) return;
        element.style.transition = "none";
        element.style.transform = "translateY(" + delta + "px)";
        void element.offsetHeight;
        element.style.transition = "transform .2s cubic-bezier(.22,1,.36,1)";
        element.style.transform = "translateY(0)";
      });
      previous.current = measured;
    }

    // ── 渲染错误边界 ──────────────────────────────────────────────────
    class ErrorBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { error: null };
      }

      static getDerivedStateFromError(error) {
        return { error: error };
      }

      componentDidCatch(error, info) {
        try {
          console.error("[dsh-plugins-folders]", error, info);
        } catch (ignored) {
          /* ignore */
        }
      }

      render() {
        if (this.state.error) {
          return h(
            "div",
            { className: "pf-empty", style: { color: "var(--dsw-alias-state-error-primary)" } },
            text().crashed + String((this.state.error && this.state.error.message) || this.state.error)
          );
        }
        return this.props.children;
      }
    }

    // ── 分组面板（抽屉内容）──────────────────────────────────────────
    function FoldersPanel(props) {
      var copy = text();
      var scanState = useState(getInitialScan);
      var scan = scanState[0];
      var setScan = scanState[1];
      var onSummary = props && props.onSummary;
      useEffect(
        function () {
          if (typeof onSummary !== "function") return;
          var total = scan.items ? scan.items.length : 0;
          var enabled = 0;
          for (var i = 0; i < total; i += 1) {
            if (scan.items[i].enabled === true) enabled += 1;
          }
          onSummary({ enabled: enabled, total: total });
        },
        [scan.items, onSummary]
      );
      var budgetState = useState(FIRST_FRAME_ROWS);
      var renderBudget = budgetState[0];
      var setRenderBudget = budgetState[1];

      var storeState = useState(readStore);
      var store = storeState[0];
      var setStore = storeState[1];

      var reloadState = useState(0);
      var reload = reloadState[0];
      var setReload = reloadState[1];

      var collapsedState = useState({});
      var collapsed = collapsedState[0];
      var setCollapsed = collapsedState[1];

      var animTimersRef = useRef({});
      var cascadeGroupsState = useState({});
      var cascadeGroups = cascadeGroupsState[0];
      var setCascadeGroups = cascadeGroupsState[1];
      var impactGroupState = useState({});
      var impactGroup = impactGroupState[0];
      var setImpactGroup = impactGroupState[1];
      var impactSwitchState = useState({});
      var impactSwitch = impactSwitchState[0];
      var setImpactSwitch = impactSwitchState[1];

      var badIconsState = useState({});
      var badIcons = badIconsState[0];
      var setBadIcons = badIconsState[1];

      var menuState = useState(null);
      var menu = menuState[0];
      var setMenu = menuState[1];

      var selectedState = useState({});
      var selected = selectedState[0];
      var setSelected = selectedState[1];

      var busyState = useState({});
      var busy = busyState[0];
      var setBusy = busyState[1];

      var delayedBusyState = useState({});
      var delayedBusy = delayedBusyState[0];
      var setDelayedBusy = delayedBusyState[1];

      var rowSavedState = useState({});
      var rowSaved = rowSavedState[0];
      var setRowSaved = rowSavedState[1];

      var rowErrorsState = useState({});
      var rowErrors = rowErrorsState[0];
      var setRowErrors = rowErrorsState[1];

      var invalidFieldState = useState("");
      var invalidField = invalidFieldState[0];
      var setInvalidField = invalidFieldState[1];

      var flashCardState = useState("");
      var flashCard = flashCardState[0];
      var setFlashCard = flashCardState[1];

      var groupMixRef = useRef({});
      var aliveRef = useRef(true);
      useEffect(function () {
        aliveRef.current = true;
        return function () {
          aliveRef.current = false;
        };
      }, []);

      var noticeState = useState("");
      var notice = noticeState[0];
      var setNotice = noticeState[1];

      var askState = useState(null);
      var ask = askState[0];
      var setAsk = askState[1];

      var undoState = useState(null);
      var undo = undoState[0];
      var setUndo = undoState[1];

      var queryState = useState("");
      var query = queryState[0];
      var setQuery = queryState[1];

      var actionSeq = useRef(0);
      var savedTimers = useRef(new Map());
      var recordsState = useState(readRecords);
      var records = recordsState[0];
      var setRecords = recordsState[1];

      var creatingState = useState(false);
      var creating = creatingState[0];
      var setCreating = creatingState[1];

      var draftState = useState("");
      var draft = draftState[0];
      var setDraft = draftState[1];

      var renamingState = useState(null);
      var renamingId = renamingState[0];
      var setRenamingId = renamingState[1];

      var renameDraftState = useState("");
      var renameDraft = renameDraftState[0];
      var setRenameDraft = renameDraftState[1];

      var confirmState = useState(null);
      var confirmId = confirmState[0];
      var setConfirmId = confirmState[1];

      var folderDragState = useState(null);
      var folderDrag = folderDragState[0];
      var setFolderDrag = folderDragState[1];

      var folderRefs = useRef({});
      var dragEndedAt = useRef(0);
      var dragLastY = useRef(0);
      var dragLastSwap = useRef(0);

      useEffect(function () {
        var alive = true;
        if (reload === 0 && freshScan() && !scan.readOnly) {
          return function () {
            alive = false;
          };
        }
        setScan(function (previous) {
          if (previous.items && previous.items.length > 0) return previous;
          return { status: "loading", source: "", items: [], error: "", readOnly: false };
        });
        collect(reload > 0).then(function (result) {
          if (!alive || !result || result.seq !== requestSeq) return;
          if (result.source === "none") {
            try {
              console.error("[dsh-plugins-folders] 读取插件列表失败", result.error);
            } catch (ignored) {
              /* ignore */
            }
            setScan({ status: "error", source: "none", items: [], error: result.error || "unknown", readOnly: true });
            return;
          }
          setScan(function (previous) {
            if (result.seq !== requestSeq) return previous;
            var nextReadOnly = result.readOnly === true;
            if (
              previous.status === "ready" &&
              previous.source === result.source &&
              previous.readOnly === nextReadOnly &&
              scanItemsEqual(previous.items, result.items)
            ) {
              return previous;
            }
            return {
              status: "ready",
              source: result.source,
              items: result.items,
              error: "",
              readOnly: nextReadOnly,
            };
          });
        });
        return function () {
          alive = false;
        };
      }, [reload]);

      useEffect(
        function () {
          if (!menu) return undefined;
          var close = function () {
            setMenu(null);
          };
          var onPointerDown = function (event) {
            var target = event.target;
            if (target && typeof target.closest === "function" && target.closest(".pf-menu")) return;
            if (target && typeof target.closest === "function" && target.closest(".pf-picker")) return;
            close();
          };
          var onKey = function (event) {
            if (event.key === "Escape") {
              event.stopPropagation();
              close();
            }
          };
          document.addEventListener("mousedown", onPointerDown, true);
          document.addEventListener("keydown", onKey, true);
          window.addEventListener("resize", close);
          window.addEventListener("scroll", close, true);
          return function () {
            document.removeEventListener("mousedown", onPointerDown, true);
            document.removeEventListener("keydown", onKey, true);
            window.removeEventListener("resize", close);
            window.removeEventListener("scroll", close, true);
          };
        },
        [menu]
      );

      var commit = useCallback(function (next) {
        var normalized = normalize(next);
        setStore(normalized);
        writeStore(normalized);
      }, []);

      var folders = store.folders;
      var foldersListRef = useRef(folders);
      foldersListRef.current = folders;

      /* 抽屉里的文件夹卡片：长按拖动排序，与「插件分组管理」页同一套手感。 */
      useEffect(
        function () {
          if (!folderDrag) return undefined;
          var move = function (event) {
            var list = foldersListRef.current;
            var current = -1;
            for (var index = 0; index < list.length; index += 1) {
              if (list[index].id === folderDrag.id) {
                current = index;
                break;
              }
            }
            if (current < 0) return;

            /* 防抖：指针几乎没动就不重算；换位后冷却一会儿。 */
            if (Math.abs(event.clientY - dragLastY.current) < 4) return;
            var now = Date.now();
            if (now - dragLastSwap.current < 130) return;

            /* 槽位模型：slot = 指针越过了多少行的中线。
               越过 0 行 → 插到最前；越过 n 行 → 插到第 n 行之后。
               向下时 slot 会变大、向上时变小，两个方向用同一套判定。 */
            var slot = 0;
            var lastCrossed = null;
            var firstMid = null;
            for (var probe = 0; probe < list.length; probe += 1) {
              var element = folderRefs.current[list[probe].id];
              if (!element || typeof element.getBoundingClientRect !== "function") continue;
              var rect = element.getBoundingClientRect();
              var mid = rect.top + rect.height / 2;
              if (firstMid === null) firstMid = mid;
              if (event.clientY > mid) {
                slot = probe + 1;
                lastCrossed = mid;
              } else {
                break;
              }
            }

            /* slot 等于「原位」或「原位之后一位」都表示没变化 */
            if (slot === current || slot === current + 1) {
              dragLastY.current = event.clientY;
              return;
            }

            /* 死区：必须离最后越过的中线 14px 以上，避免临界点来回换 */
            var anchor = lastCrossed !== null ? lastCrossed : firstMid;
            if (anchor !== null) {
              var gap = lastCrossed !== null ? event.clientY - anchor : anchor - event.clientY;
              if (gap < 10) {
                dragLastY.current = event.clientY;
                return;
              }
            }

            var target = slot > current ? slot - 1 : slot;
            dragLastSwap.current = now;
            dragLastY.current = event.clientY;
            var next = list.slice();
            var moved = next.splice(current, 1)[0];
            next.splice(target, 0, moved);
            commit({ folders: next });
          };
          var stop = function () {
            dragEndedAt.current = Date.now();
            setFolderDrag(null);
          };
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", stop);
          window.addEventListener("pointercancel", stop);
          return function () {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", stop);
            window.removeEventListener("pointercancel", stop);
          };
        },
        [folderDrag, commit]
      );

      var folderRects = useRef({});
      var wasDraggingRef = useRef(false);
      useLayoutEffect(
        function () {
          var active = folderDrag !== null;
          if (!active && !wasDraggingRef.current) return;
          wasDraggingRef.current = active;
          animateReorder(folderRefs, folderRects, active);
        },
        [folderDrag, folders]
      );

      var known = useMemo(
        function () {
          var map = {};
          for (var index = 0; index < scan.items.length; index += 1) {
            map[scan.items[index].name] = scan.items[index];
          }
          return map;
        },
        [scan.items]
      );

      var groupedData = useMemo(
        function () {
          var byFolder = {};
          var assignedMap = {};
          for (var folderIndex = 0; folderIndex < folders.length; folderIndex += 1) {
            var folder = folders[folderIndex];
            var members = [];
            var folderItems = folder.items;
            for (var itemIndex = 0; itemIndex < folderItems.length; itemIndex += 1) {
              var itemName = folderItems[itemIndex];
              assignedMap[itemName] = true;
              var entry = known[itemName];
              if (entry) members.push(entry);
            }
            byFolder[folder.id] = sortMembers(members);
          }
          var looseList = sortMembers(
            scan.items.filter(function (item) {
              return !assignedMap[item.name];
            })
          );
          return { byFolder: byFolder, loose: looseList };
        },
        [folders, known, scan.items]
      );

      function membersOf(folder) {
        return groupedData.byFolder[folder.id] || [];
      }

      var loose = groupedData.loose;
      var needle = query.trim().toLowerCase();
      var searching = needle.length > 0;

      function matchItem(item) {
        var text = searchText.get(item);
        if (text === undefined) {
          text = (item.title + "\n" + item.name + "\n" + item.description).toLowerCase();
          searchText.set(item, text);
        }
        return text.indexOf(needle) >= 0;
      }

      var filteredView = useMemo(
        function () {
          var filteredByFolder = {};
          var visFolders = [];
          var count = 0;
          for (var i = 0; i < folders.length; i += 1) {
            var folder = folders[i];
            var rawMembers = groupedData.byFolder[folder.id] || [];
            var matched = searching ? rawMembers.filter(matchItem) : rawMembers;
            filteredByFolder[folder.id] = matched;
            if (!searching || matched.length > 0) {
              visFolders.push(folder);
              count += matched.length;
            }
          }
          var visLoose = searching ? loose.filter(matchItem) : loose;
          count += visLoose.length;
          var visRecords = searching
            ? records.filter(function (record) {
                return (record.title + "\n" + record.name).toLowerCase().indexOf(needle) >= 0;
              })
            : records;
          return {
            byFolder: filteredByFolder,
            visibleFolders: visFolders,
            visibleLoose: visLoose,
            visibleRecords: visRecords,
            visibleCount: count,
          };
        },
        [folders, groupedData, loose, needle, searching, records]
      );

      var visibleFolders = filteredView.visibleFolders;
      var visibleLoose = filteredView.visibleLoose;
      var visibleRecords = filteredView.visibleRecords;
      var visibleCount = filteredView.visibleCount;

      var totalOpenRows = useMemo(
        function () {
          if (scan.status !== "ready") return 0;
          var total = 0;
          for (var i = 0; i < visibleFolders.length; i += 1) {
            var folder = visibleFolders[i];
            var open = searching
              ? true
              : Object.prototype.hasOwnProperty.call(collapsed, folder.id)
                ? collapsed[folder.id] === true
                : false;
            if (open) total += (filteredView.byFolder[folder.id] || []).length;
          }
          var looseOpen = searching
            ? true
            : Object.prototype.hasOwnProperty.call(collapsed, "__loose")
              ? collapsed["__loose"] === true
              : true;
          if (looseOpen) total += visibleLoose.length;
          var removedOpen = searching
            ? true
            : Object.prototype.hasOwnProperty.call(collapsed, "__removed")
              ? collapsed["__removed"] === true
              : false;
          if (removedOpen) total += visibleRecords.length;
          return total;
        },
        [scan.status, visibleFolders, filteredView, visibleLoose, visibleRecords, collapsed, searching]
      );

      useEffect(
        function () {
          if (scan.status !== "ready" || renderBudget >= totalOpenRows) return undefined;
          var rafId = 0;
          var schedule =
            typeof window.requestAnimationFrame === "function"
              ? window.requestAnimationFrame
              : function (cb) {
                  return setTimeout(cb, 16);
                };
          var cancel =
            typeof window.cancelAnimationFrame === "function"
              ? window.cancelAnimationFrame
              : clearTimeout;
          rafId = schedule(function () {
            setRenderBudget(function (prev) {
              return prev >= totalOpenRows ? prev : Math.min(totalOpenRows, prev + CHUNK_ROWS);
            });
          });
          return function () {
            cancel(rafId);
          };
        },
        [scan.status, renderBudget, totalOpenRows]
      );

      var selectedNames = Object.keys(selected).filter(function (name) {
        return selected[name] === true && known[name] !== undefined;
      });

      // ── 开关与批量（DawnUI 乐观界面 + 300ms 延迟 spinner + 失败回滚重试） ──
      function patchScanEnabled(updatesMap) {
        function patch(previous) {
          if (!previous) return previous;
          var changed = false;
          var nextItems = previous.items.map(function (item) {
            if (!Object.prototype.hasOwnProperty.call(updatesMap, item.name)) return item;
            var nextVal = updatesMap[item.name] === true;
            if (item.enabled === nextVal) return item;
            changed = true;
            return assign({}, item, { enabled: nextVal });
          });
          return changed ? assign({}, previous, { items: nextItems }) : previous;
        }
        scanCache = patch(scanCache);
        if (aliveRef.current) setScan(patch);
      }

      function markRowSaved(name) {
        clearTimeout(savedTimers.current.get(name));
        setRowSaved(function (prev) {
          var next = assign({}, prev);
          next[name] = true;
          return next;
        });
        savedTimers.current.set(name, setTimeout(function () {
          savedTimers.current.delete(name);
          if (!aliveRef.current) return;
          setRowSaved(function (prev) {
            if (!prev[name]) return prev;
            var next = assign({}, prev);
            delete next[name];
            return next;
          });
        }, 1200));
      }

      function triggerInvalid(fieldKey) {
        setInvalidField(fieldKey);
        setTimeout(function () {
          if (!aliveRef.current) return;
          setInvalidField(function (prev) {
            return prev === fieldKey ? "" : prev;
          });
        }, 360);
      }

      function triggerCardFlash(cardKey) {
        setFlashCard(cardKey);
        setTimeout(function () {
          if (!aliveRef.current) return;
          setFlashCard(function (prev) {
            return prev === cardKey ? "" : prev;
          });
        }, 550);
      }

      function isReserved(name) {
        return reserved.has(name);
      }

      function canWrite() {
        return scan.status === "ready" && !scan.readOnly && scanCache && !scanCache.readOnly;
      }

      function enqueueWrite(names, run, optimistic) {
        if (!canWrite() || !names.length || names.some(isReserved)) return;
        var id = ++actionSeq.current;
        var pending = {};
        names.forEach(function (name) {
          reserved.add(name);
          pending[name] = true;
        });
        function clear(prev) {
          var next = assign({}, prev);
          names.forEach(function (name) { delete next[name]; });
          return next;
        }
        function latest() {
          return aliveRef.current && actionSeq.current === id;
        }
        setNotice("");
        setAsk(null);
        setBusy(function (prev) { return assign({}, prev, pending); });
        var timer;
        if (optimistic) {
          optimistic();
          timer = setTimeout(function () {
            if (aliveRef.current) setDelayedBusy(function (prev) { return assign({}, prev, pending); });
          }, 300);
        }
        var job = writeQueue.then(function () {
          return run(latest);
        }).finally(function () {
          clearTimeout(timer);
          names.forEach(function (name) { reserved.delete(name); });
          if (!aliveRef.current) return;
          setBusy(clear);
          if (optimistic) setDelayedBusy(clear);
          if (latest()) setSelected({});
        });
        // A rejected job must never poison the next one.
        writeQueue = job.catch(function () {});
        return job;
      }

      function applyStates(pairs, undoable) {
        var before = Object.create(null);
        var updates = Object.create(null);
        pairs.forEach(function (pair) {
          var item = known[pair.name];
          if (!item || item.readOnly || scan.readOnly) return;
          before[pair.name] = item.enabled === true;
          updates[pair.name] = pair.enabled === true;
        });
        var names = Object.keys(updates);
        return enqueueWrite(names, async function (latest) {
          var failures = [];
          var changed = Object.create(null);
          var restart = false;
          for (let name of names) {
            if (before[name] === updates[name]) continue;
            try {
              if (!canWrite()) throw new Error(copy.staleScan);
              var result = await callSetEnabled(name, updates[name]);
              if (result.application === "restart-required") restart = true;
              if (undoable && result.changed === true) changed[name] = before[name];
              if (aliveRef.current) markRowSaved(name);
            } catch (error) {
              var message = String((error && error.message) || error || "unknown");
              failures.push(name + "：" + message);
              patchScanEnabled({ [name]: before[name] });
              if (!aliveRef.current) continue;
              const rowError = { [name]: { message: message, targetEnabled: updates[name] } };
              setRowErrors(function (prev) { return assign({}, prev, rowError); });
            }
          }
          if (!latest()) return;
          var completed = Object.keys(changed);
          if (completed.length) {
            setUndo({ kind: "toggle", names: completed, from: changed, count: completed.length });
          }
          var messages = failures.slice(0, 3);
          if (restart) messages.push(copy.restartHint);
          if (messages.length) setNotice(messages.join("；") + (failures.length > 3 ? "；…" : ""));
        }, function () {
          setUndo(null);
          patchScanEnabled(updates);
          setRowErrors(function (prev) {
            var next = assign({}, prev);
            names.forEach(function (name) { delete next[name]; });
            return next;
          });
        });
      }

      function applyBatch(names, enabled) {
        return applyStates(names.map(function (name) {
          return { name: name, enabled: enabled };
        }), true);
      }

      function toggleOne(item) {
        if (item.readOnly || scan.readOnly) return;
        setImpactSwitch(function (prev) {
          var next = assign({}, prev);
          next[item.name] = true;
          return next;
        });
        setTimeout(function () {
          if (!aliveRef.current) return;
          setImpactSwitch(function (prev) {
            if (!prev[item.name]) return prev;
            var next = assign({}, prev);
            delete next[item.name];
            return next;
          });
        }, 380);
        applyBatch([item.name], !item.enabled);
      }

      /** DawnUI 三态循环：mixed（记下组合）→ all → none → 恢复原 mixed（若有）。 */
      function toggleGroup(groupId, members) {
        var targets = members.filter(function (member) {
          return !member.readOnly;
        });
        if (!canWrite() || !targets.length || targets.some(function (m) { return isReserved(m.name); })) return;
        var enabledCount = 0;
        for (var i = 0; i < targets.length; i += 1) {
          if (targets[i].enabled === true) enabledCount += 1;
        }
        var allOn = enabledCount === targets.length;
        var noneOn = enabledCount === 0;
        if (!allOn && !noneOn) {
          var savedMix = {};
          targets.forEach(function (m) {
            savedMix[m.name] = m.enabled === true;
          });
          groupMixRef.current[groupId] = savedMix;
          applyBatch(
            targets.map(function (m) {
              return m.name;
            }),
            true
          );
          return;
        }
        if (allOn) {
          applyBatch(
            targets.map(function (m) {
              return m.name;
            }),
            false
          );
          return;
        }
        var mem = groupMixRef.current[groupId];
        if (mem) {
          var pairs = [];
          targets.forEach(function (m) {
            pairs.push({ name: m.name, enabled: mem[m.name] === true });
          });
          delete groupMixRef.current[groupId];
          applyStates(pairs, true);
          return;
        }
        applyBatch(
          targets.map(function (m) {
            return m.name;
          }),
          true
        );
      }

      function isOpen(groupId) {
        if (query.trim()) return true;
        if (Object.prototype.hasOwnProperty.call(collapsed, groupId)) return collapsed[groupId] === true;
        /* 文件夹默认收起，「未分类」默认展开 */
        return groupId === "__loose";
      }

      function toggleCollapse(groupId) {
        var currentlyOpen = isOpen(groupId);
        var nextOpen = !currentlyOpen;
        if (animTimersRef.current[groupId]) {
          clearTimeout(animTimersRef.current[groupId]);
          delete animTimersRef.current[groupId];
        }
        setCollapsed(function (previous) {
          var next = assign({}, previous);
          next[groupId] = nextOpen;
          return next;
        });
        setImpactGroup(function (prev) {
          var next = assign({}, prev);
          next[groupId] = nextOpen ? "open" : "close";
          return next;
        });
        if (nextOpen) {
          setCascadeGroups(function (prev) {
            var next = assign({}, prev);
            next[groupId] = true;
            return next;
          });
        }
        animTimersRef.current[groupId] = setTimeout(function () {
          if (!aliveRef.current) return;
          setImpactGroup(function (prev) {
            if (!prev[groupId]) return prev;
            var next = assign({}, prev);
            delete next[groupId];
            return next;
          });
          setCascadeGroups(function (prev) {
            if (!prev[groupId]) return prev;
            var next = assign({}, prev);
            delete next[groupId];
            return next;
          });
        }, 560);
      }

      /** 卡片上长按 320ms 进入拖动；行内按钮/输入框/开关不触发。 */
      function startFolderPress(folder, event) {
        if (event.button !== undefined && event.button !== 0) return;
        var target = event.target;
        if (
          target &&
          typeof target.closest === "function" &&
          target.closest(".pf-row, .pf-btn, .pf-picker, .pf-switch, .pf-check, input, textarea, button")
        ) {
          return;
        }
        var startX = event.clientX;
        var startY = event.clientY;
        var fired = false;
        var timer = setTimeout(function () {
          fired = true;
          dragLastY.current = startY;
          dragLastSwap.current = 0;
          setFolderDrag({ id: folder.id });
        }, 320);
        var detach = function () {
          clearTimeout(timer);
          window.removeEventListener("pointermove", maybeCancel);
          window.removeEventListener("pointerup", detach);
          window.removeEventListener("pointercancel", detach);
        };
        var maybeCancel = function (moveEvent) {
          if (fired) return;
          if (Math.abs(moveEvent.clientX - startX) > 8 || Math.abs(moveEvent.clientY - startY) > 8) detach();
        };
        window.addEventListener("pointermove", maybeCancel);
        window.addEventListener("pointerup", detach);
        window.addEventListener("pointercancel", detach);
      }

      function toggleSelect(name) {
        setSelected(function (previous) {
          var next = assign({}, previous);
          if (previous[name] === true) delete next[name];
          else next[name] = true;
          return next;
        });
      }

      function selectAllVisible() {
        var next = {};
        visibleFolders.forEach(function (folder) {
          membersOf(folder)
            .filter(matchItem)
            .forEach(function (member) {
              if (!member.readOnly) next[member.name] = true;
            });
        });
        visibleLoose.forEach(function (member) {
          if (!member.readOnly) next[member.name] = true;
        });
        setSelected(next);
      }

      function createFolder() {
        var name = draft.trim();
        if (!name) {
          triggerInvalid("create");
          return;
        }
        var createdId = newId();
        commit({ folders: folders.concat([{ id: createdId, name: name, items: [] }]) });
        setDraft("");
        setCreating(false);
        triggerCardFlash(createdId);
      }

      function renameFolder(id) {
        var name = renameDraft.trim();
        if (!name) {
          triggerInvalid(id);
          return;
        }
        commit({
          folders: folders.map(function (folder) {
            return folder.id === id ? { id: folder.id, name: name, items: folder.items } : folder;
          }),
        });
        setRenamingId(null);
        setRenameDraft("");
        triggerCardFlash(id);
      }

      function deleteFolder(id) {
        commit({
          folders: folders.filter(function (folder) {
            return folder.id !== id;
          }),
        });
        setConfirmId(null);
        if (menu && menu.folderId === id) setMenu(null);
      }

      function currentFolderOf(name) {
        for (var index = 0; index < folders.length; index += 1) {
          if (folders[index].items.indexOf(name) >= 0) return folders[index].id;
        }
        return "";
      }

      /** 移动一批插件到目标分组，并记录操作前的归属供撤销。 */
      function applyMove(names, folderId) {
        if (names.length === 0) return;
        var from = {};
        names.forEach(function (name) {
          from[name] = currentFolderOf(name);
        });
        commit({
          folders: folders.map(function (folder) {
            var kept = folder.items.filter(function (entry) {
              return names.indexOf(entry) < 0;
            });
            if (folder.id === folderId) {
              names.forEach(function (name) {
                if (kept.indexOf(name) < 0) kept.push(name);
              });
            }
            return { id: folder.id, name: folder.name, items: kept };
          }),
        });
        setAsk(null);
        setMenu(null);
        setSelected({});
        actionSeq.current += 1;
        setUndo({ kind: "move", names: names.slice(), from: from, count: names.length });
      }

      /** 撤销移动：把每个插件放回它原来的分组（"" 表示未分类）。 */
      function restorePlacement(assignment) {
        var names = Object.keys(assignment);
        commit({
          folders: folders.map(function (folder) {
            var kept = folder.items.filter(function (entry) {
              return assignment[entry] === undefined;
            });
            names.forEach(function (name) {
              if ((assignment[name] || "") === folder.id && kept.indexOf(name) < 0) kept.push(name);
            });
            return { id: folder.id, name: folder.name, items: kept };
          }),
        });
        setUndo(null);
      }

      function undoLast() {
        var action = undo;
        if (!action || reserved.size || (action.kind === "toggle" && !canWrite())) return;
        setUndo(null);
        if (action.kind === "toggle") {
          applyStates(
            action.names.map(function (name) {
              return { name: name, enabled: action.from[name] === true };
            }),
            null
          );
          return;
        }
        restorePlacement(action.from);
      }

      // Persist each snapshot before invoking the destructive RPC, even if this panel unmounts.
      async function removeRecorded(manager, bundle) {
        var name = bundle.name;
        var item = known[name];
        if (bundle.installed === false || bundle.readOnlyReason || bundle.removable === false ||
            item.version !== (bundle.version || "")) throw new Error(copy.refreshBeforeRemove);
        var entry = historyEntry(bundle, item);
        var previous = loadRecords();
        var kept = previous.filter(function (row) { return row.name !== name; });
        setRecords(writeRecords([entry].concat(kept)));
        var answer = await manager.removeBundle(name);
        var result = answer && answer.value;
        if (answer && answer.ok === true && result && result.changed === true && !result.error &&
            (result.application === "applied" || result.application === "restart-required")) return;
        // An interrupted RPC may have committed. Keep the recovery record unless failure is explicit.
        if (result && result.changed === false) {
          var latest = loadRecords();
          var index = latest.findIndex(function (row) { return row.name === name && row.at === entry.at; });
          if (index >= 0) {
            latest.splice(index, 1, ...previous.filter(function (row) { return row.name === name; }));
            setRecords(writeRecords(latest));
          }
        }
        throw new Error(copy.refreshBeforeRemove);
      }

      async function applyRemove(names) {
        var manager = getManager();
        var targets = names.filter(function (name) {
          var item = known[name];
          return name !== SELF && item && !item.readOnly && !scan.readOnly;
        });
        setAsk(null);
        targets = Array.from(new Set(targets));
        var job = enqueueWrite(targets, function (latest) {
          return removeTargets(manager, targets, latest);
        });
        if (job) setUndo(null);
        return job;
      }

      async function removeTargets(manager, targets, latest) {
        var failures = [];
        var succeeded = [];
        try {
          if (typeof manager.removeBundle !== "function") throw new Error();
          var live = unwrapRemote(await manager.listBundles({ names: targets }));
          for (var name of targets) {
            try {
              var matches = live.filter(function (bundle) { return bundle.name === name; });
              if (!canWrite() || matches.length !== 1) throw new Error();
              await removeRecorded(manager, matches[0]);
              succeeded.push(name);
            } catch (error) {
              failures.push(name);
            }
          }
          if (succeeded.length) {
            commit({
              folders: readStore().folders.map(function (folder) {
                return {
                  id: folder.id,
                  name: folder.name,
                  items: folder.items.filter(function (entry) {
                    return succeeded.indexOf(entry) < 0;
                  }),
                };
              }),
            });
          }
          if (latest()) setNotice(failures.length ? copy.refreshBeforeRemove + failures.join(", ") : copy.uninstallRecorded);
        } catch (error) {
          if (latest()) setNotice(copy.refreshBeforeRemove + targets.join(", "));
        } finally {
          setReload(function (value) { return value + 1; });
        }
      }

      async function reinstall(record) {
        var plan = Object.prototype.hasOwnProperty.call(record, "plan") && record.plan;
        if (!plan) {
          setNotice(copy.chooseSource);
          return;
        }
        return enqueueWrite([record.name], function (latest) {
          if (canWrite()) return installTarget(record, plan, latest);
        });
      }

      async function installTarget(record, plan, latest) {
        try {
          var result = await installRecorded(getManager(), record, plan);
          var next = loadRecords().filter(function (entry) {
            return entry.name !== record.name || entry.at !== record.at ||
              entry.spec !== record.spec || entry.version !== record.version;
          });
          setRecords(writeRecords(next));
          if (latest() && result.application === "restart-required") setNotice(copy.restartHint);
        } catch (error) {
          if (latest()) setNotice(record.name + " · " + copy.installUnverified);
        } finally {
          setReload(function (value) { return value + 1; });
        }
      }

      function forgetRecord(name) {
        if (isReserved(name)) return;
        try {
          setRecords(writeRecords(loadRecords().filter(function (record) { return record.name !== name; })));
        } catch (error) {
          setNotice(copy.historyError);
        }
      }

      function runAsk() {
        if (!ask) return;
        if (ask.kind === "toggle") applyBatch(ask.names, ask.enabled === true);
        else if (ask.kind === "remove") applyRemove(ask.names);
        else applyMove(ask.names, ask.folderId || null);
      }

      function estimateMenuHeight(itemCount) {
        return Math.min(itemCount * 31 + 12, 268);
      }

      /** 统一摆位：下方放不下就翻到上方，并记录方向供箭头与动画使用。 */
      function placeMenu(options, rect) {
        var width = options.width || 200;
        var height = options.height || 200;
        var left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
        var above = rect.bottom + 6 + height > window.innerHeight - 8;
        var top = above ? Math.max(8, rect.top - 6 - height) : rect.bottom + 6;
        return assign({}, options, {
          left: left,
          top: top,
          width: width,
          height: height,
          placement: above ? "up" : "down",
        });
      }

      function openMenu(item, folderId, event) {
        event.stopPropagation();
        if (menu && menu.kind !== "context" && menu.batch !== true && menu.name === item.name) {
          setMenu(null);
          return;
        }
        setMenu(
          placeMenu(
            {
              kind: "folder",
              name: item.name,
              folderId: folderId || "",
              batch: false,
              width: 200,
              height: estimateMenuHeight(1 + Math.max(1, folders.length)),
            },
            event.currentTarget.getBoundingClientRect()
          )
        );
      }

      function openBatchMenu(event) {
        event.stopPropagation();
        if (menu && menu.batch === true) {
          setMenu(null);
          return;
        }
        setMenu(
          placeMenu(
            {
              kind: "folder",
              name: null,
              folderId: "",
              batch: true,
              width: 200,
              height: estimateMenuHeight(1 + Math.max(1, folders.length)),
            },
            event.currentTarget.getBoundingClientRect()
          )
        );
      }

      function openContextMenu(item, event) {
        event.preventDefault();
        event.stopPropagation();
        var width = 188;
        var height = 92;
        setMenu(
          placeMenu(
            { kind: "context", name: item.name, folderId: "", batch: false, width: width, height: height },
            { left: event.clientX, right: event.clientX + width, top: event.clientY, bottom: event.clientY }
          )
        );
      }

      function folderLabel(folderId) {
        if (!folderId) return copy.unclassified;
        for (var index = 0; index < folders.length; index += 1) {
          if (folders[index].id === folderId) return folders[index].name;
        }
        return copy.unclassified;
      }

      function openItemDetail(item, event) {
        if (event) event.stopPropagation();
        if (Date.now() - dragEndedAt.current < 400) return;
        if (!item || typeof item.name !== "string" || !item.name) return;
        openPluginDetail(item.name);
      }

      function artworkTile(item, onOpen) {
        var clickable = typeof onOpen === "function" && item && typeof item.name === "string" && item.name.length > 0;
        var tag = clickable ? "button" : "span";
        var baseProps = clickable
          ? {
              type: "button",
              className: "pf-art pf-art-link",
              title: item.name,
              "aria-label": item.title,
              onClick: onOpen,
            }
          : { className: "pf-art", "aria-hidden": true };
        if (item.icon && badIcons[item.name] !== true) {
          return h(
            tag,
            baseProps,
            h("img", {
              src: item.icon,
              alt: "",
              loading: "lazy",
              decoding: "async",
              draggable: false,
              onError: function () {
                setBadIcons(function (previous) {
                  if (previous[item.name] === true) return previous;
                  var next = assign({}, previous);
                  next[item.name] = true;
                  return next;
                });
              },
            })
          );
        }
        var spec = pickSemanticArt(item);
        return h(
          tag,
          assign({}, baseProps, {
            "data-gen": "true",
            "data-art-kind": spec.id,
            style: { "--pf-g1": spec.g1, "--pf-g2": spec.g2 },
          }),
          artGlyph(spec.id)
        );
      }

      function highlightText(source) {
        if (!searching || !source) return source;
        var lower = source.toLowerCase();
        var at = lower.indexOf(needle);
        if (at < 0) return source;
        return [
          source.slice(0, at),
          h("mark", { key: "hl", className: "pf-hl" }, source.slice(at, at + needle.length)),
          source.slice(at + needle.length),
        ];
      }

      function renderRow(item, currentFolderId, rowIndex) {
        var open = menu !== null && menu.kind !== "context" && menu.batch !== true && menu.name === item.name;
        var pending = busy[item.name] === true;
        var slowPending = delayedBusy[item.name] === true;
        var saved = rowSaved[item.name] === true;
        var rowErr = rowErrors[item.name] || null;
        var locked = item.readOnly || scan.readOnly;
        var cascadeIdx = typeof rowIndex === "number" ? Math.min(rowIndex, 10) : 0;
        return h(
          "div",
          {
            key: item.name,
            className: "pf-row",
            style: { "--pf-i": String(cascadeIdx) },
            "data-enabled": item.enabled ? "true" : "false",
            "data-flash": saved ? "true" : "false",
            "data-error": rowErr ? "true" : "false",
            title: copy.manageRow,
            onContextMenu: function (event) {
              openContextMenu(item, event);
            },
          },
          h("input", {
            type: "checkbox",
            className: "pf-check",
            checked: selected[item.name] === true,
            disabled: locked,
            "aria-label": item.title,
            onChange: function () {
              toggleSelect(item.name);
            },
          }),
          artworkTile(item, function (event) {
            openItemDetail(item, event);
          }),
          h(
            "div",
            { className: "pf-main" },
            h(
              "div",
              { className: "pf-title-line" },
              h(
                "button",
                {
                  type: "button",
                  className: "pf-title pf-title-link",
                  title: item.name,
                  onClick: function (event) {
                    openItemDetail(item, event);
                  },
                },
                highlightText(item.title)
              ),
              item.version ? h("span", { className: "pf-ver" }, "v" + item.version) : null,
              slowPending
                ? h("span", { className: "pf-row-status", "aria-label": copy.busy }, h("span", { className: "pf-spinner" }))
                : saved
                  ? h("span", { className: "pf-saved-badge", "aria-label": copy.done, title: copy.done }, savedTickIcon())
                  : null
            ),
            item.description ? h("div", { className: "pf-desc" }, item.description) : null,
            rowErr
              ? h(
                  "div",
                  { className: "pf-row-err" },
                  h("span", null, rowErr.message),
                  h(
                    "button",
                    {
                      type: "button",
                      className: "pf-retry-link",
                      disabled: pending || locked,
                      onClick: function (event) {
                        event.stopPropagation();
                        applyBatch([item.name], rowErr.targetEnabled);
                      },
                    },
                    copy.retry
                  )
                )
              : null
          ),
          h("button", {
            type: "button",
            className: "pf-switch",
            role: "switch",
            "aria-checked": item.enabled ? "true" : "false",
            "data-impact": impactSwitch[item.name] ? "true" : "false",
            disabled: locked || pending,
            title: scan.readOnly ? copy.staleScan : locked ? copy.readOnly : pending ? copy.busy : item.enabled ? copy.disable : copy.enable,
            "aria-label": (item.enabled ? copy.disable : copy.enable) + " · " + item.title,
            onClick: function () {
              toggleOne(item);
            },
          }),
          h(
            "button",
            {
              type: "button",
              className: "pf-picker",
              "data-open": open ? "true" : "false",
              "data-placement": open ? menu.placement || "down" : "down",
              "aria-haspopup": "menu",
              "aria-expanded": open ? "true" : "false",
              title: copy.moveTo,
              onClick: function (event) {
                openMenu(item, currentFolderId, event);
              },
            },
            h("span", { className: "pf-picker-label" }, folderLabel(currentFolderId)),
            h("span", { className: "pf-picker-caret", "aria-hidden": true }, chevronDown())
          )
        );
      }

      /** 长按拖动刚结束时浏览器还会补一个 click，别让它顺手把分组折叠了。 */
      function guardedToggle(groupId) {
        if (Date.now() - dragEndedAt.current < 400) return;
        toggleCollapse(groupId);
      }

      var rowBudgetRemaining = renderBudget;

      function takeSlice(list) {
        if (rowBudgetRemaining <= 0) return [];
        if (list.length <= rowBudgetRemaining) {
          rowBudgetRemaining -= list.length;
          return list;
        }
        var slice = list.slice(0, rowBudgetRemaining);
        rowBudgetRemaining = 0;
        return slice;
      }

      var cardOrder = 0;

      function renderGroup(groupId, name, members, actions, emptyText, currentFolderId) {
        var open = isOpen(groupId);
        var reducedMotion = isReducedMotion(props && props.motionMode);
        var manageable = members.filter(function (member) {
          return !member.readOnly;
        });
        var enabledCount = 0;
        for (var mIdx = 0; mIdx < manageable.length; mIdx += 1) {
          if (manageable[mIdx].enabled === true) enabledCount += 1;
        }
        var allOn = manageable.length > 0 && enabledCount === manageable.length;
        var someOn = !allOn && enabledCount > 0;
        var ratio = manageable.length > 0 ? enabledCount / manageable.length : 0;
        var shownMembers = open ? takeSlice(members) : [];
        var ci = Math.min(cardOrder, 6);
        cardOrder += 1;
        return h(
          "section",
          {
            key: groupId,
            className: "pf-card",
            style: { "--pf-ci": String(ci) },
            "data-open": open ? "true" : "false",
            "data-cascade": cascadeGroups[groupId] ? "true" : "false",
            "data-impact": impactGroup[groupId] || "",
            "data-flash": flashCard === groupId ? "true" : "false",
          },
          h(
            "div",
            { className: "pf-card-head" },
            h(
              "button",
              {
                type: "button",
                className: "pf-icon-btn",
                "aria-expanded": open ? "true" : "false",
                title: open ? copy.collapse : copy.expand,
                "aria-label": open ? copy.collapse : copy.expand,
                onClick: function (event) {
                  event.stopPropagation();
                  guardedToggle(groupId);
                },
              },
              h("span", { className: "pf-caret", "aria-hidden": true }, caretIcon())
            ),
            h("span", { className: "pf-folder", "aria-hidden": true }, folderGlyph()),
            h(
              "span",
              {
                className: "pf-card-title",
                title: name,
                onClick: function () {
                  guardedToggle(groupId);
                },
              },
              name
            ),
            h(
              "span",
              { className: "pf-count", "data-state": allOn ? "all" : someOn ? "some" : "none" },
              manageable.length > 0 ? h("span", { className: "pf-count-dot", "aria-hidden": true }) : null,
              manageable.length > 0
                ? enabledCount + "/" + members.length + " " + copy.count
                : members.length + " " + copy.count
            ),
            h("span", { style: { flex: "1 1 auto" } }),
            h(
              "button",
              {
                type: "button",
                className: "pf-group-check",
                role: "checkbox",
                style: { "--pf-ratio": String(ratio) },
                "data-state": allOn ? "all" : someOn ? "some" : "none",
                "aria-checked": allOn ? "true" : someOn ? "mixed" : "false",
                disabled: manageable.length === 0 || scan.readOnly || (reserved.size > 0 &&
                  manageable.some(function (member) { return isReserved(member.name); })),
                title: allOn ? copy.groupOff : copy.groupOn,
                "aria-label": allOn ? copy.groupOff : copy.groupOn,
                onClick: function (event) {
                  event.stopPropagation();
                  toggleGroup(groupId, members);
                },
              },
              groupCheckGlyph()
            ),
            actions
              ? h(
                  "div",
                  {
                    style: { display: "flex", gap: "2px", alignItems: "center" },
                    onClick: function (event) {
                      event.stopPropagation();
                    },
                  },
                  actions
                )
              : null
          ),
          h(
            SpringFolderBody,
            { open: open, reduced: reducedMotion },
            function () {
              if (!members.length) return h("div", { className: "pf-empty" }, emptyText);
              var rows = open ? shownMembers : members.slice(0, 20);
              return h("div", { className: "pf-rows" }, rows.map(function (member, idx) {
                return renderRow(member, currentFolderId, idx);
              }));
            }
          )
        );
      }

      function renderFolder(folder) {
        var members = filteredView.byFolder[folder.id] || [];
        var renaming = renamingId === folder.id;
        var confirming = confirmId === folder.id;
        var actions = renaming
          ? [
              h("input", {
                key: "input",
                className: "pf-input",
                "data-invalid": invalidField === folder.id ? "true" : "false",
                value: renameDraft,
                autoFocus: true,
                style: { width: "112px", fontSize: "11.5px", padding: "3px 6px" },
                onClick: function (event) {
                  event.stopPropagation();
                },
                onChange: function (event) {
                  setRenameDraft(event.target.value);
                },
                onKeyDown: function (event) {
                  event.stopPropagation();
                  if (event.key === "Enter") renameFolder(folder.id);
                  if (event.key === "Escape") setRenamingId(null);
                },
              }),
              h(
                "button",
                {
                  key: "ok",
                  type: "button",
                  className: "pf-btn-primary",
                  style: { padding: "3px 8px", fontSize: "11.5px" },
                  onClick: function () {
                    renameFolder(folder.id);
                  },
                },
                copy.save
              ),
              h(
                "button",
                {
                  key: "cancel",
                  type: "button",
                  className: "pf-btn",
                  style: { padding: "3px 8px", fontSize: "11.5px" },
                  onClick: function () {
                    setRenamingId(null);
                  },
                },
                copy.cancel
              ),
            ]
          : [
              h(
                "button",
                {
                  key: "rename",
                  type: "button",
                  className: "pf-icon-btn",
                  title: copy.rename,
                  "aria-label": copy.rename,
                  onClick: function () {
                    setRenamingId(folder.id);
                    setRenameDraft(folder.name);
                    setConfirmId(null);
                  },
                },
                pencilIcon()
              ),
              confirming
                ? h(
                    "button",
                    {
                      key: "confirm",
                      type: "button",
                      className: "pf-btn-danger",
                      style: { padding: "3px 8px", fontSize: "11.5px" },
                      onClick: function () {
                        deleteFolder(folder.id);
                      },
                    },
                    copy.confirmRemove
                  )
                : h(
                    "button",
                    {
                      key: "delete",
                      type: "button",
                      className: "pf-icon-btn",
                      title: copy.remove,
                      "aria-label": copy.remove,
                      onClick: function () {
                        setConfirmId(folder.id);
                        setRenamingId(null);
                      },
                    },
                    trashIcon()
                  ),
            ];
        var dragging = folderDrag !== null && folderDrag.id === folder.id;
        return h(
          "div",
          {
            key: folder.id,
            ref: function (element) {
              folderRefs.current[folder.id] = element;
            },
            className: "pf-drag-wrap",
            "data-dragging": dragging ? "true" : "false",
            onPointerDown: function (event) {
              startFolderPress(folder, event);
            },
          },
          renderGroup(folder.id, folder.name, members, actions, copy.emptyFolder, folder.id)
        );
      }

      function renderRecord(record) {
        return h(
          "div",
          { key: record.name, className: "pf-row" },
          artworkTile(record),
          h(
            "div",
            { className: "pf-main" },
            h(
              "div",
              { className: "pf-title-line" },
              h("span", { className: "pf-title", title: record.name }, record.title),
              record.version ? h("span", { className: "pf-ver" }, "v" + record.version) : null
            ),
            h("div", { className: "pf-desc" }, record.spec || copy.chooseSource)
          ),
          h(
            "button",
            {
              type: "button",
              className: "pf-btn-primary",
              disabled: scan.readOnly || !record.spec || busy[record.name] === true,
              title: record.spec ? copy.reinstallHint : copy.chooseSource,
              onClick: function () {
                reinstall(record);
              },
            },
            copy.reinstall
          ),
          h(
            "button",
            {
              type: "button",
              className: "pf-btn",
              disabled: busy[record.name] === true,
              onClick: function () {
                forgetRecord(record.name);
              },
            },
            copy.removeRecord
          )
        );
      }

      function renderUninstalled() {
        if (records.length === 0 || visibleRecords.length === 0) return null;
        var open = isOpen("__removed");
        var shownRecords = open ? takeSlice(visibleRecords) : visibleRecords.slice(0, 20);
        var reducedMotion = isReducedMotion(props && props.motionMode);
        var ci = Math.min(cardOrder, 6);
        cardOrder += 1;
        return h(
          "section",
          {
            key: "__removed",
            className: "pf-card",
            style: { "--pf-ci": String(ci) },
            "data-open": open ? "true" : "false",
            "data-cascade": cascadeGroups["__removed"] ? "true" : "false",
            "data-impact": impactGroup["__removed"] || "",
          },
          h(
            "div",
            { className: "pf-card-head" },
            h(
              "button",
              {
                type: "button",
                className: "pf-icon-btn",
                "aria-expanded": open ? "true" : "false",
                title: open ? copy.collapse : copy.expand,
                "aria-label": open ? copy.collapse : copy.expand,
                onClick: function (event) {
                  event.stopPropagation();
                  toggleCollapse("__removed");
                },
              },
              h("span", { className: "pf-caret", "aria-hidden": true }, caretIcon())
            ),
            h(
              "span",
              { className: "pf-folder", style: { color: "var(--dsw-alias-label-secondary)" }, "aria-hidden": true },
              trashIcon()
            ),
            h(
              "span",
              { className: "pf-card-title", title: copy.uninstalled, onClick: function () { toggleCollapse("__removed"); } },
              copy.uninstalled
            ),
            h("span", { className: "pf-count" }, visibleRecords.length + " " + copy.count)
          ),
          h(
            SpringFolderBody,
            { open: open, reduced: reducedMotion },
            function () {
              return h("div", { className: "pf-rows" }, shownRecords.map(renderRecord));
            }
          )
        );
      }

      function renderMenu() {
        if (!menu) return null;
        var batch = menu.batch === true;
        if (menu.kind === "context") {
          var target = known[menu.name];
          var lockedRow = busy[menu.name] === true || !target || target.readOnly || scan.readOnly || menu.name === SELF;
          return h(
            "div",
            {
              className: "pf-menu",
              role: "menu",
              "data-placement": menu.placement || "down",
              style: { left: menu.left + "px", top: menu.top + "px", width: menu.width + "px" },
              onClick: function (event) {
                event.stopPropagation();
              },
            },
            h(
              "div",
              { className: "pf-menu-inner" },
              h("div", { className: "pf-menu-title", title: menu.name }, target ? target.title : menu.name),
              h(
                "button",
                {
                  type: "button",
                  className: "pf-option pf-option-danger",
                  role: "menuitem",
                  disabled: lockedRow,
                  title: lockedRow
                    ? menu.name === SELF
                      ? copy.cannotUninstall
                      : copy.readOnly
                    : copy.uninstallHint,
                  onClick: function () {
                    if (lockedRow) return;
                    setMenu(null);
                    setAsk({ kind: "remove", names: [menu.name] });
                  },
                },
                copy.uninstall
              )
            )
          );
        }
        return h(
          "div",
          {
            className: "pf-menu",
            role: "menu",
            "data-placement": menu.placement || "down",
            style: { left: menu.left + "px", top: menu.top + "px", width: menu.width + "px" },
            onClick: function (event) {
              event.stopPropagation();
            },
          },
          h(
            "div",
            { className: "pf-menu-inner" },
            h(
              "button",
              {
                type: "button",
                className: "pf-option",
                role: "menuitem",
                "data-current": !batch && menu.folderId === "" ? "true" : "false",
                onClick: function () {
                  if (batch) {
                    setMenu(null);
                    setAsk({ kind: "move", folderId: "", names: selectedNames.slice() });
                  } else {
                    applyMove([menu.name], null);
                  }
                },
              },
              copy.unclassified
            ),
            folders.length === 0
              ? h("div", { className: "pf-empty", style: { padding: "6px 9px" } }, copy.noFolderYet)
              : folders.map(function (folder) {
                  return h(
                    "button",
                    {
                      key: folder.id,
                      type: "button",
                      className: "pf-option",
                      role: "menuitem",
                      "data-current": !batch && menu.folderId === folder.id ? "true" : "false",
                      onClick: function () {
                        if (batch) {
                          setMenu(null);
                          setAsk({ kind: "move", folderId: folder.id, names: selectedNames.slice() });
                        } else {
                          applyMove([menu.name], folder.id);
                        }
                      },
                    },
                    folder.name
                  );
                })
          )
        );
      }

      function renderBatchBar() {
        if (selectedNames.length === 0) return null;
        var pending = Object.keys(busy).length > 0 || ask !== null;
        return h(
          "div",
          { className: "pf-batch" },
          h("span", { className: "pf-batch-count" }, copy.selected + " " + selectedNames.length + " " + copy.items),
          h(
            "button",
            {
              type: "button",
              className: "pf-btn-primary",
              disabled: pending || scan.readOnly,
              onClick: function () {
                setAsk({ kind: "toggle", enabled: true, names: selectedNames.slice() });
              },
            },
            copy.enable
          ),
          h(
            "button",
            {
              type: "button",
              className: "pf-btn",
              disabled: pending || scan.readOnly,
              onClick: function () {
                setAsk({ kind: "toggle", enabled: false, names: selectedNames.slice() });
              },
            },
            copy.disable
          ),
          h(
            "button",
            {
              type: "button",
              className: "pf-btn",
              title: copy.moveManyTo,
              onClick: openBatchMenu,
            },
            copy.moveManyTo
          ),
          h(
            "button",
            {
              type: "button",
              className: "pf-btn",
              onClick: selectAllVisible,
            },
            copy.selectAll
          ),
          h(
            "button",
            {
              type: "button",
              className: "pf-btn",
              onClick: function () {
                setSelected({});
              },
            },
            copy.clearSelection
          )
        );
      }

      function renderAsk() {
        if (!ask) return null;
        var label;
        if (ask.kind === "toggle") {
          label = (ask.enabled === true ? copy.enable : copy.disable) + " " + ask.names.length + " " + copy.items;
        } else if (ask.kind === "remove") {
          label = copy.uninstallAsk + " " + ask.names.length + " " + copy.items + " · " + copy.uninstallHint;
        } else {
          label =
            copy.moveManyTo + " " + folderLabel(ask.folderId || "") + " · " + ask.names.length + " " + copy.items;
        }
        return h(
          "div",
          { className: "pf-confirm" },
          h("span", { className: "pf-confirm-text" }, copy.confirmAsk + " " + label + "？"),
          h(
            "button",
            {
              type: "button",
              className: ask.kind === "remove" ? "pf-btn-danger" : "pf-btn-primary",
              disabled: ask.kind !== "move" && (scan.readOnly || ask.names.some(isReserved)),
              onClick: runAsk,
            },
            copy.confirmYes
          ),
          h(
            "button",
            {
              type: "button",
              className: "pf-btn",
              onClick: function () {
                setAsk(null);
              },
            },
            copy.cancel
          )
        );
      }

      function renderUndo() {
        if (!undo) return null;
        return h(
          "div",
          { className: "pf-undo" },
          h(
            "span",
            { className: "pf-undo-text" },
            (undo.kind === "toggle" ? copy.undoToggle : copy.undoMove) + " " + undo.count + " " + copy.items
          ),
          h(
            "button",
            {
              type: "button",
              className: "pf-btn",
              disabled: Object.keys(busy).length > 0 || (scan.readOnly && undo.kind === "toggle"),
              onClick: undoLast,
            },
            copy.undo
          ),
          h(
            "button",
            {
              type: "button",
              className: "pf-icon-btn",
              title: copy.close,
              "aria-label": copy.close,
              onClick: function () {
                setUndo(null);
              },
            },
            closeIcon()
          )
        );
      }

      var stale = scan.status === "ready" && scan.readOnly;
      var hasTop = stale || selectedNames.length > 0 || ask !== null || undo !== null || notice !== "";

      var body = null;
      if (scan.status === "loading") {
        body = h("div", { className: "pf-empty" }, copy.loading);
      } else if (scan.status === "error") {
        body = h(
          "div",
          { className: "pf-empty", style: { color: "var(--dsw-alias-state-error-primary)" } },
          h("span", null, copy.failed + scan.error),
          h(
            "button",
            {
              type: "button",
              className: "pf-btn",
              onClick: function () {
                setReload(function (value) {
                  return value + 1;
                });
              },
            },
            copy.retry
          )
        );
      } else {
        body = h(
          React.Fragment,
          null,
          visibleFolders.map(renderFolder),
          visibleLoose.length > 0
            ? renderGroup("__loose", copy.unclassified, visibleLoose, null, copy.emptyFolder, null)
            : null,
          renderUninstalled(),
          scan.items.length === 0 ? h("div", { className: "pf-empty" }, copy.empty) : null,
          searching && visibleCount === 0 && visibleRecords.length === 0
            ? h("div", { className: "pf-empty" }, copy.noMatch)
            : null
        );
      }

      return h(
        "div",
        { className: "pf-root" },
        h(
          "div",
          { className: "pf-head" },
          h("div", { className: "pf-head-text" }, h("div", { className: "pf-sub" }, copy.intro)),
          h(
            "div",
            { style: { display: "flex", gap: "6px", alignItems: "center" } },
            creating
              ? [
                  h("input", {
                    key: "draft",
                    className: "pf-input",
                    "data-invalid": invalidField === "create" ? "true" : "false",
                    value: draft,
                    autoFocus: true,
                    placeholder: copy.folderNamePlaceholder,
                    style: { width: "130px" },
                    onChange: function (event) {
                      setDraft(event.target.value);
                    },
                    onKeyDown: function (event) {
                      if (event.key === "Enter") createFolder();
                      if (event.key === "Escape") {
                        setCreating(false);
                        setDraft("");
                      }
                    },
                  }),
                  h(
                    "button",
                    {
                      key: "create",
                      type: "button",
                      className: "pf-btn-primary",
                      onClick: createFolder,
                    },
                    copy.create
                  ),
                  h(
                    "button",
                    {
                      key: "cancel",
                      type: "button",
                      className: "pf-btn",
                      onClick: function () {
                        setCreating(false);
                        setDraft("");
                      },
                    },
                    copy.cancel
                  ),
                ]
              : h(
                  "button",
                  {
                    type: "button",
                    className: "pf-btn-primary",
                    onClick: function () {
                      setCreating(true);
                      setDraft("");
                    },
                  },
                  copy.newFolder
                )
          )
        ),
        h(
          "div",
          { className: "pf-search" },
          h(
            "div",
            { className: "pf-search-wrap" },
            h("span", { className: "pf-search-icon", "aria-hidden": true }, searchIcon()),
            h("input", {
              className: "pf-input pf-search-input",
              type: "search",
              value: query,
              placeholder: copy.searchPlaceholder,
              "aria-label": copy.searchPlaceholder,
              onChange: function (event) {
                setQuery(event.target.value);
              },
              onKeyDown: function (event) {
                if (event.key === "Escape") setQuery("");
              },
            })
          ),
          searching
            ? h("span", { className: "pf-search-count" }, visibleCount + "/" + scan.items.length)
            : null,
          searching
            ? h(
                "button",
                {
                  type: "button",
                  className: "pf-icon-btn",
                  title: copy.clearSearch,
                  "aria-label": copy.clearSearch,
                  onClick: function () {
                    setQuery("");
                  },
                },
                closeIcon()
              )
            : null
        ),
        hasTop
          ? h(
              "div",
              { className: "pf-topbar" },
              stale ? h("div", { className: "pf-notice", role: "alert" }, copy.staleScan, " ",
                h("button", {
                  type: "button", className: "pf-btn",
                  onClick: function () { setReload(function (value) { return value + 1; }); },
                }, copy.retry)
              ) : null,
              renderBatchBar(),
              renderAsk(),
              renderUndo(),
              notice ? h("div", { className: "pf-notice" }, notice) : null
            )
          : null,
        body,
        renderMenu()
      );
    }

    // ── 一键重启 ──────────────────────────────────────────────────────
    var RESTART_URL = "/plugins-folders/restart";
    var PING_URL = "/plugins-folders/ping";
    var SESSIONS_URL = "/plugins-folders/sessions";

    var RESTART_SETTLE_MS = 800;
    var PING_INTERVAL_MS = 400;
    var PING_ATTEMPTS = 50;

    function restartGlyph() {
      return h(
        "svg",
        {
          width: 13,
          height: 13,
          viewBox: "0 0 16 16",
          fill: "none",
          "aria-hidden": true,
          style: { flex: "none" },
        },
        h("path", {
          d: "M13.4 8a5.4 5.4 0 1 1-1.58-3.82",
          stroke: "currentColor",
          strokeWidth: 1.6,
          strokeLinecap: "round",
        }),
        h("path", {
          d: "M13.5 1.7v3.2h-3.2",
          stroke: "currentColor",
          strokeWidth: 1.6,
          strokeLinecap: "round",
          strokeLinejoin: "round",
        })
      );
    }

    function validInstance(info) {
      return info && Number.isSafeInteger(info.pid) && info.pid > 0 &&
        typeof info.bootId === "string" && info.bootId.trim().length > 0;
    }

    async function hostRequest(path, options, status, ms) {
      var controller = new AbortController();
      var timer;
      var timeout = new Promise(function (_, reject) {
        timer = setTimeout(function () {
          controller.abort();
          reject(new Error("timeout"));
        }, ms);
      });
      async function read() {
        var response = await fetch(path, assign({
          cache: "no-store", credentials: "same-origin", signal: controller.signal,
        }, options));
        var payload = await response.json();
        if (response.status !== status || !payload || payload.ok !== true) {
          throw new Error(payload && payload.error);
        }
        return payload;
      }
      try {
        return await Promise.race([read(), timeout]);
      } finally {
        clearTimeout(timer);
      }
    }

    async function requestRestart(snapshot) {
      var accepted = await hostRequest(RESTART_URL, {
        method: "POST",
        headers: { "content-type": "application/json", "x-folders-confirm": snapshot.confirmation },
        body: "{}",
      }, 202, 10000);
      if (accepted.pid !== snapshot.pid || accepted.bootId !== snapshot.bootId) {
        throw new Error("review");
      }
    }

    async function requestSessions() {
      var info = await hostRequest(SESSIONS_URL, {}, 200, 10000);
      if (!Array.isArray(info.sessions) || !info.counts || info.counts.total !== info.sessions.length ||
          info.sessions.some(function (item) {
            return !item || typeof item.id !== "string" || !item.id ||
              (item.title != null && typeof item.title !== "string");
          })) {
        throw new Error("inventory");
      }
      if (info.platform !== "win32" || !validInstance(info) || info.counts.idle !== info.counts.total ||
          info.sessions.some(function (item) { return item.status !== "idle"; }) ||
          typeof info.confirmation !== "string" || !info.confirmation.trim()) {
        info.confirmation = null;
      }
      return info;
    }

    function RestartButton() {
      var copy = text();
      var phaseState = useState("idle");
      var phase = phaseState[0];
      var setPhase = phaseState[1];
      var errorState = useState("");
      var error = errorState[0];
      var setError = errorState[1];
      var snapshotState = useState(null);
      var snapshot = snapshotState[0];
      var setSnapshot = snapshotState[1];
      var wrapRef = useRef(null);
      var pending = useRef(false);

      // 弹层点外面 / 按 Esc 关掉；重启进行中不给关，怕主人看不到结果
      useEffect(
        function () {
          if (phase !== "check" && phase !== "failed") return undefined;
          var onDown = function (event) {
            if (wrapRef.current && !wrapRef.current.contains(event.target)) setPhase("idle");
          };
          var onKey = function (event) {
            if (event.key === "Escape") setPhase("idle");
          };
          document.addEventListener("mousedown", onDown, true);
          document.addEventListener("keydown", onKey, true);
          return function () {
            document.removeEventListener("mousedown", onDown, true);
            document.removeEventListener("keydown", onKey, true);
          };
        },
        [phase]
      );

      // A reconnect, a hot reload or a 202 alone cannot establish readiness.
      useEffect(
        function () {
          if (phase !== "running") return undefined;
          var attempts = 0;
          var active = true;
          var polling = false;
          var timer = null;
          function fail(message) {
            active = false;
            clearInterval(timer);
            pending.current = false;
            setError(message);
            setPhase("failed");
          }
          async function poll() {
            if (++attempts > PING_ATTEMPTS) return fail(copy.restartTimeout + copy.restartManual);
            if (polling) return;
            polling = true;
            try {
              var info = await hostRequest(PING_URL, {}, 200, 2000);
              if (!active || info.ready !== true || !validInstance(info) ||
                  info.pid === snapshot.pid || info.bootId === snapshot.bootId) return;
            } catch (error) {
              return; // The server may be temporarily offline during restart.
            } finally {
              polling = false;
            }
            active = false;
            clearInterval(timer);
            try {
              window.location.reload();
            } catch (error) {
              fail(copy.restartManual);
            }
          }
          var settle = setTimeout(function () {
            timer = setInterval(poll, PING_INTERVAL_MS);
          }, RESTART_SETTLE_MS);
          return function () {
            active = false;
            clearTimeout(settle);
            clearInterval(timer);
          };
        },
        [phase, snapshot]
      );

      function fire() {
        if (pending.current || !snapshot || !snapshot.confirmation) return;
        pending.current = true;
        setPhase("checking");
        requestRestart(snapshot)
          .then(function () { setPhase("running"); })
          .catch(function (failure) {
            pending.current = false;
            setError(failure && failure.message === "busy" ? copy.restartLocked :
              failure && failure.message === "review" ? copy.restartReview : copy.restartManual);
            setPhase("failed");
          });
      }

      function beginCheck() {
        if (pending.current) return;
        pending.current = true;
        setError("");
        setSnapshot(null);
        setPhase("checking");
        requestSessions()
          .then(function (payload) {
            pending.current = false;
            setSnapshot(payload);
            setPhase("check");
          })
          .catch(function () {
            pending.current = false;
            setError(copy.restartCheckFailed);
            setPhase("check");
          });
      }

      function sessionRow(item) {
        return h(
          "li",
          { key: item.id, className: "pf-sess-item" },
          h(
            "span",
            {
              className: "pf-sess-tag " + (item.kind === "sub" ? "is-sub" : "is-main"),
            },
            item.kind === "sub" ? copy.restartTagSub : copy.restartTagMain
          ),
          h("span", { className: "pf-sess-name", title: item.id }, item.title || item.id),
          h(
            "span",
            {
              className: "pf-sess-state " + (item.status === "idle" ? "is-idle" : "is-running"),
            },
            item.status === "running" ? copy.restartTagRunning : item.status === "idle" ? copy.restartTagIdle : copy.restartOther
          )
        );
      }

      var busy = phase === "running" || phase === "checking";
      var counts = snapshot && snapshot.counts ? snapshot.counts : null;
      var children = [
        h(
          "button",
          {
            key: "btn",
            type: "button",
            className: "pf-restart-btn" + (busy ? " is-busy" : ""),
            title: copy.restart,
            disabled: busy,
            onClick: function (event) {
              if (event && typeof event.stopPropagation === "function") event.stopPropagation();
              if (busy) return;
              beginCheck();
            },
          },
          restartGlyph(),
          h(
            "span",
            null,
            phase === "running"
              ? copy.restartBusy
              : phase === "checking"
                ? copy.restartChecking
                : copy.restart
          )
        ),
      ];

      if (phase === "check") {
        var rows = snapshot && Array.isArray(snapshot.sessions) ? snapshot.sessions : [];
        children.push(
          h(
            "div",
            { key: "check", className: "pf-restart-pop", role: "dialog" },
            h("div", { className: "pf-restart-pop-title" }, copy.restartCheckTitle),
            error ? null : h("div", { className: "pf-restart-pop-note" }, copy.restartCheckNote),
            error
              ? h("div", { className: "pf-restart-pop-note pf-restart-warn" }, error)
              : null,
            counts
              ? h(
                  "div",
                  { className: "pf-sess-count" },
                  copy.restartTotal +
                    " " +
                    counts.total +
                    " · " +
                    copy.restartTagMain +
                    " " +
                    counts.main +
                    " · " +
                    copy.restartTagSub +
                    " " +
                    counts.sub +
                    " · " +
                    copy.restartTagRunning +
                    " " +
                    counts.running +
                    " · " +
                    copy.restartTagIdle +
                    " " +
                    counts.idle + (counts.other ? " · " + copy.restartOther + " " + counts.other : "")
                )
              : null,
            rows.length
              ? h("ul", { className: "pf-sess-list" }, rows.map(sessionRow))
              : !error && snapshot
                ? h("div", { className: "pf-restart-pop-note" }, copy.restartCheckEmpty)
                : null,
            snapshot && snapshot.confirmation ? null :
              h("div", { className: "pf-restart-pop-note pf-restart-warn" },
                snapshot && snapshot.platform && snapshot.platform !== "win32" ? copy.restartUnsupported : "",
                copy.restartManual),
            h(
              "div",
              { className: "pf-restart-pop-actions" },
              h(
                "button",
                {
                  type: "button",
                  className: "pf-restart-cancel",
                  onClick: function () {
                    setPhase("idle");
                  },
                },
                copy.cancel
              ),
              snapshot && snapshot.confirmation ? h(
                "button",
                { type: "button", className: "pf-restart-go", onClick: fire },
                copy.restartConfirm
              ) : null
            )
          )
        );
      } else if (phase === "running") {
        children.push(
          h(
            "div",
            { key: "pop", className: "pf-restart-pop", role: "status" },
            h("div", { className: "pf-restart-pop-title" }, copy.restartBusy),
            h("div", { className: "pf-restart-pop-note" }, copy.restartWaiting)
          )
        );
      } else if (phase === "failed") {
        children.push(
          h(
            "div",
            { key: "pop", className: "pf-restart-pop", role: "alert" },
            h("div", { className: "pf-restart-pop-title" }, copy.restartFailed),
            h("div", { className: "pf-restart-pop-note" }, error || "—"),
            h(
              "div",
              { className: "pf-restart-pop-actions" },
              h(
                "button",
                {
                  type: "button",
                  className: "pf-restart-cancel",
                  onClick: function () {
                    setPhase("idle");
                  },
                },
                copy.close
              )
            )
          )
        );
      }

      return h("div", { className: "pf-restart", ref: wrapRef }, children);
    }

    // ── 浮动入口 + 抽屉 ──────────────────────────────────────────────
    // 浮标默认钉在右下角，按住可以拖到任意位置，坐标存本地。
    // 拖动超过 4px 才算数，松手不会误开面板。
    var LAUNCHER_KEY = "dsh-plugins-folders:launcher-pos";
    // 顶部这段是宿主的标题栏（Windows 的窗口按钮也在那儿），浮标压上去会被窗口拖拽区吃掉，
    // 点不动，所以拖到多高都留出这条缝。宿主用 --dsh-windows-titlebar-height 公布高度，
    // 没有这个变量就按 56px 兜底。
    var LAUNCHER_TOP_INSET = 56;

    function launcherTopInset() {
      try {
        var raw = window.getComputedStyle(document.documentElement).getPropertyValue("--dsh-windows-titlebar-height");
        var parsed = parseFloat(raw);
        if (isFinite(parsed) && parsed > 0) return Math.round(parsed) + 8;
      } catch (error) {
        /* 读不到就用兜底值 */
      }
      return LAUNCHER_TOP_INSET;
    }

    function readLauncherPos() {
      try {
        var raw = window.localStorage.getItem(LAUNCHER_KEY);
        var saved = raw ? JSON.parse(raw) : null;
        if (saved && typeof saved.left === "number" && typeof saved.top === "number") {
          return { left: saved.left, top: saved.top };
        }
      } catch (error) {
        /* 坏数据就当没存过 */
      }
      return null;
    }

    function PluginsFoldersPage() {
      var copy = text();
      var motionState = useState(readMotionMode);
      var motionMode = motionState[0];
      var setMotionMode = motionState[1];
      var summaryState = useState(null);
      var summary = summaryState[0];
      var setSummary = summaryState[1];

      function toggleMotionMode() {
        var next = motionMode === "reduce" ? "full" : "reduce";
        setMotionMode(next);
        try {
          window.localStorage.setItem(MOTION_KEY, next);
        } catch (e) {
          /* ignore */
        }
      }

      return h(
        "section",
        {
          className: "pf-page",
          "data-dsh-plugins-folders-page": "true",
          "data-motion": motionMode,
          "aria-label": copy.title,
        },
        h(
          "header",
          { className: "pf-page-head" },
          h("span", { style: { display: "inline-flex", alignItems: "center", justifyContent: "center" }, "aria-hidden": true }, folderGlyph(20)),
          h("span", { className: "pf-page-title" }, copy.title),
          summary && summary.total > 0
            ? h(
                "span",
                { className: "pf-head-pill", title: copy.enabled },
                h("span", { className: "pf-head-dot", "aria-hidden": true }),
                summary.enabled + "/" + summary.total
              )
            : null,
          h("span", { style: { flex: "1 1 auto" } }),
          h(
            "button",
            {
              type: "button",
              className: "pf-motion-btn",
              "data-active": motionMode === "full" ? "true" : "false",
              title: copy.motionTip,
              "aria-pressed": motionMode === "full" ? "true" : "false",
              onClick: toggleMotionMode,
            },
            motionIcon(),
            h("span", null, motionMode === "full" ? copy.motionFull : copy.motionReduce)
          )
        ),
        h(
          "div",
          { className: "pf-page-body" },
          h("div", { className: "pf-page-inner" }, h(FoldersPanel, { motionMode: motionMode, onSummary: setSummary }))
        ),
        h(RestartDock, null)
      );
    }

    /**
     * 页面右下角的重启按钮（相对 `.pf-page` 固定，滚动列表时不位移）。
     */
    function RestartDock() {
      return h("div", { className: "pf-restart-dock" }, h(RestartButton, null));
    }

    function PageSafe() {
      return h(ErrorBoundary, null, h(PluginsFoldersPage, null));
    }

    // ── 插件主体 ───────────────────────────────────────────────────────
    /**
     * Cordis 的受限 ctx 按“点路径”声明依赖：宿主自己的插件写的是
     * ["slots","locale","remote","remote.pluginManager", …]。
     * 只写 "remote" 不够——访问 remote.pluginManager 前必须把这条路径列进来。
     */
    var inject = ["slots", "locale", "remote", "remote.pluginManager"];

    function apply(ctx) {
      ctxRef = ctx;

      // 样式注入 head：组件内 <style> 在隔离容器里可能失效
      try {
        ctx.effect(function () {
          var tag = document.createElement("style");
          tag.setAttribute("data-dsh-plugins-folders", "");
          tag.textContent = CSS;
          document.head.appendChild(tag);
          return function () {
            try {
              tag.remove();
            } catch (error) {
              /* 卸载时标签可能已被移除 */
            }
          };
        }, "dsh-plugins-folders: styles");
      } catch (error) {
        if (ctx.logger && ctx.logger.warn) {
          ctx.logger.warn("dsh-plugins-folders: 样式注入失败", error);
        }
      }

      try {
        ctx.effect(function () {
          var timer = setTimeout(prewarmScan, 600);
          return function () {
            clearTimeout(timer);
          };
        }, "dsh-plugins-folders: prewarm");
      } catch (error) {
        /* 预热失败不影响入口注册 */
      }

      try {
        ctx.effect(function () {
          var disposers = [];
          var attempts = 0;
          var timer = setInterval(function () {
            attempts += 1;
            if (attempts > 40) {
              clearInterval(timer);
              if (ctx.logger && ctx.logger.warn) {
                ctx.logger.warn("dsh-plugins-folders: 等待 slots 服务超时，本次未注册侧边栏入口");
              }
              return;
            }
            try {
              var slots = ctx.get("slots");
              if (!slots || typeof slots.inject !== "function") return;
              disposers.push(
                slots.inject("sidebar.panellist", function () {
                  return slots.register(
                    {
                      name: "sidebar.panellist",
                      id: "dsh-plugins-folders",
                      order: 25,
                      label: function () {
                        return text().launcher;
                      },
                    },
                    FolderNavIcon
                  );
                })
              );
              disposers.push(
                slots.inject("main", function () {
                  return slots.register(
                    {
                      name: "main",
                      key: "dsh-plugins-folders",
                    },
                    PageSafe
                  );
                })
              );
              clearInterval(timer);
            } catch (error) {
              if (ctx.logger && ctx.logger.warn) {
                ctx.logger.warn("dsh-plugins-folders: 侧边栏入口注册失败", error);
              }
            }
          }, 300);
          return function () {
            clearInterval(timer);
            disposers.forEach(function (fn) {
              try {
                if (typeof fn === "function") fn();
              } catch (error) {
                /* 卸载顺序由框架决定，重复释放直接忽略 */
              }
            });
          };
        }, "dsh-plugins-folders: sidebar.panellist + main");
      } catch (error) {
        if (ctx.logger && ctx.logger.warn) {
          ctx.logger.warn("dsh-plugins-folders: client boot failed", error);
        }
      }
    }

    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  },
});
