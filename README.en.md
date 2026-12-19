# dsh-plugins-folders — folders for your DSH plugin list

**English** | [中文](README.md)

A folder layer for the **Plugins** page of DeepSeek Harness: sort installed plugins into groups, flip a whole group on or off, search across groups, drag to reorder, and reinstall a verified package from its uninstall record.

> After a few dozen plugins the list turns into an ever-growing conveyor belt. This plugin adds your own shelving on top of it — it never changes what a plugin does, only how the page presents it.

## Features

1. **Folders** — create, rename and delete folders; move any installed plugin into one. Anything unassigned lands in "Unclassified" and can be moved later.
2. **Per-plugin and per-group switches (tri-state)** — each row has its own switch wired to the real `remote.pluginManager.setBundleEnabled`; the group header carries a checkbox that reads empty (all off), a rounded square inside an empty box (partially on), or a filled box with a tick (all on), and flips the whole group. Plugins locked by a higher-level config are marked read-only with the reason, instead of pretending to work.
3. **Batch operations** — select many rows, then "Move to…" another folder or toggle them together. Every change can be **undone**.
4. **Search** — filter by plugin name or description across all folders.
5. **Long-press drag reordering** — hold for ~320 ms to pick up a plugin or an entire folder and drop it where you want it. Order is stored with the grouping.
6. **Right-click uninstall** saves the source, package and version before removal. Reinstall uses the recorded Git ref, absolute local path or exact registry version. URL credentials and query strings are removed. Without a trustworthy source and version, choose the source again on the Plugins page. Failed or unverified installs keep the record.
7. **Restart Harness** lists sessions on this host. Save work in all windows. Even an empty or idle list requires **Confirm restart**. The server checks again and accepts one request at a time. Changes or an expired confirmation (60 seconds) require another review. Automatic restart requires a verified Windows Electron main process and no running or unknown states. If unavailable, cancelled or timed out, wait for tasks to finish, quit this instance normally and reopen it only after it exits. No forced exit or lock removal. The page reloads only after both the host boot ID and process ID change, the desktop app is ready and the session check succeeds.
8. **Light and dark themes** — every colour comes from host theme tokens, so text, checkboxes, switches and primary buttons keep enough contrast on the dark theme (measured per element against WCAG: all ≥4.5:1).
9. **Follows the UI language** — ships Chinese and English copy, switched with the host locale.

## Install

### From the marketplace

Once the entry is listed, open **Plugins → Discover**, search for "Plugin folders", and install — or run:

```powershell
dsh plugin --profile web add github:awaYFawa/dsh-plugins-folders
```

### From source

```powershell
git clone https://github.com/awaYFawa/dsh-plugins-folders.git
cd dsh-plugins-folders
dsh plugin --profile web add .
```

Restart `dsh web` afterwards. The plugin is plain ESM with no runtime dependencies — no build step, no `npm install`.

### Uninstall

```powershell
dsh plugin --profile web rm @YFawa/dsh-plugins-folders
```

Grouping data lives in the browser's `localStorage` and survives plugin removal; clear the two keys listed below if you want it gone.

## Usage

Open the Plugins page: a "Plugin folders" launcher appears from the `shell.overlay` slot (order 20) — **drag it anywhere and the spot is remembered; shrinking the window pulls it back into view, and it refuses to sit under the window titlebar (that strip is the OS drag region, so clicks would never reach it)**. Click it to open the panel.

| Task | How |
|---|---|
| Create a folder | "New folder" at the top, type a name, "Create" |
| Put a plugin in a folder | The row's "Folder" dropdown, or select many and use "Move to…" |
| Rename / delete a folder | Pencil / trash next to the folder title; deleting a folder never deletes plugins |
| Toggle a plugin | The row switch, or the group switch next to the folder title |
| Reorder | Long-press ~320 ms, then drag; both plugins and folders move |
| Uninstall | Right-click the row → "Uninstall plugin" → confirm |
| Reinstall | Expand "Uninstalled" → "Reinstall" (uses the original install source) |
| Find a plugin | The search box at the top, matching name or description |

**About the switches, honestly**

- Folders only affect this page's presentation; they do not change load order or dependencies between plugins.
- Some plugins are controlled by a higher-level config and cannot be toggled from the page. The row says so and explains why.
- Toggles apply to the real plugin state immediately; if a plugin needs a Harness restart, the panel says "Saved — restart Harness to apply" rather than implying it is live.

## Data and privacy

Folders and uninstall history are kept in browser `localStorage`. Toggles, installation, removal and restart checks call the host.

| Key | Contents |
|---|---|
| `dsh.plugins-folders.v1` | Folder structure (names, order, members, collapsed state) |
| `dsh.plugins-folders.uninstalled.v1` | Uninstall records (name, title, version, source type, sanitized spec, optional registry, timestamp) |

You can delete records manually. A legacy name alone cannot be reinstalled automatically. Registry versions are pinned. When the host supplies no registry URL its configured registry plan applies. Git branches and local files can change even at the same package name and version. If the browser cannot save a record, removal stops.

## Layout

```
dsh-plugins-folders/
├── package.json          # dsh.bundle manifest + client entry
├── cordis.patch.yml      # inserts the plugins-folders bundle
├── index.js              # host half: publishes the plugin inventory to the client
├── client.js             # client half: panel logic and styles
├── locale/
│   ├── zh.json
│   └── en.json
├── icon.svg              # vector icon
└── assets/
    └── icon-180.png      # raster tile used by storefronts
```

## Requirements

- DeepSeek Harness, web platform (`platform: web`); works whenever the `shell.overlay` slot exists.
- Uses the host-provided `slots`, `locale` and `remote.pluginManager` services — no extra npm packages.
- The host must expose `remote.pluginManager.setBundleEnabled`; when it does not, the panel reports a clear error instead of failing silently.

## FAQ

**No launcher on the Plugins page?**
Check that `dsh web` was restarted, then look for `dsh-plugins-folders` warnings in the browser console (a missing slot only warns; it never breaks the page).

**My folders disappeared.**
They live in the current browser's `localStorage` — another browser, another profile, or cleared site data means an empty structure. Your plugins are untouched; regroup them.

**Does uninstalling a plugin remove the folders plugin too?**
No. The panel explicitly refuses to uninstall itself ("Cannot uninstall the folders plugin itself").

**A switch does nothing.**
That plugin is probably owned by a higher-level config (read-only), or a previous action for it is still running ("Working…").

## License

[MIT](./LICENSE)

## Isolated regression tests

In a temporary development checkout with the Git baseline `3edc3ba`, install the pinned dev dependencies with `npm install --ignore-scripts`. Point `CHROMIUM_PATH` at a test Chromium executable or use the browser installed by Playwright Core. Run `npm run test:p0` for mock-host fault injection and React interaction tests, `npm run test:p1` for concurrent writes, snapshot sync and restart readiness, and `npm run bench:p0` for alternating baseline/current measurements. The fixture creates disposable storage and blocks external page requests. No DSH instance is needed.
