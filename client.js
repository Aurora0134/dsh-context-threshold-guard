/**
 * Browser half of `dsh-context-threshold-guard`: the composer control that sets the
 * context threshold and its retained-tail cap, and the settings page switch
 * for the capability.
 *
 * Host contract this file depends on (all read from the installed Harness):
 *  - `window.__ModuleLoader__.load({ id, factory })`; `id` must equal the
 *    package name so the boot row and this factory line up. The factory's
 *    `require` only reaches the frozen baseline module table; `react` and
 *    `react-dom` are the only modules used here.
 *  - `ctx.slots.inject(name, () => ctx.slots.register(...))` waits for the
 *    owning declaration and disposes with this plugin.
 *  - `settings.section` options carry `id`, `order`, `label` and `locale`; the
 *    owner props supply `close`. The settings shell also shows this entry on
 *    the Plugins page for the bundle that registered it.
 *  - `conversation.input.right` owner props supply `useProjection`.
 *  - `ctx.configForms.get(entryId)` returns the shared form: `getSnapshot`,
 *    `subscribe`, `set`. The form's snapshot carries the namespace's resolved
 *    values, its revision, and whether the profile accepts writes.
 *  - `ctx.locale.register(ns, { zh, en })` / `ctx.locale.bind(ns)`; a
 *    registration's `locale` option supplies the re-rendering `t` seat.
 *
 * Class prefixes map to one surface each: `cgs-` settings page, `cg-` composer
 * control. No Harness Client package is imported: primitives change without
 * notice and a throwing component blanks the whole slot entry, so the section,
 * the control, and their styles are self-contained.
 */
window.__ModuleLoader__.load({
  id: 'dsh-context-threshold-guard',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Portal into the document body when the module table offers it. */
    const createPortal = (() => {
      try {
        const loaded = require('react-dom')
        return typeof loaded?.createPortal === 'function' ? loaded.createPortal : undefined
      } catch {
        return undefined
      }
    })()

    /** Client locale namespace and Host settings namespace: both are the entry id. */
    const NS = 'dsh-context-threshold-guard'
    const ENTRY_ID = 'dsh-context-threshold-guard'

    const SETTINGS_SLOT = 'settings.section'
    const COMPOSER_SLOT = 'conversation.input.right'

    /** Threshold assumed when the settings namespace reports none. */
    const DEFAULT_THRESHOLD_TOKENS = 500000
    const STOPS = [200000, 300000, 500000, 1000000]
    const STOP_LABELS = ['200k', '300k', '500k', '1M']
    const MIN_TOKENS = 10000
    const MAX_TOKENS = 10000000

    /** Retained-tail cap assumed when the settings namespace reports none. */
    const DEFAULT_RETAIN_CAP_RATIO = 0.4
    const RATIO_STOPS = [0, 0.05, 0.1, 0.2, 0.4]
    const RATIO_STOP_LABELS = ['0%', '5%', '10%', '20%', '40%']
    const MIN_RATIO = 0
    const MAX_RATIO = 0.8

    /** The shipped backend's default verbatim tail as a share of the window. */
    const BACKEND_RETAIN_RATIO = 0.16

    /** The one capability, on the settings page. */
    const FEATURES = ['contextThreshold']

    const zh = {
      // Composer control
      label: '上下文',
      panel: '自动压缩阈值',
      slider: '阈值档位',
      exact: '精确阈值',
      unit: 'token',
      placeholder: '例如 350000',
      used: '上下文已用',
      hint: '内置自动压缩启用时会优先触发',
      loadFailed: '阈值读取失败，请重新打开',
      saveFailed: '阈值保存失败，已恢复原值',
      invalid: '请输入 1 万到 1000 万之间的 token 数',
      ratioSaveFailed: '保留比例保存失败，已恢复原值',
      ratio: '保留比例',
      ratioNote: '每次压缩逐字保留的最近对话上限',
      ratioExact: '精确保留比例',
      ratioPlaceholder: '例如 0.3',
      ratioInvalid: '请输入 0 到 0.8 之间的保留比例',
      estimateManual: '压缩方式与手动 /compact 一致：仅逐字保留最新一条消息，其余进摘要',
      estimate: '单次预计保留约 {retain}，压缩约 {pct}%',
      estimateNoWindow: '模型窗口未知：单次压缩约 {pct}%，为按保留比例的估算值',
      estimateNote: '估算值，实际保留量会随摘要大小和压缩范围变化',

      // Settings page
      nav: '上下文阈值',
      'setting.title': '上下文阈值',
      'setting.loading': '正在读取设置…',
      'setting.readOnly': '当前配置文件只读，开关暂不可更改。',
      'setting.saveFailed': '开关未能保存，已恢复原值。',
      'feature.contextThreshold': '上下文阈值',
      'feature.contextThreshold.description': '会话超过设定阈值后，较早的历史会自动压缩，当前回合继续。阈值可在输入框工具行的「上下文」控件中调整。保留比例同样在输入框工具行的「上下文」控件中调整。',
    }
    const en = {
      // Composer control
      label: 'Context',
      panel: 'Auto-compaction threshold',
      slider: 'Threshold stop',
      exact: 'Exact threshold',
      unit: 'tokens',
      placeholder: 'e.g. 350000',
      used: 'Context used',
      hint: 'Built-in auto-compaction takes priority when enabled',
      loadFailed: 'Could not read the threshold. Open this again.',
      saveFailed: 'Could not save the threshold. The previous value is back.',
      invalid: 'Enter a token count between 10k and 10M.',
      ratioSaveFailed: 'Could not save the keep ratio. The previous value is back.',
      ratio: 'Keep ratio',
      ratioNote: 'Verbatim recent-conversation budget kept per compaction',
      ratioExact: 'Exact keep ratio',
      ratioPlaceholder: 'e.g. 0.3',
      ratioInvalid: 'Enter a keep ratio between 0 and 0.8.',
      estimateManual: 'Same as manual /compact: only the newest message stays verbatim; the rest goes into the summary.',
      estimate: 'Each pass keeps ~{retain} and removes ~{pct}%',
      estimateNoWindow: 'Model window unknown: ~{pct}% removed per pass is an estimate by keep ratio',
      estimateNote: 'Estimate; the actual retained amount varies with summary size and compaction range',

      // Settings page
      nav: 'Context threshold',
      'setting.title': 'Context threshold',
      'setting.loading': 'Reading settings…',
      'setting.readOnly': 'This configuration file is read-only, so the switch cannot change.',
      'setting.saveFailed': 'The switch did not save; the previous value is back.',
      'feature.contextThreshold': 'Context threshold',
      'feature.contextThreshold.description': 'Once a session passes the threshold you set, older history is compacted and the current turn continues. Adjust it from the Context control in the composer. The keep ratio is adjusted from the same Context control.',
    }
    const CSS = [
      // ---- settings page -----------------------------------------------------
      '.cgs-section{display:flex;flex-direction:column;gap:6px;max-width:640px;color:var(--dsw-alias-label-primary)}',
      '.cgs-title{margin:0;font-size:18px;line-height:26px;font-weight:600}',
      '.cgs-note{margin:0;color:var(--dsw-alias-label-caption);font-size:12px;line-height:18px}',
      '.cgs-list{display:flex;flex-direction:column;margin:4px 0 0;padding:0;list-style:none}',
      '.cgs-row{display:flex;align-items:flex-start;justify-content:space-between;gap:24px;padding:16px 0;',
      'border-bottom:.5px solid var(--dsw-alias-border-l2)}',
      '.cgs-row:last-child{border-bottom:0}',
      '.cgs-copy{display:flex;flex-direction:column;gap:4px;min-width:0}',
      '.cgs-label{font-size:14px;line-height:20px;font-weight:500}',
      '.cgs-desc{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.cgs-error{font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary)}',
      '.cgs-switch{box-sizing:border-box;position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;',
      'border:0;border-radius:999px;background:var(--dsw-alias-border-l3);cursor:pointer}',
      '.cgs-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary)}',
      '.cgs-switch:disabled{cursor:default;opacity:.5}',
      '.cgs-switch:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));',
      'outline-offset:2px}',
      '.cgs-thumb{display:block;width:16px;height:16px;border-radius:50%;',
      'background:var(--dsw-alias-label-primary-foreground);transition:transform 120ms ease}',
      '.cgs-switch[aria-checked="false"] .cgs-thumb{background:var(--dsw-alias-switch-thumb)}',
      '.cgs-switch[aria-checked="true"] .cgs-thumb{transform:translateX(16px)}',
      '@media (prefers-reduced-motion:reduce){.cgs-thumb{transition:none}}',
      '@media (max-width:560px){.cgs-row{flex-direction:column;align-items:stretch;gap:10px}.cgs-switch{align-self:flex-start}}',

      // ---- composer control --------------------------------------------------
      '.cg-trigger { display: flex; align-items: center; height: 28px; padding: 0 8px; border: none; border-radius: var(--dsw-radius-sm, 8px); background: transparent; color: var(--dsw-alias-label-secondary); font-family: inherit; font-size: 13px; line-height: 20px; white-space: nowrap; cursor: pointer; }',
      '@media (hover: hover) { .cg-trigger:hover { background: var(--dsw-alias-interactive-bg-hover); } }',
      '.cg-trigger:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }',
      '.cg-trigger[data-open="true"] { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }',
      '.cg-panel { position: fixed; z-index: 1100; box-sizing: border-box; width: min(280px, calc(100vw - 24px)); max-width: calc(100vw - 24px); max-height: calc(100dvh - 24px); overflow-x: hidden; overflow-y: auto; padding: 12px; border: 0; border-radius: var(--dsw-radius-lg, 12px); background: var(--dsw-specific-menu, var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1))); backdrop-filter: var(--dsh-menu-backdrop-filter, none); box-shadow: var(--dsw-elevation-prominent, 0 10px 28px rgba(0, 0, 0, 0.18)); color: var(--dsw-alias-label-secondary); font-family: inherit; font-size: 12px; line-height: 20px; cursor: default; }',
      '.cg-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }',
      '.cg-title { color: var(--dsw-alias-label-secondary); }',
      '.cg-value { font-weight: 500; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-primary); }',
      '.cg-value[data-pending="true"] { opacity: 0.55; }',
      '.cg-input:disabled { opacity: 0.5; cursor: default; }',
      '.cg-field + .cg-field { margin-top: 12px; }',
      '.cg-note-line { margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; }',
      '.cg-track { position: relative; height: 24px; margin: 10px 0 0; border-radius: 999px; cursor: pointer; touch-action: none; -webkit-user-select: none; user-select: none; outline: none; }',
      '.cg-track[data-disabled="true"] { cursor: default; opacity: 0.5; }',
      '.cg-track[data-dragging="true"] { cursor: grabbing; }',
      '.cg-lane { position: absolute; left: 6px; right: 6px; top: 50%; height: 4px; margin-top: -2px; border-radius: 999px; background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.22)); }',
      '.cg-fill { position: absolute; top: 0; bottom: 0; left: 0; width: var(--cg-p); border-radius: 999px; background: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }',
      '.cg-knob { position: absolute; top: 50%; left: var(--cg-p); width: 12px; height: 12px; border-radius: 50%; background: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); transform: translate(-50%, -50%) scale(0.84); transition: left 140ms cubic-bezier(0.2, 0.8, 0.2, 1), transform 120ms ease, box-shadow 120ms ease; }',
      '.cg-knob::after { content: ""; position: absolute; inset: -6px; border-radius: 50%; background: currentColor; opacity: 0; transition: opacity 120ms ease; }',
      '.cg-track[data-dragging="true"] .cg-knob { transition: transform 120ms ease, box-shadow 120ms ease; }',
      '.cg-track[data-dragging="true"] .cg-knob, .cg-track:hover .cg-knob { transform: translate(-50%, -50%) scale(1); }',
      '.cg-track[data-dragging="true"] .cg-knob::after, .cg-track:hover .cg-knob::after { opacity: 0.16; }',
      '.cg-track:focus-visible .cg-knob { box-shadow: 0 0 0 2px var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1)), 0 0 0 4px var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }',
      '.cg-ticks { position: relative; height: 16px; margin: 2px 6px 0; }',
      '.cg-tick { position: absolute; top: 0; transform: translateX(-50%); padding: 0 2px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; white-space: nowrap; cursor: pointer; }',
      '.cg-tick[data-on="true"], .cg-tick:hover { color: var(--dsw-alias-label-primary); }',
      '.cg-track[data-disabled="true"] + .cg-ticks .cg-tick { cursor: default; }',
      '.cg-row { display: flex; align-items: center; gap: 6px; margin-top: 10px; }',
      '.cg-input { flex: 1 1 auto; min-width: 0; height: 26px; padding: 0 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-family: inherit; font-size: inherit; font-variant-numeric: tabular-nums; }',
      '.cg-input:focus-visible { outline: none; border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }',
      '.cg-input[data-invalid="true"] { border-color: var(--dsw-alias-state-error-primary); }',
      '.cg-unit { color: var(--dsw-alias-label-secondary); }',
      '.cg-meta { display: flex; justify-content: space-between; gap: 8px; margin-top: 10px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }',
      '.cg-meta-value { color: var(--dsw-alias-label-primary); }',
      '.cg-estimate { display: flex; flex-direction: column; gap: 2px; margin-top: 10px; padding-top: 8px; border-top: .5px solid var(--dsw-alias-border-l2); }',
      '.cg-estimate-line { color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; }',
      '.cg-estimate-note { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; }',
      '.cg-hint, .cg-error { margin-top: 6px; font-size: 11px; }',
      '.cg-hint { color: var(--dsw-alias-label-secondary); }',
      '.cg-error { color: var(--dsw-alias-state-error-primary); }',
    ].join('\n')

    // -------------------------------------------------------------------------
    // Settings store
    // -------------------------------------------------------------------------

    /**
     * The plugin's volatile Config as both surfaces see it: one derived
     * snapshot, one subscribe path, and writes that go through the shared form
     * so revisions cannot race each other.
     * @param {object} forms - the shared `configForms` service.
     * @returns {{ subscribe: Function, getSnapshot: Function, set: Function }} the store.
     */
    function createSettingsStore(forms) {
      const form = forms.get(ENTRY_ID)
      let source
      let derived = {
        status: 'loading',
        writable: false,
        contextThreshold: true,
        thresholdTokens: DEFAULT_THRESHOLD_TOKENS,
        retainCapRatio: DEFAULT_RETAIN_CAP_RATIO,
      }

      /** One snapshot per form publication, so `useSyncExternalStore` sees a stable reference. */
      const derive = (snapshot) => {
        const value = snapshot.value !== null && typeof snapshot.value === 'object' ? snapshot.value : {}
        const tokens = Number(value.thresholdTokens)
        const ratio = Number(value.retainCapRatio)
        return {
          status: snapshot.status,
          writable: snapshot.writable === true,
          contextThreshold: value.contextThreshold !== false,
          thresholdTokens: Number.isFinite(tokens) && tokens > 0 ? Math.floor(tokens) : DEFAULT_THRESHOLD_TOKENS,
          retainCapRatio: Number.isFinite(ratio) && ratio >= 0 && ratio < 1 ? ratio : DEFAULT_RETAIN_CAP_RATIO,
        }
      }

      const getSnapshot = () => {
        const current = form.getSnapshot()
        if (current !== source) {
          source = current
          derived = derive(current)
        }
        return derived
      }

      return {
        subscribe: (listener) => form.subscribe(listener),
        getSnapshot,
        set: (field, value) => form.set(field, value),
      }
    }

    /**
     * Subscribe to a store from a component.
     * @param {object} store - the settings store.
     * @returns {object} the current snapshot.
     */
    function useSettings(store) {
      return React.useSyncExternalStore(store.subscribe, store.getSnapshot)
    }

    // -------------------------------------------------------------------------
    // Threshold and ratio arithmetic shared by the composer control
    // -------------------------------------------------------------------------

    /** Token count for display, keeping k and M as the offered stops do. */
    function formatTokens(tokens) {
      if (!Number.isFinite(tokens)) return '—'
      if (tokens >= 1000000) return (Math.round(tokens / 100000) / 10) + 'M'
      if (tokens >= 1000) return (Math.round(tokens / 100) / 10) + 'k'
      return String(Math.round(tokens))
    }

    /** Exact value typed by the user: plain tokens, or a k / M suffix. */
    function parseTokens(text) {
      let body = text.trim().toLowerCase().split(',').join('').split(' ').join('')
      if (body.length === 0) return null
      let scale = 1
      if (body.endsWith('k')) { scale = 1000; body = body.slice(0, -1) }
      else if (body.endsWith('m')) { scale = 1000000; body = body.slice(0, -1) }
      const numeric = Number(body)
      if (!Number.isFinite(numeric) || numeric <= 0) return null
      const tokens = Math.round(numeric * scale)
      if (tokens < MIN_TOKENS || tokens > MAX_TOKENS) return null
      return tokens
    }

    /** Ratio for display, as a whole-percent share of the threshold. */
    function formatRatio(ratio) {
      if (!Number.isFinite(ratio)) return '—'
      return Math.round(ratio * 100) + '%'
    }

    /** Exact ratio typed by the user, rounded to two decimals; 0 allowed. */
    function parseRatio(text) {
      const body = text.trim()
      if (body.length === 0) return null
      const numeric = Number(body)
      if (!Number.isFinite(numeric) || numeric < 0) return null
      const ratio = Math.round(numeric * 100) / 100
      if (ratio < MIN_RATIO || ratio > MAX_RATIO) return null
      return ratio
    }

    /** The stop closest to one value; an unknown value sits mid-track. */
    function nearestIndex(stops, value) {
      if (!Number.isFinite(value)) value = (stops[0] + stops[stops.length - 1]) / 2
      let best = 0
      let distance = Infinity
      for (let index = 0; index < stops.length; index += 1) {
        const spread = Math.abs(stops[index] - value)
        if (spread < distance) { distance = spread; best = index }
      }
      return best
    }

    /** Where an offered stop sits on the track, as a share of the lane's width. */
    function stopPct(stops, index) {
      const last = stops.length - 1
      return last <= 0 ? 0 : index / last
    }

    /** The stop a track position falls closest to. */
    function indexFromPct(stops, pct) {
      const last = stops.length - 1
      return Math.max(0, Math.min(last, Math.round(pct * last)))
    }

    /**
     * Where one value sits between its neighbouring stops, so an exact input
     * places the knob at its own place instead of snapping to a stop that was
     * never chosen. Drags still snap, because they commit through the stops.
     * @param {number[]} stops - the offered stop values.
     * @param {number} value - the value being shown.
     * @returns {number} share of the lane's width, 0 to 1.
     */
    function valuePct(stops, value) {
      if (!Number.isFinite(value)) return stopPct(stops, nearestIndex(stops, value))
      if (value <= stops[0]) return 0
      if (value >= stops[stops.length - 1]) return 1
      for (let index = 0; index < stops.length - 1; index += 1) {
        const low = stops[index]
        const high = stops[index + 1]
        if (value >= low && value <= high) {
          const span = high - low
          const share = span <= 0 ? 0 : (value - low) / span
          return stopPct(stops, index) + share * (stopPct(stops, index + 1) - stopPct(stops, index))
        }
      }
      return stopPct(stops, nearestIndex(stops, value))
    }

    /**
     * Projected outcome of one pass at the current threshold and keep ratio.
     * The retained tail is the smaller of the backend's verbatim budget (16%
     * of the model window under its shipped defaults) and the keep-ratio cap;
     * the removed share is priced at the firing point, which is the current
     * usage once it already passed the threshold.
     * @param {object} inputs - threshold, capRatio, contextWindow, and used tokens.
     * @returns {{ retain: number | undefined, pct: number, known: boolean, full: boolean } | undefined} the projection.
     */
    function estimateRetention({ threshold, capRatio, contextWindow, used }) {
      if (!Number.isFinite(threshold) || threshold <= 0) return undefined
      if (!Number.isFinite(capRatio) || capRatio < 0 || capRatio >= 1) return undefined
      // A zero cap keeps only the newest surface node: the manual /compact shape.
      if (capRatio === 0) return { retain: 0, pct: 100, known: true, full: true }
      const fireAt = Number.isFinite(used) && used > threshold ? used : threshold
      const capped = Math.floor(threshold * capRatio)
      if (!Number.isFinite(contextWindow) || contextWindow <= 0) {
        return { retain: undefined, pct: removedPct(capped, fireAt), known: false, full: false }
      }
      const policyRetain = Math.floor(contextWindow * BACKEND_RETAIN_RATIO)
      const retain = Math.min(policyRetain, capped)
      return { retain, pct: removedPct(retain, fireAt), known: true, full: false }
    }

    /** Share of the firing point one retained budget leaves behind. */
    function removedPct(retain, fireAt) {
      return Math.max(0, Math.min(100, Math.round(100 * (1 - retain / fireAt))))
    }

    // -------------------------------------------------------------------------
    // Settings page
    // -------------------------------------------------------------------------

    /** The switch: a capsule track with one thumb, keyed off `aria-checked`. */
    function Switch(props) {
      return h('button', {
        type: 'button',
        role: 'switch',
        className: 'cgs-switch',
        'aria-checked': props.checked ? 'true' : 'false',
        'aria-label': props.label,
        'aria-describedby': props.describedBy,
        title: props.title,
        disabled: props.disabled ? true : undefined,
        onClick: () => { props.onToggle(props.checked !== true) },
      }, h('span', { className: 'cgs-thumb', 'aria-hidden': true }))
    }

    /** One capability row: name, description, and its switch. */
    function FeatureRow(props) {
      const t = props.t
      const field = props.field
      const labelId = 'cgs-label-' + field
      const descId = 'cgs-desc-' + field
      return h('li', { className: 'cgs-row', 'data-feature': field },
        h('div', { className: 'cgs-copy' },
          h('div', { className: 'cgs-label', id: labelId }, t('feature.' + field)),
          h('div', { className: 'cgs-desc', id: descId }, t('feature.' + field + '.description')),
          props.failed ? h('div', { className: 'cgs-error', role: 'alert' }, t('setting.saveFailed')) : null),
        h(Switch, {
          checked: props.checked,
          label: t('feature.' + field),
          describedBy: descId,
          disabled: props.disabled,
          onToggle: props.onToggle,
          title: props.lockReason,
        }))
    }

    /** The settings page: the capability's switch. */
    function GuardSection(props) {
      const t = typeof props.t === 'function' ? props.t : (key) => key
      const store = props.store
      const snapshot = useSettings(store)
      const [busy, setBusy] = React.useState(null)
      const [failed, setFailed] = React.useState(null)

      const ready = snapshot.status === 'ready'
      const writable = snapshot.writable === true
      const locked = !ready || !writable || busy !== null

      const toggle = (field, next) => {
        if (locked) return
        setBusy(field)
        setFailed(null)
        void store.set(field, next)
          // A transport failure settles like a refusal: the switch is freed
          // and the failure is shown, never left busy or unhandled.
          .catch(() => false)
          .then((accepted) => {
            setBusy(null)
            if (accepted !== true) setFailed(field)
          })
      }

      return h('section', {
        className: 'cgs-section',
        'aria-busy': ready ? 'false' : 'true',
      },
        h('h2', { className: 'cgs-title' }, t('setting.title')),
        ready ? null : h('p', { className: 'cgs-note' }, t('setting.loading')),
        writable ? null : h('p', { className: 'cgs-note' }, t('setting.readOnly')),
        h('ul', { className: 'cgs-list' }, FEATURES.map((field) => h(FeatureRow, {
          key: field,
          field,
          t,
          checked: snapshot[field] === true,
          failed: failed === field,
          disabled: locked,
          lockReason: writable ? undefined : t('setting.readOnly'),
          onToggle: (next) => { toggle(field, next) },
        }))),
      )
    }

    // -------------------------------------------------------------------------
    // Composer control
    // -------------------------------------------------------------------------

    /**
     * One snap-to-stops slider's drag machinery: pointer, keyboard, and
     * display, shared by the threshold and keep-ratio tracks. The owner keeps
     * the value, its preview, and the write path through `onCommit`; `onBegin`
     * lets it drop a pending debounce when a drag takes over.
     * @param {object} options - stops, the shown value, a loading switch, an
     *   active switch gating window listeners, and the commit callbacks.
     * @returns {object} refs, display values, event handlers, and commit and
     *   cancel entry points for the track.
     */
    function useStopSlider({ stops, shown, loading, active, onCommit, onBegin }) {
      const [dragPct, setDragPct] = React.useState(null)
      const trackRef = React.useRef(null)
      const laneRef = React.useRef(null)
      const draggingRef = React.useRef(false)
      const dragPctRef = React.useRef(null)
      const frameRef = React.useRef(0)
      const pendingXRef = React.useRef(0)

      const shownIndex = nearestIndex(stops, shown)
      const displayIndex = dragPct === null ? shownIndex : indexFromPct(stops, dragPct)
      const displayValue = dragPct === null ? shown : (stops[displayIndex] ?? shown)
      const displayPct = dragPct === null ? valuePct(stops, shown) : dragPct

      React.useEffect(() => () => {
        if (frameRef.current !== 0) window.cancelAnimationFrame(frameRef.current)
      }, [])

      /** Take one stop: the caller decides what a take means. */
      const commitStop = (index, immediate) => {
        if (stops[index] === undefined) return
        onCommit(index, immediate)
      }

      /** Where a pointer sits on the lane the knob travels along. */
      const pctAt = (clientX) => {
        const lane = laneRef.current
        if (lane === null) return null
        const rect = lane.getBoundingClientRect()
        if (!(rect.width > 0)) return null
        return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
      }

      /** Coalesce moves into one repaint per frame, so a fast drag stays smooth. */
      const paintPointer = (clientX) => {
        pendingXRef.current = clientX
        if (frameRef.current !== 0) return
        frameRef.current = window.requestAnimationFrame(() => {
          frameRef.current = 0
          const pct = pctAt(pendingXRef.current)
          if (pct === null) return
          dragPctRef.current = pct
          setDragPct(pct)
        })
      }

      /** Press anywhere on the track: the knob goes there, nothing is written yet. */
      const beginDrag = (event) => {
        if (loading) return
        if (event.pointerType === 'mouse' && event.button !== 0) return
        const track = trackRef.current
        if (track === null) return
        event.preventDefault()
        if (typeof onBegin === 'function') onBegin()
        draggingRef.current = true
        dragPctRef.current = pctAt(event.clientX)
        setDragPct(dragPctRef.current)
        if (typeof track.focus === 'function') track.focus()
        try { track.setPointerCapture(event.pointerId) } catch { /* capture is optional */ }
      }

      const moveDrag = (event) => {
        if (!draggingRef.current) return
        // A release outside the window leaves the flag set with no button held.
        if (event.pointerType === 'mouse' && event.buttons === 0) return
        event.preventDefault()
        paintPointer(event.clientX)
      }

      /** Release decides the stop; the write happens here and only here. */
      const endDrag = (event) => {
        if (!draggingRef.current) return
        draggingRef.current = false
        // Take the last coalesced position, so the release lands where the pointer is.
        if (frameRef.current !== 0) {
          window.cancelAnimationFrame(frameRef.current)
          frameRef.current = 0
          const late = pctAt(pendingXRef.current)
          if (late !== null) dragPctRef.current = late
        }
        const pct = dragPctRef.current
        dragPctRef.current = null
        setDragPct(null)
        const track = trackRef.current
        if (track !== null && event !== undefined && event.pointerId !== undefined) {
          try { if (track.hasPointerCapture(event.pointerId)) track.releasePointerCapture(event.pointerId) } catch { /* already released */ }
        }
        if (pct === null) return
        commitStop(indexFromPct(stops, pct), true)
      }

      const onKeyDown = (event) => {
        if (loading) return
        const index = dragPct === null ? shownIndex : indexFromPct(stops, dragPct)
        let next = null
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = Math.max(0, index - 1)
        else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = Math.min(stops.length - 1, index + 1)
        else if (event.key === 'Home') next = 0
        else if (event.key === 'End') next = stops.length - 1
        if (next === null) return
        event.preventDefault()
        event.stopPropagation()
        if (next !== index) commitStop(next, false)
      }

      // A release anywhere still ends the drag, even if the track lost the
      // pointer; a cancellation drops it without committing a stop.
      React.useEffect(() => {
        if (!active) return
        const onPointerUp = (event) => { endDrag(event) }
        const onPointerCancel = () => { cancelDrag() }
        const onBlur = () => { endDrag() }
        window.addEventListener('pointerup', onPointerUp)
        window.addEventListener('pointercancel', onPointerCancel)
        window.addEventListener('blur', onBlur)
        return () => {
          window.removeEventListener('pointerup', onPointerUp)
          window.removeEventListener('pointercancel', onPointerCancel)
          window.removeEventListener('blur', onBlur)
        }
      })

      /** Drop an in-flight drag without committing, used when the panel closes. */
      const cancelDrag = () => {
        if (frameRef.current !== 0) { window.cancelAnimationFrame(frameRef.current); frameRef.current = 0 }
        draggingRef.current = false
        dragPctRef.current = null
        setDragPct(null)
      }

      return {
        dragPct, trackRef, laneRef,
        displayIndex, displayValue, displayPct,
        handlers: {
          onPointerDown: beginDrag,
          onPointerMove: moveDrag,
          onPointerUp: endDrag,
          // A cancellation drops the drag; only a release commits its stop.
          onPointerCancel: cancelDrag,
          onKeyDown,
        },
        commitStop, cancelDrag,
      }
    }

    /** One labeled snap-to-stops slider field: head, track, ticks, exact input. */
    function SliderField(props) {
      const s = props.slider
      return h('div', { className: 'cg-field' },
        h('div', { className: 'cg-head' },
          h('span', { className: 'cg-title' }, props.title),
          h('span', { className: 'cg-value', 'data-pending': props.pending ? 'true' : 'false' }, props.format(s.displayValue)),
        ),
        props.note === undefined ? null : h('div', { className: 'cg-note-line' }, props.note),
        h('div', Object.assign({
          ref: s.trackRef, className: 'cg-track', role: 'slider',
          tabIndex: props.loading ? -1 : 0,
          'aria-label': props.ariaLabel,
          'aria-valuemin': 0,
          'aria-valuemax': props.stops.length - 1,
          'aria-valuenow': s.displayIndex,
          'aria-valuetext': props.format(s.displayValue),
          'aria-disabled': props.loading ? 'true' : undefined,
          'data-dragging': s.dragPct === null ? 'false' : 'true',
          'data-disabled': props.loading ? 'true' : 'false',
          style: { '--cg-p': (s.displayPct * 100).toFixed(4) + '%' },
        }, s.handlers),
          h('div', { ref: s.laneRef, className: 'cg-lane' },
            h('div', { className: 'cg-fill' }),
            h('span', { className: 'cg-knob' }),
          ),
        ),
        h('div', { className: 'cg-ticks' },
          props.labels.map((label, index) => h('span', {
            key: index,
            className: 'cg-tick',
            'data-on': index === s.displayIndex ? 'true' : 'false',
            style: { left: (stopPct(props.stops, index) * 100).toFixed(4) + '%' },
            onPointerDown: (event) => {
              event.preventDefault()
              if (props.loading) return
              s.commitStop(index, true)
            },
          }, label)),
        ),
        h('div', { className: 'cg-row' },
          h('input', {
            ref: props.inputRef, className: 'cg-input', inputMode: props.inputMode, value: props.draft,
            placeholder: props.placeholder,
            disabled: props.loading,
            onChange: props.onEdit,
            onBlur: props.onCommit,
            onKeyDown: props.onDraftKeyDown,
            'aria-invalid': props.invalid ? 'true' : 'false',
            'aria-label': props.exactLabel,
            'data-invalid': props.invalid ? 'true' : 'false',
          }),
          props.unit === null || props.unit === undefined ? null : h('span', { className: 'cg-unit' }, props.unit),
        ),
        props.invalid ? h('div', { className: 'cg-error', role: 'alert' }, props.invalidText) : null,
        props.failure ? h('div', { className: 'cg-error', role: 'alert' }, props.saveFailedText) : null,
      )
    }

    /** The panel body: both slider fields, the per-pass estimate, and usage. */
    function PanelBody(props) {
      const t = props.t
      const estimate = props.estimate
      return h(React.Fragment, null,
        h(SliderField, Object.assign({ t }, props.threshold)),
        h(SliderField, Object.assign({ t }, props.ratio)),
        estimate === undefined ? null : h('div', { className: 'cg-estimate' },
          h('div', { className: 'cg-estimate-line' },
            estimate.full
              ? t('estimateManual')
              : estimate.known
                ? t('estimate').replace('{retain}', formatTokens(estimate.retain)).replace('{pct}', String(estimate.pct))
                : t('estimateNoWindow').replace('{pct}', String(estimate.pct))),
          estimate.full ? null : h('div', { className: 'cg-estimate-note' }, t('estimateNote')),
        ),
        !props.ready && !props.loading ? h('div', { className: 'cg-error', role: 'alert' }, t('loadFailed')) : null,
        Number.isFinite(props.used) ? h('div', { className: 'cg-meta' },
          h('span', null, t('used')),
          h('span', { className: 'cg-meta-value' }, '~' + formatTokens(props.used)
            + (props.contextWindow === undefined ? '' : ' / ' + formatTokens(props.contextWindow))),
        ) : null,
        h('div', { className: 'cg-hint' }, t('hint')),
      )
    }

    /** The composer tool-row control and its threshold panel. */
    function ContextThreshold(props) {
      const t = props.t
      const store = props.store
      const pressure = typeof props.useProjection === 'function' ? props.useProjection('contextPressure') : undefined
      const snapshot = useSettings(store)
      const [open, setOpen] = React.useState(false)
      const [draft, setDraft] = React.useState('')
      const [preview, setPreview] = React.useState(undefined)
      const [invalid, setInvalid] = React.useState(false)
      const [saving, setSaving] = React.useState(false)
      const [failure, setFailure] = React.useState(null)
      const [ratioDraft, setRatioDraft] = React.useState('')
      const [ratioPreview, setRatioPreview] = React.useState(undefined)
      const [ratioInvalid, setRatioInvalid] = React.useState(false)
      const [savingRatio, setSavingRatio] = React.useState(false)
      const [ratioFailure, setRatioFailure] = React.useState(false)
      const [position, setPosition] = React.useState(null)
      const rootRef = React.useRef(null)
      const panelRef = React.useRef(null)
      const inputRef = React.useRef(null)
      const ratioInputRef = React.useRef(null)
      const draftRef = React.useRef('')
      const ratioDraftRef = React.useRef('')
      const timer = React.useRef(0)
      const ratioTimer = React.useRef(0)
      const focused = React.useRef(false)

      const ready = snapshot.status === 'ready'
      const writable = snapshot.writable === true
      const visible = snapshot.contextThreshold === true
      const confirmed = ready ? snapshot.thresholdTokens : undefined
      const confirmedRatio = ready ? snapshot.retainCapRatio : undefined
      const loading = confirmed === undefined
      // A read-only profile locks the composer's edits the way it locks the
      // settings switch: the panel still shows the values; nothing writes.
      const locked = loading || !writable
      const shown = preview === undefined ? confirmed : preview
      const shownRatio = ratioPreview === undefined ? confirmedRatio : ratioPreview

      React.useEffect(() => () => {
        window.clearTimeout(timer.current)
        window.clearTimeout(ratioTimer.current)
      }, [])

      // A confirmed value that catches up with the pending preview clears it, so
      // the control shows the stored value rather than a guess.
      React.useEffect(() => {
        if (preview !== undefined && confirmed === preview) setPreview(undefined)
      }, [preview, confirmed])

      React.useEffect(() => {
        if (ratioPreview !== undefined && confirmedRatio === ratioPreview) setRatioPreview(undefined)
      }, [ratioPreview, confirmedRatio])

      // The capability can be turned off while its panel is open in another tab,
      // or from the settings page: drop the panel with it.
      React.useEffect(() => {
        if (!visible && open) setOpen(false)
      }, [visible, open])

      /** Keep one field text and its ref in step, so close paths never read a stale draft. */
      const editDraft = (text) => {
        draftRef.current = text
        setDraft(text)
      }

      const editRatioDraft = (text) => {
        ratioDraftRef.current = text
        setRatioDraft(text)
      }

      /** Hand one threshold to the host; a refused or failed write restores the stored value. */
      const write = (tokens) => {
        if (!writable) { setPreview(undefined); return }
        setSaving(true)
        setFailure(null)
        void store.set('thresholdTokens', tokens)
          // A transport failure settles like a refusal: the pending state is
          // cleared, the shown value rolls back, and the failure is shown.
          .catch(() => false)
          .then((accepted) => {
            setSaving(false)
            if (accepted === true) return
            setPreview(undefined)
            setFailure('saveFailed')
          })
      }

      const writeRatio = (ratio) => {
        if (!writable) { setRatioPreview(undefined); return }
        setSavingRatio(true)
        setRatioFailure(false)
        void store.set('retainCapRatio', ratio)
          .catch(() => false)
          .then((accepted) => {
            setSavingRatio(false)
            if (accepted === true) return
            setRatioPreview(undefined)
            setRatioFailure(true)
          })
      }

      const commitDraft = () => {
        const tokens = parseTokens(draftRef.current)
        if (tokens === null) { setInvalid(true); return }
        setInvalid(false)
        if (tokens === confirmed) { setPreview(undefined); return }
        // One write per value: a close or blur that follows a committed
        // draft must not send the same write again.
        if (saving && preview === tokens) return
        setPreview(tokens)
        write(tokens)
      }

      const commitRatioDraft = () => {
        const ratio = parseRatio(ratioDraftRef.current)
        if (ratio === null) { setRatioInvalid(true); return }
        setRatioInvalid(false)
        if (ratio === confirmedRatio) { setRatioPreview(undefined); return }
        if (savingRatio && ratioPreview === ratio) return
        setRatioPreview(ratio)
        writeRatio(ratio)
      }

      /** Take one stop: the field follows it, and the release of a drag writes at once. */
      const commitThresholdStop = (index, immediate) => {
        const tokens = STOPS[index]
        if (tokens === undefined) return
        window.clearTimeout(timer.current)
        editDraft(String(tokens))
        setInvalid(false)
        setPreview(tokens)
        if (immediate) { write(tokens); return }
        // A held arrow key repeats; one write lands when the key stops moving.
        timer.current = window.setTimeout(() => { write(tokens) }, 260)
      }

      const commitRatioStop = (index, immediate) => {
        const ratio = RATIO_STOPS[index]
        if (ratio === undefined) return
        window.clearTimeout(ratioTimer.current)
        editRatioDraft(String(ratio))
        setRatioInvalid(false)
        setRatioPreview(ratio)
        if (immediate) { writeRatio(ratio); return }
        ratioTimer.current = window.setTimeout(() => { writeRatio(ratio) }, 260)
      }

      const thresholdSlider = useStopSlider({
        stops: STOPS,
        shown,
        loading: locked,
        active: open,
        onCommit: commitThresholdStop,
        onBegin: () => { window.clearTimeout(timer.current) },
      })
      const ratioSlider = useStopSlider({
        stops: RATIO_STOPS,
        shown: shownRatio,
        loading: locked,
        active: open,
        onCommit: commitRatioStop,
        onBegin: () => { window.clearTimeout(ratioTimer.current) },
      })

      const close = () => {
        window.clearTimeout(timer.current)
        window.clearTimeout(ratioTimer.current)
        thresholdSlider.cancelDrag()
        ratioSlider.cancelDrag()
        commitDraft()
        commitRatioDraft()
        setOpen(false)
      }

      React.useEffect(() => {
        if (!open) {
          setPosition(null)
          setPreview(undefined)
          setRatioPreview(undefined)
          setInvalid(false)
          setRatioInvalid(false)
          return
        }
        editDraft(confirmed === undefined ? '' : String(confirmed))
        editRatioDraft(confirmedRatio === undefined ? '' : String(confirmedRatio))
        setPreview(undefined)
        setRatioPreview(undefined)
        setInvalid(false)
        setRatioInvalid(false)
        const measure = () => {
          const element = rootRef.current
          if (element === null) return
          const rect = element.getBoundingClientRect()
          setPosition({
            right: Math.max(12, window.innerWidth - rect.right),
            bottom: Math.max(12, window.innerHeight - rect.top + 8),
          })
        }
        measure()
        window.addEventListener('resize', measure)
        window.addEventListener('scroll', measure, true)
        return () => {
          window.removeEventListener('resize', measure)
          window.removeEventListener('scroll', measure, true)
        }
      }, [open, confirmed, confirmedRatio])

      // Move focus into the panel once per opening, so it is reachable by keyboard.
      React.useEffect(() => {
        if (!open) { focused.current = false; return }
        if (position === null || focused.current) return
        focused.current = true
        const track = thresholdSlider.trackRef.current
        const target = track !== null && track.getAttribute('aria-disabled') !== 'true'
          ? track
          : panelRef.current
        if (target !== null && typeof target.focus === 'function') target.focus()
      }, [open, position])

      React.useEffect(() => {
        if (!open) return
        const onPointerDown = (event) => {
          const target = event.target
          if (rootRef.current?.contains(target) === true) return
          if (panelRef.current?.contains(target) === true) return
          close()
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          close()
          const element = rootRef.current
          if (element !== null && typeof element.focus === 'function') element.focus()
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown)
        }
      })

      const editTyped = (event) => {
        window.clearTimeout(timer.current)
        editDraft(event.target.value)
        setInvalid(false)
      }

      const editRatioTyped = (event) => {
        window.clearTimeout(ratioTimer.current)
        editRatioDraft(event.target.value)
        setRatioInvalid(false)
      }

      const onDraftKeyDown = (event) => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        window.clearTimeout(timer.current)
        commitDraft()
      }

      const onRatioDraftKeyDown = (event) => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        window.clearTimeout(ratioTimer.current)
        commitRatioDraft()
      }

      /** Both fields make the dialog loop cheap: Tab leaves only into the page otherwise. */
      const onPanelKeyDown = (event) => {
        if (event.key !== 'Tab') return
        const order = [
          thresholdSlider.trackRef.current,
          ratioSlider.trackRef.current,
          inputRef.current,
          ratioInputRef.current,
        ].filter((element) => element !== null && element.getAttribute('aria-disabled') !== 'true')
        if (order.length === 0) return
        const first = order[0]
        const last = order[order.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      }

      const used = Number.isFinite(pressure?.projectedTokens)
        ? pressure.projectedTokens
        : pressure?.pressureTokens
      const contextWindow = Number.isFinite(pressure?.contextWindow) ? pressure.contextWindow : undefined

      // While a pointer holds a track, the estimate follows the stop it would land on.
      const estimateThreshold = thresholdSlider.dragPct === null ? shown : thresholdSlider.displayValue
      const estimateRatio = ratioSlider.dragPct === null ? shownRatio : ratioSlider.displayValue
      const estimate = ready && Number.isFinite(estimateThreshold)
        ? estimateRetention({ threshold: estimateThreshold, capRatio: estimateRatio, contextWindow, used })
        : undefined

      const panel = position === null ? null : h('div', {
        ref: panelRef, className: 'cg-panel', role: 'dialog', 'aria-label': t('panel'),
        tabIndex: -1,
        onKeyDown: onPanelKeyDown,
        'data-pending': saving || savingRatio ? 'true' : 'false',
        style: { right: position.right, bottom: position.bottom },
      }, h(PanelBody, {
        t,
        loading,
        ready,
        threshold: {
          slider: thresholdSlider,
          loading: locked,
          stops: STOPS,
          labels: STOP_LABELS,
          title: t('panel'),
          ariaLabel: t('slider'),
          format: formatTokens,
          draft,
          placeholder: t('placeholder'),
          exactLabel: t('exact'),
          unit: t('unit'),
          inputMode: 'numeric',
          invalid,
          invalidText: t('invalid'),
          saveFailedText: t('saveFailed'),
          failure: failure !== null,
          pending: saving,
          inputRef,
          onEdit: editTyped,
          onCommit: commitDraft,
          onDraftKeyDown,
        },
        ratio: {
          slider: ratioSlider,
          loading: locked,
          stops: RATIO_STOPS,
          labels: RATIO_STOP_LABELS,
          title: t('ratio'),
          note: t('ratioNote'),
          ariaLabel: t('ratio'),
          format: formatRatio,
          draft: ratioDraft,
          placeholder: t('ratioPlaceholder'),
          exactLabel: t('ratioExact'),
          unit: null,
          inputMode: 'decimal',
          invalid: ratioInvalid,
          invalidText: t('ratioInvalid'),
          saveFailedText: t('ratioSaveFailed'),
          failure: ratioFailure,
          pending: savingRatio,
          inputRef: ratioInputRef,
          onEdit: editRatioTyped,
          onCommit: commitRatioDraft,
          onDraftKeyDown: onRatioDraftKeyDown,
        },
        estimate,
        used,
        contextWindow,
      }))

      // The switch lives on the settings page: with the capability off, its
      // control leaves the composer entirely. Hooks above must still run.
      if (!visible) return null

      return h(React.Fragment, null,
        h('button', {
          ref: rootRef, type: 'button', className: 'cg-trigger',
          'aria-haspopup': 'dialog',
          'aria-expanded': open ? 'true' : 'false',
          'data-open': open ? 'true' : 'false',
          onClick: () => { if (open) close(); else setOpen(true) },
        }, t('label')),
        open && panel !== null
          ? (createPortal === undefined ? panel : createPortal(panel, document.body))
          : null,
      )
    }

    /** Install the stylesheet once and drop it again on teardown. */
    function installStyles() {
      const tagId = 'dsh-context-threshold-guard/styles'
      if (typeof document === 'undefined' || document.querySelector('style[data-plugin-css="' + tagId + '"]')) {
        return function () {}
      }
      const tag = document.createElement('style')
      tag.dataset.plugin = 'dsh-context-threshold-guard'
      tag.dataset.pluginCss = tagId
      tag.textContent = CSS
      document.head.append(tag)
      return function () {
        tag.remove()
      }
    }

    const inject = ['slots', 'locale']

    function apply(ctx) {
      ctx.effect(function () {
        return ctx.locale.register(NS, { zh: zh, en: en })
      }, 'dsh-context-threshold-guard: dictionaries')
      ctx.effect(installStyles, 'dsh-context-threshold-guard: styles')

      // The settings page and the composer control both edit this plugin's
      // volatile Config, so they exist only where the settings domain is
      // composed. Everything else keeps working without it.
      ctx.inject(['configForms'], function (settingsCtx) {
        const forms = settingsCtx.configForms
        const store = createSettingsStore(forms)

        settingsCtx.effect(function () {
          return forms.whileServed([ENTRY_ID], function () {
            return settingsCtx.slots.inject(SETTINGS_SLOT, function () {
              return settingsCtx.slots.register({
                name: SETTINGS_SLOT,
                id: ENTRY_ID,
                order: 40,
                label: function () { return settingsCtx.locale.bind(NS)('nav') },
                locale: NS,
                inject: function () { return { store: store } },
              }, GuardSection)
            })
          })
        }, 'dsh-context-threshold-guard: settings page')

        settingsCtx.effect(function () {
          return forms.whileServed([ENTRY_ID], function () {
            return settingsCtx.slots.inject(COMPOSER_SLOT, function () {
              return settingsCtx.slots.register({
                name: COMPOSER_SLOT,
                id: 'dsh-context-threshold-guard-context',
                order: 20,
                locale: NS,
                inject: function () { return { store: store } },
              }, ContextThreshold)
            })
          })
        }, 'dsh-context-threshold-guard: context control')
      })
    }

    /**
     * Test seam: the presentational internals the harness renders directly,
     * beyond the two slot registrations the loader consumes.
     */
    const testing = { PanelBody, estimateRetention, parseRatio, formatRatio, valuePct }

    return { inject, apply, testing }
  },
})
