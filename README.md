# dsh-workspace-presets

**Per-workspace Agent preset bindings for DeepSeek Harness.** Bind an Agent preset to a workspace once, and every new session started in that workspace starts with it. The Host chooses the preset while it creates the session, so nothing switches afterwards and a preset you pick yourself always wins.

<div align="center">
  <a href="https://opensource.org/licenses/MIT"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg" /></a>
  <img alt="Supported DSH versions: 0.2.2 and 0.3" src="https://img.shields.io/badge/DSH-0.2.2%20%7C%200.3-4d6bfe" />
  <img alt="Workspace presets" src="https://img.shields.io/badge/-Workspace%20presets-4d6bfe" /> <img alt="zh%20%2F%20en" src="https://img.shields.io/badge/-zh%20%2F%20en-4d6bfe" />
</div>

<div align="center">
  🌏 <a href="./README.md"><b>English</b></a> · <a href="./README.zh.md">中文</a>
</div>

> **TL;DR** — Bind an Agent preset to each workspace in **Settings → Workspace presets**, and every new session in that workspace starts with it.
> Install: `dsh plugin --profile web add dsh-workspace-presets` · Uninstall: `dsh plugin --profile web remove dsh-workspace-presets`

---

## What it does

- Adds a **Workspace presets** page to the DSH settings panel: one row per workspace, each with a preset picker. Built-in presets are labelled, and broken ones are flagged.
- When DSH creates a new blank session in a bound workspace and the request names no preset, the Host half switches it to the bound preset before the creation request returns. The session opens already on that preset.
- Every later choice wins: a preset picked on the new-session screen, a manual switch, or a preset named explicitly in the creation request. The plugin never changes a session after it is created.
- Started sessions, subagent sessions, and sessions whose log already records a preset choice are never touched. A workspace without a binding keeps DSH's normal behavior.

## Installation

**Prerequisites:** DSH **0.2.2** (0.2.2-rc.5 or later) or **0.3**, a deployment that composes Agent presets (the standard install does), and `pnpm` on your PATH (`dsh plugin` runs pnpm). Older DSH lines are refused at install; use plugin `0.2.3` there.

**From npm** (once published):

```sh
dsh plugin --profile web add dsh-workspace-presets
```

**Straight from GitHub, without cloning:**

```sh
dsh plugin --profile web add github:GBDJXB/dsh-workspace-presets
```

**From a local checkout:**

```powershell
git clone https://github.com/GBDJXB/dsh-workspace-presets.git
cd dsh-workspace-presets
npm install          # required for local installs, see the note below
dsh plugin --profile web add link:<absolute path to this folder>
```

> A local-folder install is a `link:` install: Node resolves the package's modules from the repo's real path, so the plugin's own dependency (`@deepseek-ai/schemastery`) must be installed inside the repo before the profile boots. Registry and git installs do not need this step.

Another profile (DSH Desktop keeps its plugins in its own profile) installs the same way with `--profile desktop`.

All forms install the package into the profile and add it to `dsh.profile.bundles` (the package declares `dsh.bundle.patch`), so no profile file edits are needed. Then **restart the profile** (`dsh web`) and **hard-refresh the browser** (Ctrl+Shift+R). Open **Settings** from the sidebar footer and pick **Workspace presets**.

<details>
<summary><b>Troubleshooting</b></summary>

| Symptom | Cause & fix |
|---|---|
| `dsh plugin` says pnpm is not found | Install pnpm and re-run. |
| `installation rejected` / `incompatible-version` | Your DSH is older than 0.2.2-rc.5 or newer than the 0.3 line. Use plugin `0.2.3` on older DSH. |
| Boot fails with `ERR_MODULE_NOT_FOUND … imported from …\host.js` | Local-folder install without the plugin's own deps: run `npm install` inside the repo, then restart. |
| Settings page doesn't show after install | The Host half activates on a profile restart: restart `dsh web`, then hard-refresh the browser. |
| The page says the Host half is not loaded | `settings.describe()` has no `workspace-agent-presets` entry. The plugin is not mounted in this profile, or it was mounted under another row id. |
| A new session in a bound workspace starts on the global default | See [Known limitation](#known-limitation). Otherwise the request named a preset, the session was not blank, or the bound preset is broken. |
| Plugin mounts twice | You combined the bundle channel with a manual `cordis.patch.yml` insert. Keep only one. |
| Boot warns `patch: entry "workspace-agent-presets" not found` | The plugin is not in that profile's `dsh.profile.bundles`. Install it into the profile first. |

</details>

<details>
<summary><b>Updating</b></summary>

```sh
dsh plugin --profile web add dsh-workspace-presets@latest
```

Then restart the profile and hard-refresh as above. Bindings saved by 0.2.x are read as they are.

</details>

## Usage

1. Open **Settings** from the sidebar footer, then **Workspace presets**.
2. Pick a preset for each workspace, or leave *Follow global default*.
3. Start a new session in that workspace. It starts with the bound preset.

A saved binding applies to the next session created in the workspace without a restart. Existing sessions keep their preset.

## Known limitation

When you start a new session, DSH may reuse a blank session the workspace already has instead of creating one. DSH resets a reused session to the global default when the request names no preset, and that reset happens without any extension point a plugin can use. A reused session therefore starts on the global default until DSH offers such a hook. Plugin 0.2.x had the same gap. Pick the preset with the new-session chip in that case.

## Uninstall

```sh
dsh plugin --profile web remove dsh-workspace-presets
```

then restart the profile. To **disable temporarily** instead, append to the profile's `cordis.patch.yml`:

```yaml
- id: workspace-agent-presets
  disabled: true
```

**Residue:** the plugin creates no files of its own. The only possible remainder is the `workspace-agent-presets` entry's `config` in the profile's `cordis.patch.yml`, which nothing reads once the plugin is gone. To remove it, click **Clear all bindings** before uninstalling, or delete the entry afterwards.

## Presets kept as folders

DSH 0.2 and 0.3 have no filesystem preset roster: a preset exists only as an `@deepseek-ai/dsh-agent-preset` row in a composition. If you keep presets as folders under `$DSH_HOME/.agent-presets/<id>/` (`agent.cordis.yml` plus an optional `preset.yml`, the DSH 0.1.5 format), `scripts/mirror-agent-presets.mjs` declares them in a profile, inside a marked region the script owns:

```sh
# --runtime-modules is repeatable: name every tree the profile resolves a preset row from.
node scripts/mirror-agent-presets.mjs --profile web \
  --runtime-modules "$DSH_HOME/profiles/web/node_modules"

node scripts/mirror-agent-presets.mjs --profile web --dry-run   # print the plan, write nothing
```

Re-run it after editing any `agent.cordis.yml`. Every row outside the marked region, including the bindings the settings page writes, is preserved byte for byte.

> A declarative preset has no directory of its own, so its rows resolve against the profile. The script rewrites the rows that cannot survive that move: a relative `./plugins/...` row name becomes a `file:///` URL, `skill-filesystem`'s `customSkillDirs` becomes the folder's absolute path, and a renamed package gets its current name. A package row that exists only in another profile's `node_modules` mounts nowhere, and DSH then reports the preset as broken. `--runtime-modules` exists to catch that.

## How it works

- **Host half (`host.js`).** Exports the settings `Config` (`bindings: [{ workspaceId, agentPreset }]`) and listens to `agent/created`, which DSH awaits before `session/create` answers. For a new top-level blank session on the deployment default, with no preset choice in its log, it finds the workspace by the session's directory (`workspaceRegistry.resolveByPath`) and calls `agentPresets.select` with the bound preset. A failure is logged and skipped: it never fails the session creation.
- **Web half (`client.js`).** Renders the settings page only, through `settings.describe/update/replace` and `agentPresets.list`. It never selects a preset.
- **Matched by directory.** Any client that creates a session in a bound workspace's directory, including the TUI, gets the binding.
- **The section field is volatile, and that makes the page exist.** DSH builds each entry's settings page from the fields marked volatile; an entry with none is absent from `settings.describe()` and refuses writes. The mark also lets a save reach the running Host without a restart, through a cosmokit `Volatile` reference that `@deepseek-ai/schemastery` 3.18.4 and newer produce. The Host half refuses to load beside an older schemastery instead of accepting saves it would drop.
- **No files written.** Bindings persist in DSH's own settings document.

The design and the shapes it was chosen over are in [docs/DESIGN.md](./docs/DESIGN.md).

## Repository layout

```
dsh-workspace-presets/
├── host.js            # Host half: bindings Config + agent/created listener
├── client.js          # Web half: settings page
├── cordis.patch.yml   # bundle patch: inserts the row (id: workspace-agent-presets)
├── scripts/
│   └── mirror-agent-presets.mjs   # declares folder presets in a profile
├── docs/DESIGN.md     # design record
├── package.json       # dual-face manifest (main → host.js, ./client → client.js)
├── LICENSE
├── README.md
└── README.zh.md
```

No build step: the repository is the shipped package. `client.js` is a hand-written `window.__ModuleLoader__.load(...)` module using `React.createElement`. Editing `client.js` needs a browser refresh; editing `host.js` or `package.json` needs a profile restart.

## License

MIT
