# Changelog

All notable changes to **dsh-plugins-folders** are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versioning follows [SemVer](https://semver.org/).

## [1.4.3] — 2026-12-19

### Reliability & Concurrency

- **G4 写入串行化与撤销范围收敛**：在 React 状态更新前按包名预约互斥锁，整组、单行、批量、卸载与重装统一走 FIFO 串行队列；Undo 仅记录宿主确认成功且 `changed === true` 的项，旧操作不覆盖最新提示与撤销队列。
- **G5 乱序快照丢弃与过期只读保护**：为强制刷新分配递增 `requestSeq` 丢弃过时回包；写入与刷新交错时在队列排空后重新采样；最新请求失败或缓存过期时保留既有快照并锁定只读、提供重试入口。
- **G6 新宿主双标识就绪校验**：宿主新增随机 `bootId` 与 PID 联合标识，前端重启轮询仅在 HTTP 200、`ok === true`、`ready === true` 且 `bootId` 与 PID 均变更后刷新一次；短暂断连回连原宿主或卸载后迟到响应不误触发刷新。
- 新增 `scripts/test-p1.mjs`（12 组 P1 隔离回归测试）并接入 `test` 脚本；600 插件 Chromium 基准 4 项指标全线下降（scan -38.8%、render -31.5%、search -4.6%、lookup -4.8%）。

## [1.4.2] — 2026-12-19

### Security & Reliability

- **G1 重启安全收口**：移除按进程名强杀与通配清锁的 `restart.ps1`，仅允许已校验身份的当前 Windows Electron 主进程优雅退出；无法验证时仅展示会话盘点与手动重启指引。
- **G2 重启确认与互斥**：重启提交前强制显式确认并在服务端重新盘点当前会话，增加进行中并发互斥锁防重复触发。
- **G3 卸载重装来源保护**：卸载前保存脱敏后的原始安装来源（GitHub/Git `source`、本地 `file:`、npm registry）、包名与版本；缺可靠来源时阻止静默降级为裸包名，重装失败或结果不明时保留卸载记录。
- **批量撤销修正**：批量操作部分失败时，Undo 队列仅包含实际成功变更的项。

### Performance

- 延后收起分组的行渲染，复用已校验计划、搜索文本、标题排序与重装参数，600 插件首帧渲染耗时降低 23.7%、清单转换降低 32.1%。
- 新增 `scripts/test-p0.mjs`（14 组隔离故障注入与 React 回归测试）与 `scripts/bench-p0.mjs` 配对基准。

## [1.4.1] — 2026-12-19

### Security

- 为全部 3 条 Host HTTP 路由（`/plugins-folders/ping`、`/plugins-folders/sessions`、`/plugins-folders/restart`）补齐 DSH 宿主路由准入门禁：声明 `auth: 'required'`，在 DSH 0.3+ 上校验已准入 `owner` Peer，在 DSH 0.2.x 上回退调用 `connection.requestRejection(req)` / `connection.admit(req)`，缺少准入钩子时默认拒绝（403）；并声明 `engines.dsh: ">=0.2.3"`。

## [1.4.0] — 2026-12-17

### Changed

- 插件包名前缀从 `@dsh-user/` 更改为 `@YFawa/`（`@YFawa/dsh-plugins-folders`）。
- 一键重启改为按需询问：重启前检查运行中的智能体，无智能体在工作时直接重启，仅在存在运行中智能体（或无法读取状态）时弹窗确认。

## [1.3.1] — 2026-12-17

### Performance

- 全面优化一键重启 Harness 耗时（从 ~19–20s 降至 ~3–4s）：
  - 默认触发延迟由 `4s` 降至 `300ms`（保留 `?delay=` 与 `-DelaySeconds` 向后兼容）。
  - `WM_CLOSE` 后改为 `100ms` 轮询，窗口句柄消失后再留 `250ms` 刷盘即转强杀（总上限 `800ms`，消除 `8s` 固定空等）。
  - 强杀后改为 `50ms` 轮询确认进程清空即继续（消除 `3s` 硬睡），同步清锁后立即拉起新实例（消除 `2s` 硬睡），窗口就绪探测步长由 `2s` 改为 `250ms`。
  - 前端自动刷新轮询初始等待由 `4s` 降至 `800ms`，轮询间隔由 `1.5s` 降至 `400ms`，并通过宿主 `pid` 变化即时触发重载。

## [1.3.0] — 2026-12-17

### Added

- 迁入 DSH 左侧边栏导航（`sidebar.panellist`）与主视图（`main`），不再占用右下角悬浮入口。
- 点击任意已安装插件的图标或名称（支持键盘回车/空格）直接跳转至 DSH 官方插件详情页（复用 `pluginNavigation.openBundle`，含 350ms 防抖）。

### Fixed

- 抽屉式树形分支展开动画：临界阻尼（`damping=1.0`）消除展开末段过冲抽动与帧内强制重排；树干动态对齐折叠箭头中心，分支转角圆角化并统一为 `border-left: 1px` 跨 DPI 等宽无尾线。
- 全面校准 `pf-switch`、`pf-group-check`、`pf-check`、`pf-icon-btn`、`pf-caret`、`pf-art` 等全部图标与控件在 100% / 150% / 200% DPI 下的整像素居中对称。

## [1.2.9] — 2025-11-26

### Fixed

- 深色模式适配。`--dsw-alias-brand-primary` 在深色主题下是**近白**（浅色下是近黑），
  凡是「brand 底 + 写死 `#fff` 字/勾/滑块」的组合在深色下都变成白底白字：
  - 主按钮 `.pf-btn-primary`（新建分组 / 重装 / 移动 / 批量）与「确认重启」按钮 →
    文字改用 `--dsw-alias-label-primary-foreground`（浅色 #fff / 深色 #0f1115）。
  - 复选框与整组复选框的勾 →
    勾线改用同一个 foreground token，深色下变成白底深勾。
  - 开关滑块 → 改用 `--dsw-alias-switch-thumb`；深色开状态再覆盖成 foreground
    （近白轨道 + 灰滑块只有 2:1，看不清）。
- 抽屉、浮标、重启确认层、分组菜单在深色下不再用 `--dsw-alias-bg-overlay`
  （深色是 rgb(97,102,107) 中灰，红字压上去只有 1.71:1），改用 `bg-base` / `bg-layer-2`，
  状态色落回深底。
- `--dsw-alias-state-error` / `--dsw-alias-state-success` 这两个 token 在主题里不存在，
  提示条与「运行中」标签实际拿不到颜色；改用 `-primary` 后缀的真 token。
- 浅色不变：以上改动在浅色下解析出的颜色与改前一致（foreground=#fff、
  switch-thumb=#fff），新增的覆盖规则全部只在 `body[data-ds-dark-theme]` 下命中。

### Verified

- 深色预览逐元素 WCAG 审计：51 个文本节点全部 ≥4.5:1（最暗 4.77），
  修复前有 5 个节点在 1.05–1.71 之间。
- 浅色预览同款审计：仅剩两处历史遗留（提示条红字 3.25、卸载按钮 4.50），
  本次未改动它们以保持浅色外观不变。



### Added

- 重启前先盘点对话：点「重启 Harness」不再直接重启，而是先列出这个 Host 里还活着的会话——
  每条给标题（没有标题就落到 ID）、主对话 / 子对话标签、运行中 / 闲置状态，顶部汇总
  「共 N · 主 N · 子 N · 运行中 N · 闲置 N」。看过清单再点「确认重启」才真的重启。
- 新增宿主路由 `GET /plugins-folders/sessions`，返回同一份盘点结果；读不到清单时会给出原因，
  但确认按钮照样可用（不让盘点失败把重启堵死）。

### Changed

- 弹层加宽到 320px（窄屏按 `calc(100vw - 48px)` 收），会话列表最高 200px 内部滚动。

## [1.2.7] — 2025-11-04

### Changed

- 分组开关改成三态勾选框（`role="checkbox"`，`aria-checked` 支持 `mixed`），一眼看出这组是「全开 / 部分开 / 全关」：
  - 全关 = 空方框；
  - 部分开 = 空方框中间一个占比较大的圆角小方块；
  - 全开 = 品牌色实心方框 + 白色勾。
- 点击行为不变：不是全开就整组打开，已全开则整组关闭。

### Removed

- 不再使用的 `.pf-switch-sm` 三条样式（行内插件开关仍用 `.pf-switch`）。

## [1.2.6] — 2025-11-04

### Fixed

- 浮标拖到顶部（宿主的标题栏、Windows 窗口按钮那一条）会点不动——那块是窗口拖拽区，鼠标事件被系统吃掉。现在上边界留出一条安全缝：拖动与窗口变化时都按 `--dsh-windows-titlebar-height`（宿主公布的高度，+8px 余量，读不到就 56px）夹住，浮标不会压进标题栏。

## [1.2.5] — 2025-11-03

### Fixed

- 全屏时把「插件分组」浮标拖到角落，再缩小窗口浮标会跑到可视区外（看起来像消失了）。现在窗口尺寸一变就把它按按钮实际尺寸夹回视口内，并把修正后的坐标写回 `localStorage`；面板开关切换时也重新校一次。
- 「插件分组」文案强制单行（`white-space: nowrap`），浮标再窄也不换行。

## [1.2.4] — 2025-11-03

### Changed

- 「插件分组」浮动入口（`shell.overlay` 里的浮标）改成**可拖动**：按住拖到任意位置，松手记住坐标（`localStorage` 键 `dsh-plugins-folders:launcher-pos`），下次打开还在那儿。
  - 默认位置仍是右下角；拖出视口会被夹回来。
  - 拖动超过 4px 才算拖动，松手不会误开面板。

### Reverted

- 撤销 1.2.3 对「重启 Harness」按钮的拖动改造：它回到面板右下角固定不动（`position: absolute; right: 16px; bottom: 16px`）。

## [1.2.3] — 2025-11-03

### Changed

- 「重启 Harness」按钮改成可拖动：按住按钮拖到面板里任意位置，松手记住坐标（`localStorage` 键 `dsh-plugins-folders:restart-dock`），下次打开还在那儿。
  - 默认位置仍是面板右下角；拖出可视区会被夹回面板范围内。
  - 拖动超过 4px 才算拖动，松手不会误触发重启（拖动结束后的那一次 click 被吞掉）。
  - 拖到靠上位置（`top < 150`）时，进行中／失败的浮层改为朝下弹，不会顶出面板。

## [1.2.2] — 2025-10-27

### Changed

- 重启后拉起的进程改走 WMI（`Invoke-CimMethod Win32_Process`）。Harness 用 job object 包住自己的子进程，在里面起 Electron 会是「进程有、窗口没有」然后自己退出；WMI 由 WmiPrvSE 托管，新进程不在那个 job 里，窗口才正常出现。
- `restart.ps1` 只留这一条拉起路径（原先三级回退全都不成立），等窗口 40 秒；失败时把最新 crash 日志尾 12 行写进日志。

### Removed

- 排查用的一次性诊断代码：全页点击埋点、`uiLog()`、`POST /plugins-folders/log` 路由与 `LOG_PATH`、按钮挂载埋点。
- 从不可达的确认浮层分支（点击早已直接触发重启）、其文案与 `.pf-restart-ok` 样式。
- `restart.ps1` 里已证伪的三级回退与 `Get-ReplayCommandLine` 复刻命令行逻辑。

### Docs

- `README.md` / `README.en.md` 互加语言切换行；`package.json` 描述与 GitHub 仓库简介改为中英双语。

## [1.2.1] — 2025-10-26

### Changed

- 「重启 Harness」按钮从抽屉标题栏挪到**插件分组面板（抽屉）自己的右下角**，钉成常驻胶囊（`.pf-restart-dock`，`position: absolute; right: 16px; bottom: 16px`）。
  - 不跟标题抢位置，抽屉头部被宿主裁掉也不影响——那正是「点了没反应」的常见现场：诊断日志里只有一长串 `restart-btn-mount`，从来没有一次点击落到 `.pf-restart-btn` 上。
  - 列表滚动时不跟着跑；抽屉主体底部留白从 26px 提到 74px，最后一行不会被按钮压住。
  - 进行中／失败的浮层改为朝上弹（`bottom: calc(100% + 10px)`），不会再被抽屉底边切掉。
  - 抽屉标题栏不再放按钮，入口只剩一个。

## [1.2.0] — 2025-10-26

### Added

- 「重启 Harness」button on the right of the panel title: one click quits the running instance and starts it again, then the page reloads by itself.
  - Host half registers two same-origin routes, `POST /plugins-folders/restart` and `GET /plugins-folders/ping`.
  - The restart is performed by a detached PowerShell child (`restart.ps1`) that sends `WM_CLOSE` first, force-kills leftovers, then relaunches the executable — so the restart still completes after the Harness process itself is gone.
  - Clicking asks for confirmation, shows a "restarting" state, and polls the ping route until the new instance answers before calling `location.reload()`.

## [1.1.0] — 2025-10-26

### Added

- Plugin folders: create, rename, delete folders and move installed plugins into them; unassigned plugins fall into "Unclassified".
- Per-plugin and per-group enable switches wired to `remote.pluginManager.setBundleEnabled`.
- Batch selection with "Move to…" and batch enable/disable, plus one-step undo for every change.
- Search across all folders by plugin name or description.
- Long-press (~320 ms) drag reordering for both plugins and folders, persisted with the grouping.
- Right-click uninstall with confirmation; uninstalled plugins are recorded (name, title, install source, time — up to 60) and can be reinstalled in one click or dropped from the record.
- Chinese and English copy that follows the host locale.

### Changed

- Panel renders inside the `shell.overlay` slot (order 20) instead of taking over the plugin page tabs.
- Styles are injected into `document.head` through `ctx.effect`, so they survive panel remounts.
- Reordering uses slot arithmetic (number of group midlines crossed) with a 10 px dead zone, 4 px activation threshold and 130 ms throttle.

### Fixed

- Panel rendering error caused by an over-wide `cut()` marker removing sibling icon definitions.
- `inject` declarations for the nested `remote.pluginManager` service (must be listed separately from `remote`).
- Residual `transform` left behind after a drag ended, which shifted rows on the next render.

## [1.0.0] — 2025-10-25

### Added

- Initial release: folder grouping for the DSH Plugins page, with per-plugin switches and local persistence.

[1.1.0]: https://github.com/awaYFawa/dsh-plugins-folders/releases/tag/v1.1.0
[1.0.0]: https://github.com/awaYFawa/dsh-plugins-folders/releases/tag/v1.0.0