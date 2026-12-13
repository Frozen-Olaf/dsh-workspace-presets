# dsh-workspace-presets

**DeepSeek Harness 的工作区级 Agent 预设绑定。** 给工作区绑定一次 Agent 预设,之后在该工作区新建的会话都以它启动。预设由 Host 在创建会话时确定,创建后不会再被切换,你自己选的预设始终优先。

<div align="center">
  <a href="https://opensource.org/licenses/MIT"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg" /></a>
  <img alt="支持的 DSH 版本:0.2.2 与 0.3" src="https://img.shields.io/badge/DSH-0.2.2%20%7C%200.3-4d6bfe" />
  <img alt="Workspace presets" src="https://img.shields.io/badge/-Workspace%20presets-4d6bfe" /> <img alt="zh%20%2F%20en" src="https://img.shields.io/badge/-zh%20%2F%20en-4d6bfe" />
</div>

<div align="center">
  🌏 <a href="./README.md">English</a> · <a href="./README.zh.md"><b>中文</b></a>
</div>

> **TL;DR** — 在 **设置 → 工作区预设** 给每个工作区绑定一个 Agent 预设,该工作区之后新建的会话都以它启动。
> 安装:`dsh plugin --profile web add dsh-workspace-presets` · 卸载:`dsh plugin --profile web remove dsh-workspace-presets`

---

## 功能一览

- 在 DSH 设置面板加一页 **工作区预设**:每个工作区一行,各带一个预设下拉框。内置预设有标注,损坏的预设会被标出。
- DSH 在已绑定的工作区里新建空白会话、且请求没有指定预设时,Host 半部分在创建请求返回前把它切到绑定的预设。会话打开时已经是该预设。
- 之后的任何选择都优先:新建页上预选的预设、手动切换、创建请求里显式指定的预设。插件在会话创建后不再改动它。
- 已开始的会话、子代理会话、日志里已记录过预设选择的会话都不会被改动。没有绑定的工作区保持 DSH 原本的行为。

## 安装

**前置条件:** DSH **0.2.2**(0.2.2-rc.5 及以后)或 **0.3**;部署中配置了 Agent 预设(标准安装即有);PATH 中有 `pnpm`(`dsh plugin` 会调用 pnpm)。更早的 DSH 会在安装时被拒绝,请在那些版本上使用插件 `0.2.3`。

**从 npm 安装**(发布后):

```sh
dsh plugin --profile web add dsh-workspace-presets
```

**直接从 GitHub 安装,无需克隆:**

```sh
dsh plugin --profile web add github:GBDJXB/dsh-workspace-presets
```

**从本地仓库安装:**

```powershell
git clone https://github.com/GBDJXB/dsh-workspace-presets.git
cd dsh-workspace-presets
npm install          # 本地安装必须执行,见下方说明
dsh plugin --profile web add link:<本仓库的绝对路径>
```

> 本地文件夹安装是 `link:` 安装:Node 从仓库的真实路径解析模块,所以插件自己的依赖(`@deepseek-ai/schemastery`)必须先装在仓库里,profile 才能启动。npm 与 git 安装不需要这一步。

其它 profile(DSH Desktop 的插件在它自己的 profile 里)用同样方式安装,改成 `--profile desktop` 即可。

以上方式都会把包装进 profile 并加入 `dsh.profile.bundles`(本包声明了 `dsh.bundle.patch`),无需手改 profile 文件。然后**重启 profile**(`dsh web`)并**硬刷新浏览器**(Ctrl+Shift+R)。从侧边栏底部打开 **设置**,选择 **工作区预设**。

<details>
<summary><b>常见问题</b></summary>

| 现象 | 原因与解决 |
|---|---|
| `dsh plugin` 提示找不到 pnpm | 安装 pnpm 后重跑。 |
| `installation rejected` / `incompatible-version` | DSH 早于 0.2.2-rc.5 或晚于 0.3 线。较早的 DSH 请用插件 `0.2.3`。 |
| 启动报 `ERR_MODULE_NOT_FOUND … imported from …\host.js` | 本地文件夹安装但仓库里没装依赖:在仓库目录执行 `npm install` 后重启。 |
| 装完设置页没出现 | Host 半部分要重启 profile 才激活:重启 `dsh web` 后硬刷新浏览器。 |
| 页面提示 Host 半部分未加载 | `settings.describe()` 里没有 `workspace-agent-presets` 条目。插件没挂在这个 profile,或挂载时用了别的行 id。 |
| 已绑定工作区的新会话仍是全局默认预设 | 见[已知限制](#已知限制)。否则是请求里指定了预设、会话不是空白的,或绑定的预设已损坏。 |
| 插件被挂载两次 | 同时用了 bundle 通道和手动 `cordis.patch.yml` 插入行,二选一。 |
| 启动告警 `patch: entry "workspace-agent-presets" not found` | 该 profile 的 `dsh.profile.bundles` 里没有本插件。先把插件装进 profile。 |

</details>

<details>
<summary><b>更新</b></summary>

```sh
dsh plugin --profile web add dsh-workspace-presets@latest
```

然后按上文重启并硬刷新。0.2.x 保存的绑定可直接沿用。

</details>

## 使用

1. 从侧边栏底部打开 **设置**,进入 **工作区预设**。
2. 为每个工作区选一个预设,或保留「跟随全局默认」。
3. 在该工作区新建会话,它会以绑定的预设启动。

保存后的绑定无需重启,对该工作区下一个新建的会话生效。已有会话保持原预设。

## 已知限制

新建会话时,DSH 可能复用工作区里已有的空白会话,而不是创建新会话。请求没有指定预设时,DSH 会把被复用的会话重置为全局默认,而这次重置没有任何可供插件挂接的扩展点。因此在 DSH 提供这样的扩展点之前,被复用的会话会以全局默认启动。插件 0.2.x 也有同样的问题。遇到这种情况,请用新建页的预设选择器手动选择。

## 卸载

```sh
dsh plugin --profile web remove dsh-workspace-presets
```

然后重启 profile。若只想**临时停用**,在 profile 的 `cordis.patch.yml` 末尾追加:

```yaml
- id: workspace-agent-presets
  disabled: true
```

**残留:** 插件不创建任何自有文件。唯一可能留下的是 profile 的 `cordis.patch.yml` 里 `workspace-agent-presets` 条目的 `config`,插件移除后没有任何东西读取它。要清掉它,卸载前点 **清除全部绑定**,或卸载后删除该条目。

## 以文件夹形式保存的预设

DSH 0.2 和 0.3 没有文件系统预设名单:预设只以组合里的 `@deepseek-ai/dsh-agent-preset` 行存在。如果你的预设以文件夹形式放在 `$DSH_HOME/.agent-presets/<id>/`(`agent.cordis.yml` 加可选的 `preset.yml`,即 DSH 0.1.5 的格式),`scripts/mirror-agent-presets.mjs` 会把它们声明到 profile 里,写在脚本自己管理的标记区域内:

```sh
# --runtime-modules 可重复:列出该 profile 解析预设行用到的每一棵树。
node scripts/mirror-agent-presets.mjs --profile web \
  --runtime-modules "$DSH_HOME/profiles/web/node_modules"

node scripts/mirror-agent-presets.mjs --profile web --dry-run   # 只打印计划,不写入
```

修改任何 `agent.cordis.yml` 后重跑。标记区域以外的每一行(包括设置页写入的绑定)都按字节原样保留。

> 声明式预设没有自己的目录,它的行相对 profile 解析。脚本会改写无法随之迁移的行:相对的 `./plugins/...` 行名改为 `file:///` URL,`skill-filesystem` 的 `customSkillDirs` 改为文件夹绝对路径,改过名的包换成当前名字。只存在于其它 profile 的 `node_modules` 里的包行在这里无处挂载,DSH 会把该预设报告为损坏。`--runtime-modules` 就是用来发现这种情况的。

## 工作原理

- **Host 半部分(`host.js`)。** 导出设置 `Config`(`bindings: [{ workspaceId, agentPreset }]`),并监听 `agent/created`,DSH 在 `session/create` 返回前会等待这个监听器。对于新建的、仍是部署默认预设、日志里没有预设选择的顶层空白会话,它按会话目录找到工作区(`workspaceRegistry.resolveByPath`),再用绑定的预设调用 `agentPresets.select`。失败只记日志并跳过,绝不让会话创建失败。
- **Web 半部分(`client.js`)。** 只渲染设置页,通过 `settings.describe/update/replace` 和 `agentPresets.list` 读写。它从不选择预设。
- **按目录匹配。** 任何客户端(包括 TUI)在已绑定工作区的目录里新建会话,都会套用绑定。
- **设置字段必须是 volatile,设置页才会存在。** DSH 按标记为 volatile 的字段生成每个条目的设置页;没有这类字段的条目不会出现在 `settings.describe()` 里,写入也会被拒绝。这个标记还让保存无需重启就到达运行中的 Host,靠的是 `@deepseek-ai/schemastery` 3.18.4 及以后生成的 cosmokit `Volatile` 引用。Host 半部分遇到更旧的 schemastery 会拒绝加载,而不是接受一个会被丢掉的保存。
- **不写文件。** 绑定保存在 DSH 自己的设置文档里。

设计及被否决的方案见 [docs/DESIGN.md](./docs/DESIGN.md)。

## 仓库结构

```
dsh-workspace-presets/
├── host.js            # Host 半部分:绑定 Config + agent/created 监听
├── client.js          # Web 半部分:设置页
├── cordis.patch.yml   # bundle patch:插入挂载行(id: workspace-agent-presets)
├── scripts/
│   └── mirror-agent-presets.mjs   # 把文件夹预设声明到 profile
├── docs/DESIGN.md     # 设计记录
├── package.json       # 双面清单(main → host.js,./client → client.js)
├── LICENSE
├── README.md
└── README.zh.md
```

无构建步骤,仓库即发布包。`client.js` 是手写的 `window.__ModuleLoader__.load(...)` 模块,使用 `React.createElement`。改 `client.js` 刷新浏览器即可;改 `host.js` 或 `package.json` 需要重启 profile。

## License

MIT
