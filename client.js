/**
 * dsh-workspace-presets — Web half.
 *
 * Hand-written module-loader bundle (same shape the shipped client bundles
 * ship in: window.__ModuleLoader__.load with a factory). No build step, no
 * bundler, no JSX — React comes from the shared module graph.
 *
 * One UI seat: settings.section "Workspace presets", one row per workspace
 * with a preset picker, backed by the Remotes agentPresets.list and
 * settings.describe / update / replace. The Web half only edits bindings; the
 * Host half applies them when a session is created (host.js).
 *
 * Every call goes through `ctx.remote` with positional arguments and answers
 * with the RemoteResult branch (`{ok:true, value}` / `{ok:false, error}`).
 *
 * The section is named `workspace-agent-presets`: the settings name is the
 * Loader entry id, which the bundle patch mounts under that id.
 *
 * Visuals follow the shipped settings UI: the panel shell paints no section
 * title, so the section renders its own <h2> heading and intro; rows are
 * 16px-padded flex rows on --dsw-alias-border-l2; the picker follows the
 * settings-native input recipe (34px height, 8px radius, .5px
 * --dsw-alias-border-l4 on --dsw-alias-bg-layer-3, tertiary 12×12 chevron), so
 * light/dark themes keep working through the DSH tokens.
 */
window.__ModuleLoader__.load({
  id: 'dsh-workspace-presets',
  factory: (require) => {
    const React = require('react')
    const { createElement, useEffect, useState } = React

    const SETTINGS_NS = 'workspace-agent-presets'
    const LOCALE_NS = 'workspacePresets'
    // Style-tag identity: the client module system claims <style> tags a
    // factory injected by their data-plugin/data-plugin-css marks, so tag ours.
    const PLUGIN_ID = 'dsh-workspace-presets'
    const STYLE_TAG_ID = 'dsh-workspace-presets/settings.css'
    // Bounded first-read retry: the settings transport can answer late (the
    // gateway connects after plugin apply), so a failed describe is retried a
    // few times before the page settles on the error state.
    const META_RETRY_LIMIT = 3
    const META_RETRY_DELAY_MS = 2000

    const en = {
      nav: 'Workspace presets',
      description: 'Bind an Agent preset to a workspace and every new session started there boots with it. A preset you pick for a session always wins.',
      followDefault: 'Follow global default ({preset})',
      builtInPreset: 'built-in',
      brokenPreset: 'broken',
      clearAll: 'Clear all bindings',
      cleared: 'All bindings cleared.',
      saved: 'Saved.',
      empty: 'No workspaces yet.',
      loading: 'Loading…',
      unavailable: 'The dsh-workspace-presets Host half is not loaded in this profile.',
      rosterEmpty: 'This deployment composes no agent presets.',
      saveError: 'Could not save: {error}',
      loadError: 'Could not load: {error}',
      none: 'none',
    }

    const zh = {
      nav: '工作区预设',
      description: '为工作区绑定 Agent 预设后,该工作区内新建的会话会以该预设启动。为会话手动选择的预设始终优先。',
      followDefault: '跟随全局默认({preset})',
      builtInPreset: '内置',
      brokenPreset: '已损坏',
      clearAll: '清除全部绑定',
      cleared: '已清除全部绑定。',
      saved: '已保存。',
      empty: '还没有工作区。',
      loading: '加载中…',
      unavailable: '未在此 profile 中加载 dsh-workspace-presets 的 Host 半部分。',
      rosterEmpty: '此部署未配置任何 Agent 预设。',
      saveError: '保存失败:{error}',
      loadError: '读取失败:{error}',
      none: '无',
    }

    function fmt(text, args) {
      if (!text) return ''
      return String(text).replace(/\{(\w+)\}/g, (_, key) => (
        args !== undefined && key in args ? String(args[key]) : `{${key}}`
      ))
    }

    /** Minimal snapshot store: getSnapshot / subscribe / set. */
    function createStore(initial) {
      let snapshot = initial
      const listeners = new Set()
      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set: (next) => {
          snapshot = next
          for (const listener of [...listeners]) listener()
        },
      }
    }

    function useStore(store) {
      const [snapshot, setSnapshot] = useState(() => store.getSnapshot())
      useEffect(() => store.subscribe(() => setSnapshot(store.getSnapshot())), [store])
      return snapshot
    }

    /**
     * Fold one Remote answer into {ok, value} / {ok, code, error}.
     *
     * A generated Remote method resolves to the RemoteResult branch itself
     * (`{ok:true, value}` / `{ok:false, error}`); only assembly faults (an
     * unmounted method, a missing Codec) still throw. `code` is kept so callers
     * can tell a missing endpoint from a business refusal.
     */
    async function call(operation) {
      try {
        const result = await operation()
        if (result && result.ok === true) return { ok: true, value: result.value }
        const error = result && result.error
        return {
          ok: false,
          code: error && error.code,
          error: error && error.message ? error.message : 'unknown error',
        }
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) }
      }
    }

    /** The gateway code for "this deployment exports no such Remote method". */
    const INVOCATION_UNAVAILABLE = 'gateway/invocation-unavailable'

    const META_INITIAL = {
      status: 'loading', // loading | ready | error | unavailable
      error: null,
      writable: true,
      revision: undefined,
      bindings: [],
      presets: [],
    }

    /**
     * Scoped class names. Geometry mirrors the shipped settings sections;
     * every color rides DSH theme tokens with a neutral fallback.
     */
    const C = {
      box: 'wpres-box',
      heading: 'wpres-heading',
      description: 'wpres-description',
      row: 'wpres-row',
      rowMain: 'wpres-rowMain',
      title: 'wpres-title',
      sub: 'wpres-sub',
      selectWrap: 'wpres-selectWrap',
      select: 'wpres-select',
      chevron: 'wpres-chevron',
      button: 'wpres-button',
      notice: 'wpres-notice',
      error: 'wpres-error',
    }

    const stylesheet = `
.wpres-box{max-width:720px;color:var(--dsw-alias-label-primary);display:flex;flex-direction:column;gap:12px}
.wpres-heading{margin:0;font-size:18px;font-weight:600}
.wpres-description{color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:1.6;margin:0}
.wpres-row{border-bottom:.5px solid var(--dsw-alias-border-l2);align-items:center;gap:8px;padding:16px 0;display:flex}
.wpres-rowMain{flex-direction:column;flex:1;gap:4px;min-width:0;padding-right:24px;display:flex}
.wpres-title{color:var(--dsw-alias-label-primary);font-size:14px;font-weight:400;line-height:22px}
.wpres-sub{color:var(--dsw-alias-label-tertiary);font-size:12px;font-weight:400;line-height:18px;overflow-wrap:anywhere}
.wpres-selectWrap{position:relative;display:inline-flex;flex:none}
.wpres-select{appearance:none;-webkit-appearance:none;box-sizing:border-box;background:var(--dsw-alias-bg-layer-3);height:34px;border:.5px solid var(--dsw-alias-border-l4);border-radius:8px;padding:0 30px 0 12px;font:inherit;font-size:13px;line-height:1.5;color:var(--dsw-alias-label-primary);cursor:pointer;max-width:320px;outline:none}
.wpres-select:hover:not(:disabled){border-color:var(--dsw-alias-label-dimmed)}
.wpres-select:focus-visible{border-color:var(--dsw-alias-brand-primary);outline:none}
.wpres-select:disabled{cursor:default;color:var(--dsw-alias-label-tertiary)}
.wpres-chevron{position:absolute;right:10px;top:50%;transform:translateY(-50%);pointer-events:none;color:var(--dsw-alias-label-tertiary);display:inline-flex}
.wpres-button{margin-top:4px;align-self:flex-start;background:transparent;border:.5px solid var(--dsw-alias-border-l2);border-radius:18px;padding:7px 14px;font:inherit;font-size:13px;color:var(--dsw-alias-label-primary);cursor:pointer}
.wpres-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.wpres-button:disabled{opacity:.5;cursor:default}
.wpres-notice{color:var(--dsw-alias-state-success-primary);font-size:13px}
.wpres-error{color:var(--dsw-alias-state-error-primary);font-size:13px}
`

    function chevronElement() {
      return createElement(
        'span',
        { className: C.chevron, 'aria-hidden': true },
        createElement(
          'svg',
          { width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none' },
          createElement('path', {
            d: 'M3 4.5l3 3 3-3',
            stroke: 'currentColor',
            strokeWidth: 1.5,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
          }),
        ),
      )
    }

    /**
     * Section frame shared by every page state. Module scope on purpose: a
     * component defined inside the page would get a fresh identity each render
     * and remount its subtree (dropping focus and pulse state).
     */
    function PageShell(props) {
      return createElement(
        'div',
        { className: C.box },
        createElement('h2', { className: C.heading }, props.title),
        props.children,
      )
    }

    /**
     * Ids of the presets a deployment composes itself.
     *
     * The roster row carries no source field (`AgentPresetRow` is
     * `{id, isDefault, name?, description?, broken?}`), so the shipped screen's
     * own convention is used instead: a shipped preset publishes no display
     * name, while a declared one names itself. Requiring the id as well keeps
     * the label off an undeclared row that merely lacks a name.
     */
    const BUILT_IN_PRESETS = new Set(['standard', 'chat', 'ptc', 'minimal', 'cordis'])

    /** Whether one roster row is a preset the deployment composes itself. */
    function isBuiltInPreset(preset) {
      return preset.name === undefined && BUILT_IN_PRESETS.has(preset.id)
    }

    function defineClient(ctx) {
      ctx.effect(() => ctx.locale.register(LOCALE_NS, { zh, en }), 'dsh-workspace-presets: locale dictionaries')
      const t = ctx.locale.bind(LOCALE_NS)

      const styleEl = document.createElement('style')
      styleEl.setAttribute('data-plugin', PLUGIN_ID)
      styleEl.setAttribute('data-plugin-css', STYLE_TAG_ID)
      styleEl.textContent = stylesheet
      document.head.appendChild(styleEl)
      ctx.effect(() => () => { styleEl.remove() }, 'dsh-workspace-presets: scoped stylesheet')

      const meta = createStore(META_INITIAL)
      let metaFailures = 0
      let metaRetry = null

      function scheduleMetaRetry() {
        if (metaRetry !== null || metaFailures >= META_RETRY_LIMIT) return
        metaRetry = ctx.timer.timeout(() => {
          metaRetry = null
          void refreshMeta()
        }, META_RETRY_DELAY_MS)
      }

      async function refreshMeta() {
        const roster = await call(() => ctx.remote.agentPresets.list())
        const described = await call(() => ctx.remote.settings.describe())
        if (!roster.ok || !described.ok) {
          if (!roster.ok && roster.code === INVOCATION_UNAVAILABLE) {
            // The deployment composes no agent presets at all: a valid state,
            // not a failure — the page renders its "no presets" notice.
            metaFailures = 0
            meta.set({
              ...meta.getSnapshot(),
              status: 'ready',
              error: null,
              presets: [],
            })
            return
          }
          metaFailures += 1
          meta.set({ ...meta.getSnapshot(), status: 'error', error: roster.ok ? described.error : roster.error })
          scheduleMetaRetry()
          return
        }
        metaFailures = 0
        const presets = Array.isArray(roster.value.presets) ? roster.value.presets : []
        const views = Array.isArray(described.value.namespaces) ? described.value.namespaces : []
        const namespace = views.find((entry) => entry.ns === SETTINGS_NS)
        if (namespace === undefined) {
          meta.set({ ...meta.getSnapshot(), status: 'unavailable', error: null, bindings: [], presets })
          return
        }
        meta.set({
          status: 'ready',
          error: null,
          writable: described.value.writable !== false,
          revision: namespace.revision,
          bindings: namespace.value && Array.isArray(namespace.value.bindings) ? namespace.value.bindings : [],
          presets,
        })
      }

      async function writeBindings(nextBindings, attempt) {
        const before = meta.getSnapshot()
        const wrote = await call(() => ctx.remote.settings.update(
          SETTINGS_NS,
          { bindings: nextBindings },
          typeof before.revision === 'number' ? before.revision : undefined,
        ))
        if (wrote.ok) {
          await refreshMeta()
          return { ok: true }
        }
        // Another tab may have moved the revision. Refresh once and retry.
        if (attempt === 0) {
          await refreshMeta()
          const after = meta.getSnapshot()
          if (typeof after.revision === 'number' && after.revision !== before.revision) {
            return writeBindings(nextBindings, 1)
          }
        }
        return { ok: false, error: wrote.error }
      }

      async function clearAllBindings(attempt) {
        const before = meta.getSnapshot()
        const cleared = await call(() => ctx.remote.settings.replace(
          SETTINGS_NS,
          {},
          typeof before.revision === 'number' ? before.revision : undefined,
        ))
        if (cleared.ok) {
          await refreshMeta()
          return { ok: true }
        }
        if (attempt === 0) {
          await refreshMeta()
          const after = meta.getSnapshot()
          if (typeof after.revision === 'number' && after.revision !== before.revision) {
            return clearAllBindings(1)
          }
        }
        return { ok: false, error: cleared.error }
      }

      ctx.effect(() => {
        const disposers = [
          ctx.on('connection/reset', () => { void refreshMeta() }),
          ctx.remote.$on('settings/document-updated', (ns) => {
            if (ns === SETTINGS_NS) void refreshMeta()
          }),
        ]
        return () => { for (const dispose of disposers) dispose() }
      }, 'dsh-workspace-presets: settings refresh wiring')

      ctx.inject(['workspaces'], (scope) => {
        function WorkspacePresetsPage() {
          const snapshot = useStore(meta)
          const workspaces = useStore(scope.workspaces.list)
          const [saving, setSaving] = useState(false)
          const [notice, setNotice] = useState(null)
          const [errorText, setErrorText] = useState(null)

          // The settings shell paints no section title, so every section
          // renders its own heading; the states below share that frame.
          const shell = (child) => createElement(PageShell, { title: t('nav') }, child)

          if (snapshot.status === 'loading') {
            return shell(createElement('p', { className: C.description }, t('loading')))
          }
          if (snapshot.status === 'error') {
            return shell(createElement('div', { className: C.error }, fmt(t('loadError'), { error: snapshot.error })))
          }
          if (snapshot.status === 'unavailable') {
            return shell(createElement('p', { className: C.description }, t('unavailable')))
          }
          if (snapshot.presets.length === 0) {
            return shell(createElement('p', { className: C.description }, t('rosterEmpty')))
          }

          const items = workspaces && Array.isArray(workspaces.items) ? workspaces.items : []
          const selectable = snapshot.presets.filter((preset) => preset.broken === undefined)
          const defaultPreset = snapshot.presets.find((preset) => preset.isDefault === true)

          async function changeBinding(workspaceId, value) {
            setSaving(true)
            setErrorText(null)
            setNotice(null)
            const next = snapshot.bindings.filter((entry) => entry.workspaceId !== workspaceId)
            if (value !== '') next.push({ workspaceId, agentPreset: value })
            const wrote = await writeBindings(next, 0)
            setSaving(false)
            if (wrote.ok) setNotice(t('saved'))
            else setErrorText(fmt(t('saveError'), { error: wrote.error }))
          }

          async function handleClearAll() {
            setSaving(true)
            setErrorText(null)
            setNotice(null)
            const cleared = await clearAllBindings(0)
            setSaving(false)
            if (cleared.ok) setNotice(t('cleared'))
            else setErrorText(fmt(t('saveError'), { error: cleared.error }))
          }

          const rows = items.map((workspace) => {
            const current = snapshot.bindings.find((entry) => entry.workspaceId === workspace.workspaceId)
            const boundPresetMissing = current !== undefined && !selectable.some((preset) => preset.id === current.agentPreset)
            const options = [
              createElement(
                'option',
                { key: 'default', value: '' },
                fmt(t('followDefault'), { preset: defaultPreset ? (defaultPreset.name ?? defaultPreset.id) : t('none') }),
              ),
              ...selectable.map((preset) => createElement(
                'option',
                { key: preset.id, value: preset.id },
                `${preset.name ?? preset.id}${isBuiltInPreset(preset) ? ` · ${t('builtInPreset')}` : ''}`,
              )),
            ]
            if (boundPresetMissing) {
              options.push(createElement(
                'option',
                { key: 'missing', value: current.agentPreset },
                `${current.agentPreset} · ${t('brokenPreset')}`,
              ))
            }
            return createElement(
              'div',
              { key: workspace.workspaceId, className: C.row },
              createElement(
                'div',
                { className: C.rowMain },
                createElement('div', { className: C.title }, workspace.title),
                createElement('div', { className: C.sub }, workspace.path),
              ),
              createElement(
                'div',
                { className: C.selectWrap },
                createElement(
                  'select',
                  {
                    className: C.select,
                    disabled: saving || !snapshot.writable,
                    value: current !== undefined ? current.agentPreset : '',
                    onChange: (event) => { void changeBinding(workspace.workspaceId, event.target.value) },
                  },
                  options,
                ),
                chevronElement(),
              ),
            )
          })

          return createElement(
            PageShell,
            { title: t('nav') },
            createElement('p', { className: C.description }, t('description')),
            rows.length === 0 ? createElement('p', { className: C.description }, t('empty')) : rows,
            notice !== null ? createElement('div', { className: C.notice }, notice) : null,
            errorText !== null ? createElement('div', { className: C.error }, errorText) : null,
            createElement(
              'button',
              {
                type: 'button',
                className: C.button,
                disabled: saving || !snapshot.writable || snapshot.bindings.length === 0,
                onClick: () => { void handleClearAll() },
              },
              t('clearAll'),
            ),
          )
        }

        return ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'workspace-presets',
          order: 25,
          label: () => t('nav'),
          locale: LOCALE_NS,
        }, WorkspacePresetsPage))
      })

      void refreshMeta()
    }

    return {
      name: 'dsh-workspace-presets',
      // Every Remote namespace is its OWN cordis service, keyed `remote.<ns>`
      // (dsh-api-gateway's remoteServiceKey), so the context proxy only resolves
      // `ctx.remote.agentPresets` / `ctx.remote.settings` once they are declared
      // here — otherwise it throws `cannot get property "remote.agentPresets"
      // without inject`. Declaring them also parks this plugin until both
      // namespaces exist, which is the same contract the shipped ui-agent-preset
      // client relies on.
      inject: ['slots', 'locale', 'connection', 'remote', 'remote.agentPresets', 'remote.settings', 'timer'],
      apply: defineClient,
    }
  },
})
