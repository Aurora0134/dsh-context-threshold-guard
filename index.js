/**
 * Host half of the dsh-context-threshold-guard bundle.
 *
 * One capability: a user-set context threshold layered on top of the shipped
 * compaction policy. At every step boundary the session is priced; once the
 * measured tokens pass the threshold, the oldest history is compacted
 * through the official compaction service and the turn continues. The
 * shipped policy keeps priority: when the official pressure trigger already
 * owns the decision, this plugin yields.
 *
 * The capability gate is a volatile Config field: a settings write commits the
 * new value into this plugin's running references without remounting it, so
 * every reader below asks for the current value instead of caching one at
 * apply time.
 *
 * @module dsh-context-threshold-guard
 */

import { createRequire } from 'node:module'
import path from 'node:path'

/** Loader row id, plugin name, and the settings namespace the browser half writes. */
export const name = 'dsh-context-threshold-guard'

/**
 * Harness roots that own the shipped packages. The desktop build ships them
 * inside the application archive; a CLI installation names its package
 * directory in the environment.
 * @returns {string[]} candidate roots, nearest first.
 */
function harnessRoots() {
  const roots = []
  const fromEnv = typeof process.env.DSH_INSTALL_DIR === 'string' ? process.env.DSH_INSTALL_DIR : ''
  if (fromEnv !== '') roots.push(fromEnv)
  if (typeof process.resourcesPath === 'string' && process.resourcesPath !== '') {
    roots.push(path.join(process.resourcesPath, 'app.asar', 'dsh'))
    roots.push(path.join(process.resourcesPath, 'dsh'))
  }
  return roots
}

/**
 * Load the schema factory from the installation that hosts this plugin.
 *
 * A profile bundle resolves bare specifiers from its own directory, which has
 * no access to the shipped packages, so the input validation schema is required
 * from the installation anchor instead. Without it the plugin still runs with
 * the capability enabled by default and without a settings entry.
 * @returns {object | undefined} the schemastery factory.
 */
function schemaFactory() {
  for (const root of harnessRoots()) {
    try {
      const requireFromInstall = createRequire(path.join(root, 'package.json'))
      const loaded = requireFromInstall('@deepseek-ai/schemastery')
      const factory = loaded?.default ?? loaded
      if (typeof factory === 'function' && typeof factory.object === 'function') return factory
    } catch {
      /* try the next candidate root */
    }
  }
  return undefined
}

const z = schemaFactory()

/** Threshold used by a fresh installation: the middle of the offered stops. */
const DEFAULT_THRESHOLD_TOKENS = 500000

/** Accepted threshold range, matching what the composer control can produce. */
const MIN_THRESHOLD_TOKENS = 10000
const MAX_THRESHOLD_TOKENS = 10000000

/** Fallback retention when the compaction backend exposes none. */
const FALLBACK_RETAIN_RATIO = 0.25

/**
 * Default retained-tail cap as a fraction of the manual threshold. The
 * backend's retention policy sizes its own near-window trigger (16% of a 1M
 * window keeps 160k); against a far lower manual threshold that budget would
 * eat most of the compactable history, so every firing would select a sliver
 * no summary can shrink. A cap of 0 hands the whole span to the summary, the
 * manual /compact shape. Exposed as the `retainCapRatio` field so the
 * composer control can tune it live.
 */
const DEFAULT_RETAIN_CAP_RATIO = 0.4

/**
 * Smallest span worth one summary model call. Below it the replacement cannot
 * come back smaller than its framing overhead, so the firing is skipped.
 */
const MIN_COMPACT_SPAN_TOKENS = 2048

/**
 * Plugin Config. Every field is volatile, so a settings write applies to the
 * running plugin and the browser form can edit it without a reload.
 */
export const Config = z === undefined ? undefined : z.object({
  contextThreshold: z.boolean()
    .default(true)
    .description('Compact older history once the session passes the threshold.')
    .volatile(),
  thresholdTokens: z.number()
    .min(MIN_THRESHOLD_TOKENS)
    .max(MAX_THRESHOLD_TOKENS)
    .step(1)
    .default(DEFAULT_THRESHOLD_TOKENS)
    .description('Context threshold in tokens at which older history is compacted.')
    .volatile(),
  retainCapRatio: z.number()
    .min(0)
    .max(0.8)
    .step(0.01)
    .default(DEFAULT_RETAIN_CAP_RATIO)
    .description('Retained-tail cap as a fraction of the manual threshold.')
    .volatile(),
})

/**
 * Read one Config field as a plain value.
 *
 * A volatile field parses into a reference read with `.get()`; a non-volatile
 * one is already the value. The running reference keeps its identity across a
 * volatile commit, so readers always see the current setting.
 * @param {object | undefined} config - resolved plugin config.
 * @param {string} field - Config field name.
 * @returns {unknown} the current value, or undefined when the field is absent.
 */
function readField(config, field) {
  const raw = config?.[field]
  if (raw === null || typeof raw !== 'object') return raw
  return typeof raw.get === 'function' ? raw.get() : raw
}

/**
 * One boolean capability gate, defaulting to on.
 * @param {object | undefined} config - resolved plugin config.
 * @param {string} field - Config field name.
 * @returns {boolean} whether the capability is on.
 */
function flagOf(config, field) {
  const value = readField(config, field)
  return typeof value === 'boolean' ? value : true
}

/**
 * Read the live threshold from the volatile config field.
 * @param {object | undefined} config - resolved plugin config.
 * @returns {number} threshold in tokens.
 */
function thresholdOf(config) {
  const value = Number(readField(config, 'thresholdTokens'))
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_THRESHOLD_TOKENS
  return Math.floor(value)
}

/**
 * Read the live retained-tail cap from the volatile config field.
 * @param {object | undefined} config - resolved plugin config.
 * @returns {number} cap as a fraction of the manual threshold; 0 keeps only
 *   the newest surface node, like the manual path.
 */
function capRatioOf(config) {
  const value = Number(readField(config, 'retainCapRatio'))
  if (!Number.isFinite(value) || value < 0 || value >= 1) return DEFAULT_RETAIN_CAP_RATIO
  return value
}

/**
 * Error text without the stack.
 * @param {unknown} error - thrown value.
 * @returns {string} message text.
 */
function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * How one surface event changes the number of unanswered tool calls.
 * @param {object | undefined} event - session event on the surface.
 * @returns {number} signed change.
 */
function toolCallDelta(event) {
  if (event === undefined) return 0
  if (event.type === 'assistant/message') {
    const content = event.data?.message?.content
    if (!Array.isArray(content)) return 0
    return content.filter((block) => block?.type === 'tool-call').length
  }
  if (event.type === 'tool/result') return -1
  return 0
}

/**
 * Read one surface event without assuming the accessor exists.
 * @param {object} session - session supplying the log.
 * @param {number} seq - surface event sequence.
 * @returns {object | undefined} the event.
 */
function surfaceEvent(session, seq) {
  if (typeof session.eventAt !== 'function') return undefined
  try {
    return session.eventAt(seq)
  } catch {
    return undefined
  }
}

/**
 * Choose the range to compact: the oldest surface nodes up to a tool-pairing
 * balanced cut that leaves the priced recent tail verbatim.
 *
 * This mirrors the shipped pressure policy's selection - retire the oldest
 * history first, keep the newest tail, never split an assistant tool call from
 * its result, and never put the leading system message inside the range.
 * @param {object} session - session whose surface is read.
 * @param {object} measurement - token-meter measurement of the same surface.
 * @param {number} retainTokens - newest tail budget kept verbatim.
 * @param {number} minSpanTokens - smallest priced span worth a summary call.
 * @returns {{ start: number, end: number } | null} inclusive range or null.
 */
function selectRange(session, measurement, retainTokens, minSpanTokens = 0) {
  const priced = measurement?.nodes
  const surface = session.surface?.nodes
  if (!Array.isArray(priced) || !Array.isArray(surface) || priced.length === 0) return null
  if (priced.length !== surface.length) return null
  if (surface.some((seq, index) => seq !== priced[index]?.seq)) return null

  const head = surfaceEvent(session, surface[0])
  const firstIdx = head !== undefined && head.type === 'system/message' ? 1 : 0
  if (surface.length - firstIdx < 2) return null

  // Balanced cuts: a cut is safe while no assistant tool call opened before it
  // is still waiting for its result after it.
  const balanced = [true]
  let openCalls = 0
  for (const seq of surface) {
    openCalls += toolCallDelta(surfaceEvent(session, seq))
    balanced.push(openCalls === 0)
  }

  let accumulated = 0
  let keepFromIdx = priced.length
  for (let index = priced.length - 1; index >= 0; index -= 1) {
    accumulated += Number(priced[index]?.tokens) || 0
    keepFromIdx = index
    if (accumulated >= retainTokens) break
  }

  while (keepFromIdx > firstIdx && balanced[keepFromIdx] !== true) keepFromIdx -= 1
  if (keepFromIdx <= firstIdx) return null

  let spanTokens = 0
  for (let index = firstIdx; index < keepFromIdx; index += 1) {
    spanTokens += Number(priced[index]?.tokens) || 0
  }
  if (spanTokens < minSpanTokens) return null

  return { start: surface[firstIdx], end: surface[keepFromIdx - 1] }
}

/**
 * Merge the routed model's compaction policy over the backend defaults.
 * @param {object | undefined} backendConfig - live compaction backend config.
 * @param {{ provider?: string, model?: string }} target - routed model.
 * @returns {object} routed policy fields.
 */
function policyOf(backendConfig, target) {
  if (backendConfig === null || typeof backendConfig !== 'object') return {}
  const overrides = Array.isArray(backendConfig.modelPolicies) ? backendConfig.modelPolicies : []
  const match = overrides.find((row) => row?.provider === target?.provider && row?.model === target?.model)
  const pick = (key) => {
    const own = match?.[key]
    return own === undefined ? backendConfig[key] : own
  }
  // Retention inherits as one host-priority decision, never per field: an
  // override retainTokens first, then an override retainRatio, then the
  // global retention on the same order. The merged policy never carries a
  // token count next to a ratio, so a global token count cannot silently
  // out-rank a model override's keep ratio (or the reverse).
  let retainTokens
  let retainRatio
  if (match?.retainTokens !== undefined) {
    retainTokens = match.retainTokens
  } else if (match?.retainRatio !== undefined) {
    retainRatio = match.retainRatio
  } else if (backendConfig.retainTokens !== undefined) {
    retainTokens = backendConfig.retainTokens
  } else {
    retainRatio = backendConfig.retainRatio
  }
  return {
    thresholdRatio: pick('thresholdRatio'),
    headroomTokens: pick('headroomTokens'),
    retainRatio,
    retainTokens,
  }
}

/**
 * The compaction engine that owns one agent's history.
 *
 * Web compositions mount the backend inside each agent preset's isolated group,
 * out of a root-level lookup's reach; the preset registry is the documented
 * reader for such a service. Compositions that mount the backend at the profile
 * root, like the CLI ones, still resolve through the fallback.
 * @param {object} ctx - host context.
 * @param {object} agent - agent whose preset composition is queried.
 * @returns {object | undefined} the compaction engine, or undefined.
 */
function compactionOf(ctx, agent) {
  const registry = ctx.get('agentPresets')
  if (typeof registry?.serviceFor === 'function') {
    const scoped = registry.serviceFor(agent, 'compaction')
    if (scoped !== undefined) return scoped
  }
  return ctx.get('compaction')
}

/**
 * Routed model capacity for the request the step is about to send.
 * @param {object} ctx - host context.
 * @param {object} header - latest durable request header.
 * @param {AbortSignal} signal - turn cancellation signal.
 * @returns {Promise<{ contextWindow: number, reserved: number } | undefined>} capacity.
 */
async function capacityOf(ctx, header, signal) {
  const target = header?.config
  if (typeof target?.provider !== 'string' || typeof target?.model !== 'string') return undefined
  const info = await ctx.llm.resolveModelInfo(target.provider, target.model, signal)
  const contextWindow = info?.context?.contextWindow
  if (typeof contextWindow !== 'number' || !(contextWindow > 0)) return undefined
  const declared = Number(target.maxTokens)
  const fallback = Number(info?.defaultMaxTokens)
  const reserved = Number.isFinite(declared) && declared > 0
    ? declared
    : (Number.isFinite(fallback) && fallback > 0 ? fallback : 0)
  return { contextWindow, reserved }
}

/**
 * The pressure threshold the shipped backend would use for this request, so
 * this plugin can yield whenever the official trigger already owns it.
 * @param {object} policy - routed compaction policy.
 * @param {{ contextWindow: number, reserved: number }} capacity - routed capacity.
 * @returns {number | undefined} official threshold in tokens.
 */
function officialThresholdOf(policy, capacity) {
  const ratio = Number(policy.thresholdRatio)
  if (!Number.isFinite(ratio) || ratio <= 0) return undefined
  const headroom = Number.isFinite(Number(policy.headroomTokens)) ? Number(policy.headroomTokens) : 0
  const byRatio = Math.floor(capacity.contextWindow * ratio)
  const budget = capacity.contextWindow - capacity.reserved - headroom
  return Math.floor(Math.min(byRatio, budget > 0 ? budget : byRatio))
}

/**
 * The newest tail kept verbatim: the backend's retention policy, capped so a
 * manual-threshold firing always leaves a span worth summarizing.
 * @param {object} policy - routed compaction policy.
 * @param {{ contextWindow: number, reserved: number }} capacity - routed capacity.
 * @param {number} threshold - the manual threshold in tokens.
 * @param {number} capRatio - retained-tail cap as a fraction of the threshold.
 * @returns {number} retained tail budget in tokens.
 */
function retainTokensOf(policy, capacity, threshold, capRatio) {
  const explicit = Number(policy.retainTokens)
  const ratio = Number(policy.retainRatio)
  const messageBudget = Math.max(0, capacity.contextWindow - capacity.reserved)
  const policyRetain = Number.isFinite(explicit) && explicit >= 0
    ? Math.floor(explicit)
    : Math.floor(messageBudget * (Number.isFinite(ratio) ? ratio : FALLBACK_RETAIN_RATIO))
  return Math.min(policyRetain, Math.floor(threshold * capRatio))
}

/**
 * Price the session at one step boundary and compact through the official
 * service when the manual threshold is reached.
 * @param {object} options - live pieces the decision needs.
 * @returns {Promise<void>} settles when the step may continue.
 */
async function compactAtThreshold({ ctx, config, agent, signal, warn, log }) {
  if (!flagOf(config, 'contextThreshold')) return
  const session = agent?.session
  if (session === undefined) return
  const threshold = thresholdOf(config)
  const header = typeof session.requestHeader === 'function' ? session.requestHeader() : undefined
  if (header === undefined) return

  const measurement = ctx.tokenMeter.measure(session)
  if (!(measurement.totalTokens >= threshold)) return

  const compaction = compactionOf(ctx, agent)
  const capacity = await capacityOf(ctx, header, signal)
  if (capacity === undefined) return
  const policy = policyOf(compaction?.config, header.config)
  // The shipped policy keeps priority only while its own trigger is armed:
  // with automatic compaction switched off, its threshold never fires, so
  // the manual threshold must act instead of yielding to it.
  const auto = compaction?.config?.auto !== false
  const official = auto ? officialThresholdOf(policy, capacity) : undefined
  // Never take a decision the armed official trigger already owns.
  if (official !== undefined && measurement.totalTokens >= official) return

  const range = selectRange(
    session,
    measurement,
    retainTokensOf(policy, capacity, threshold, capRatioOf(config)),
    MIN_COMPACT_SPAN_TOKENS,
  )
  if (range === null) return

  if (compaction === undefined) {
    warn('dsh-context-threshold-guard: no compaction backend is mounted; the threshold cannot act')
    return
  }

  try {
    const result = await compaction.compactRegion(range.start, range.end, agent, signal)
    log?.info?.(
      'dsh-context-threshold-guard: compacted ' + result.shadowedSeqs.length + ' history items at the manual threshold '
      + '(~' + result.shadowedTokenCount + ' tokens)',
    )
  } catch (error) {
    if (error?.code === 'busy' || error?.name === 'ManualCompactionError') {
      log?.debug?.('dsh-context-threshold-guard: compaction was busy; continuing the turn')
      return
    }
    throw error
  }
}

/**
 * Register the Host half.
 * @param {object} ctx Cordis context
 * @param {object} [config] Loader row config, with volatile fields read live
 */
export function apply(ctx, config = {}) {
  /** The Host logger is optional: without it a diagnostic is dropped silently. */
  let logger
  try {
    logger = ctx.get?.('logger')
  } catch {
    logger = undefined
  }
  const warn = (message) => {
    try {
      logger?.warn?.(message)
    } catch {
      /* logging must never break a turn */
    }
  }

  if (z === undefined) {
    warn('dsh-context-threshold-guard: the settings schema could not be loaded from the installation; the capability keeps its default')
  }

  // Pricing needs the shared meter; the capacity lookup needs the LLM registry.
  // Both live in an optional scope so a composition without them keeps the
  // plugin mounted and inert rather than broken.
  ctx.inject(['tokenMeter', 'llm'], (child) => {
    child.on('agent/pre-step', async ({ agent, signal }, next) => {
      try {
        if (signal === undefined || !signal.aborted) {
          await compactAtThreshold({ ctx: child, config, agent, signal, warn, log: logger })
        }
      } catch (error) {
        // A failed threshold compaction must never fail the turn it interrupted.
        warn('dsh-context-threshold-guard: threshold compaction skipped: ' + messageOf(error))
      }
      return next()
    })
  })

  // Keep the generated settings form off: the composer is this plugin's only
  // settings surface, so the removed capability switch must not reappear.
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber), 'dsh-context-threshold-guard: settings presentation')
  })
}
