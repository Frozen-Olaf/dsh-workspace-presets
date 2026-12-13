# 设计：Host 侧在会话发布时套用工作区预设（1.0.0）

目标：工作区绑定的预设在会话**创建时**由 Host 一次性决定，之后不再有任何一方去"纠正"它。手动选择（包括新建页上预选的）永远优先。修复 #2、#3。

## 数据与归属

| 状态 | 唯一归属 | 说明 |
|---|---|---|
| 绑定表 `bindings: [{ workspaceId, agentPreset }]` | Host `Config`，Loader 条目 `workspace-agent-presets` | 落盘格式不变，现有绑定无需迁移。字段为 volatile，运行时 `config.bindings` 是 cosmokit `Volatile` 引用而非数组，用 `.get()` 读取；设置页保存后无需重启即可读到新值。 |
| 会话当前预设 | DSH 会话日志（`agentPreset` 投影） | 插件不另存任何副本。 |
| "何时套用"的判断 | Host 的 `agent/created` 监听器，只此一处 | Web 半边不再选择预设。 |
| 绑定编辑界面 | Web 半边的 `settings.section` | 只读写设置，不碰会话。 |

## 套用规则

`agent/created` 是串行事件，DSH 在 `session/create` 返回前等待它完成。因此套用结果已在创建响应里，客户端看到的第一帧就是绑定的预设，之后的任何选择都发生在它之后。

全部满足才调用 `agentPresets.select(agent, binding)`：

1. 顶层会话：`header.origin` 为空（排除 subagent、side、rewind）。
2. 空白：`turnBoundaryOf(session)` 没有进行中或已完成的轮次。
3. 已绑定：`workspaceRegistry.resolveByPath(header.cwd)` 找到的工作区有绑定。
4. 仍是部署默认：`presetForSession(session) === defaultId`。0.3 没有默认预设时此条永不成立。
5. 从未选择过：会话日志里没有 `agent-preset/selected`。恢复一个用户曾手动选过默认预设的空白会话时，不会覆盖那次选择。
6. 绑定值与当前值不同。

监听器内的任何异常都捕获并记日志。串行监听器抛错会让用户的会话创建失败，所以套用失败只能降级为"不套用"。

## 比较过的形状

- **A（采用）**：Host 在 `agent/created` 里一次性套用，Web 只保留设置页。状态各有一个归属，套用只有一条路径，客户端无需知道绑定存在。
- **B（否决）**：在 A 的基础上，会话被改回默认预设时重新套用，以覆盖复用空白会话的情形。Host 分不清这次改回是复用还是用户手动选了默认预设，在已绑定工作区里手动选默认预设会被永远推翻，等于把 #2 换个值重现。
- **C（否决）**：包装 Host 的 `session/create` 处理器或客户端的 `sessions.create`，在请求里补上 `agentPreset`。两者都不是公开扩展点。
- **D（否决，即 0.2.x 现状）**：Web 半边 `shell.overlay` 协调器在创建后再选择。与用户选择竞争（#3），且只能按预设值猜测选择来源（#2）。

## 已知限制（实测）

- **复用空白会话会退回默认预设。** 在工作区里新建会话时，0.3 和 0.2.2 的界面会复用该工作区里尚未开始的空白会话，并以不带 `agentPreset` 的 `session/create` 请求它。DSH 会把这个会话切回部署默认（`reuseLive` / `reuseSetup`），而且这条路径不触发 `agent/created`，也不会经过任何 Host 可挂接的扩展点。0.2.3 的协调器在这里同样失效：它把退回事件当作手动选择，之后不再套用（0.2.2-rc.5 实测：创建后为 `ptc`，复用后为 `standard` 并保持）。修复需要 DSH 提供在创建或复用时决定预设的 Host 扩展点，单独跟踪。
- 显式请求部署默认预设的 `session/create`，与未指定预设的请求在 Host 上无法区分，前者也会被套用绑定。0.3 界面在新建时不显式传默认预设（预选项在创建后用 `agentPresets.select` 提交），所以这一点在界面上不可见。
- 规则按目录匹配，因此 TUI 等其它客户端在已绑定工作区的目录里新建会话时也会套用绑定。

## 版本下限：DSH 0.2.2

规则依赖 `presetForSession`、`turnBoundaryOf`、`workspaceRegistry.resolveByPath`、`agent/created { agent }` 与 `agentPresets.select(agent, id)`。0.2.0-rc.2 的类型声明里没有前两个；0.2.2-rc.5 和 0.3 全部具备。0.1.x 的设置模型不同，1.0.0 不再支持。

## 删除的部分

- Web：`shell.overlay` 协调器、`localStorage` 显式选择记录、`agent-preset/selected` 监听、套用提示 toast、设置名候选链。
- Host：0.1.5 的 `settings.register` 分支。

## 验收（2026-12-12，隔离 DSH_HOME，经 `dsh plugin add` 安装，无版本豁免）

| 用例 | 0.2.2-rc.5 | 0.3.0-alpha.1 | 0.3.0-rc.1 |
|---|---|---|---|
| 已绑定工作区新建（A→ptc），创建响应即为 | ptc | ptc | ptc |
| 创建后立即用预设选择器选 X（#3） | X 保持 | X 保持 | X 保持 |
| 手动选另一工作区绑定的值 minimal（#2） | minimal 保持 | minimal 保持 | minimal 保持 |
| 请求显式指定 cordis | cordis | cordis | cordis |
| 未绑定工作区 | standard | standard | standard |
| 不重启改绑为 minimal 后新建 | minimal | minimal | minimal |
| 清空绑定后新建 | standard | standard | standard |
| 复用空白会话（已知限制） | standard | standard | standard |

页面除探针自身的两次 `agentPresets/select` 外不发出任何选择；控制台错误 0；`autoGenerate:false`。兼容性闸门（DSH 自身的 `evaluatePluginCompatibility`）：0.2.2-rc.5 至 0.3.x 通过，0.1.7、0.2.0-rc.2、0.2.1、0.2.2-rc.4、0.4.0-alpha.1 拒绝。

未实测：重启后恢复一个曾手动选择默认预设的空白会话（规则 5），以及子代理会话（规则 1）。两者均由代码路径推出。

## 实现中的偏差

- `config.bindings` 在运行时是 `Volatile` 引用，首版按数组读取导致监听器每次抛错、静默跳过；改为 `config.bindings.get()`。由实测发现，属实现修正，不改变设计。

## 保留并偏离旧计划的部分

- 设置页仍是自绘的 `settings.section`，没有改用自动生成的表单。自动生成的表单会把 `workspaceId` 显示成原始 id，不显示工作区名，也没有预设下拉框。
- `scripts/mirror-agent-presets.mjs` 不变。它是独立的预设迁移工具，与套用机制无关。
