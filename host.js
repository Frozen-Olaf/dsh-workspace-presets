/**
 * dsh-workspace-presets — Host half.
 *
 * Owns the bindings section and applies it. When DSH publishes a new blank
 * top-level session whose directory is a bound workspace, `agent/created`
 * selects the bound preset before `session/create` answers, so the client's
 * first frame already shows it and every later pick (the new-session chip, a
 * manual switch) lands after it and wins. See docs/DESIGN.md.
 *
 * Settings are per-Loader-entry config: the exported `Config` schema is the
 * section, and its name is the Loader entry id `workspace-agent-presets`
 * mounted by `cordis.patch.yml`. The Web half renders that section itself, so
 * `apply` turns off the generated page.
 */
import Schema from '@deepseek-ai/schemastery'

export const name = 'workspace-presets'

/**
 * Mark one node as settings-writable.
 *
 * Two mechanisms depend on it:
 *
 *   • The form projection. `SettingsForms.describe` builds each entry's page
 *     from the subtree of fields whose nearest ancestor carries the `volatile`
 *     meta. An entry without one is absent from `settings.describe()`, and its
 *     writes are refused with `Plugin entry "…" has no volatile fields`.
 *
 *   • The live commit. A change confined to volatile paths is folded into the
 *     references the running config already holds instead of re-initializing
 *     the plugin, which is how `config.bindings.get()` below sees a save
 *     without a restart. The field is therefore a cosmokit Volatile reference,
 *     not the array itself. Schemastery wraps fields only from 3.18.4; an older
 *     one reports the save as committed and keeps the old value.
 *
 * @param schema - schema node to expose to a settings surface.
 * @returns the same node, marked volatile.
 */
function markVolatile(schema) {
  if (typeof schema.volatile !== 'function') {
    throw new Error(
      'dsh-workspace-presets requires @deepseek-ai/schemastery >= 3.18.4: a settings section is projected into ' +
      'a page, and a save reaches the running plugin, only when its field is declared volatile. ' +
      'Reinstall the plugin so its own node_modules carries 3.18.4 or newer.',
    )
  }
  return schema.volatile()
}

/**
 * One entry per bound workspace: the workspace registry id and the preset
 * every new blank session in that workspace starts with.
 */
export const Config = Schema.object({
  bindings: markVolatile(Schema.array(Schema.object({
    workspaceId: Schema.string(),
    agentPreset: Schema.string(),
  })).default([])),
})

/**
 * Whether the session's log records any preset selection. A selection the
 * user made, even of the deployment default, must survive a later resume.
 * @param session - live session of a just-published agent.
 * @returns true when an `agent-preset/selected` event is logged.
 */
async function hasSelection(session) {
  // `readEvents` replaced the synchronous `ownEvents` in 0.3; 0.2.2 has only the latter.
  const events = typeof session.readEvents === 'function' ? await session.readEvents() : session.ownEvents()
  return events.some(event => event.type === 'agent-preset/selected')
}

/**
 * The preset a just-published agent should switch to, or undefined to leave it.
 * @param ctx - plugin context.
 * @param bindings - current bindings section.
 * @param agent - agent announced by `agent/created`.
 * @returns the bound preset id, or undefined.
 */
async function bindingFor(ctx, bindings, agent) {
  const presets = ctx.get('agentPresets')
  const agents = ctx.get('agents')
  const registry = ctx.get('workspaceRegistry')
  if (presets === undefined || agents === undefined || registry === undefined || bindings.length === 0) return
  const { session } = agent
  if (session.header.origin !== undefined) return
  const boundary = agents.turnBoundaryOf(session)
  if (boundary.openTurnStartSeq !== null || boundary.lastTurn !== 0) return
  const current = presets.presetForSession(session)
  if (current !== presets.defaultId) return
  const workspace = await registry.resolveByPath(session.header.cwd)
  const bound = bindings.find(binding => binding.workspaceId === workspace?.id)?.agentPreset
  if (bound === undefined || bound === current) return
  if (await hasSelection(session)) return
  return bound
}

export function apply(ctx, config) {
  const logger = ctx.logger('workspace-presets')

  ctx.inject(['settings'], (settingsCtx) => {
    settingsCtx.effect(() => settingsCtx.settings.configure({ auto: false }, ctx.fiber))
  })

  // Serial: DSH awaits this before `session/create` answers. A throw here
  // would fail the user's session creation, so every failure only skips.
  ctx.on('agent/created', async ({ agent }) => {
    try {
      const bound = await bindingFor(ctx, config.bindings.get(), agent)
      if (bound !== undefined) await ctx.get('agentPresets').select(agent, bound)
    } catch (error) {
      logger.warn('could not apply the workspace preset to %s: %s', agent.id, error)
    }
  })
}
