// איסוף: מביא את השיחות משרת השיחות של Claude ובונה תמונת מצב אחת.
// נתון שלא התקבל נשאר null (בפאנל: "—"), לעולם לא מספר מומצא.
import type { EngineInterface } from 'claude-code'

import type { Card, Plan, Snapshot, Status } from '../types'
import {
  DAY,
  HOUR,
  activityOf,
  cut,
  hourlyOf,
  ingest,
  isWaiting,
  local,
  newEvents,
  parseReply,
  planOf,
  statusOf,
} from './data'
import type { Events, Obj } from './data'

const SERVER = 'claude-code-remote'
const WAITING_WINDOW = 7 * DAY
const FULL_LIST_EVERY = 60_000
const PLAN_EVERY = 3 * 60_000
/** תקרת דפי אירועים (100 בדף) לשיחה בטעינה הראשונה */
const MAX_PAGES = 60
const KINDS = ['assistant', 'user', 'result', 'control_request']

const rows = new Map<string, Obj>()
/** שיחות בארכיון: בלי כרטיס, אבל מה שעלו היום נספר */
const archived = new Map<string, Obj>()
const details = new Map<string, { stamp: string; data: Obj }>()
const events = new Map<string, Events>()
/** שיחות שלא פעלו מאז חצות: ידוע שלא עלו היום כלום */
const quiet = new Set<string>()
/** שיחות שהאירועים שלהן לא נטענו ברענון האחרון */
const failed = new Set<string>()
const plans = new Map<string, { at: number; plan: Plan | null }>()
let lastFullList = 0
let isTotalPartial = false

export async function call($: EngineInterface, tool: string, args: Obj): Promise<Obj> {
  const reply = await $.mcp.call(SERVER, tool, args)
  const text = reply.content.map(block => ('text' in block ? String(block.text) : '')).join('\n')
  if (reply.isError) throw new Error(cut(text, 200) || 'שרת השיחות החזיר שגיאה')

  return parseReply(text)
}

/** מריץ עד 4 במקביל; כישלון של אחת לא עוצר את השאר. */
async function each<T>(list: T[], work: (one: T) => Promise<void>) {
  const queue = [...list]
  const worker = async () => {
    for (let one = queue.shift(); one !== undefined; one = queue.shift()) await work(one).catch(() => undefined)
  }
  await Promise.all([worker(), worker(), worker(), worker()])
}

async function loadList($: EngineInterface, now: number) {
  const isFull = now - lastFullList >= FULL_LIST_EVERY
  const seen = new Map<string, Obj>()
  let after: string | undefined
  let hasMore = false
  for (let page = 0; page < (isFull ? 20 : 1); page++) {
    const reply = await call($, 'list_sessions', { limit: 100, ...(after ? { after_id: after } : {}) })
    for (const row of reply.data ?? []) seen.set(row.id, row)
    hasMore = Boolean(reply.has_more)
    after = reply.last_id
    if (!hasMore || !after) break
  }
  if (isFull) {
    rows.clear()
    isTotalPartial = hasMore
    lastFullList = now
  }
  for (const [id, row] of seen) rows.set(id, row)
  for (const [id, row] of rows) {
    if (!String(row.session_status).includes('ARCHIVED')) {
      archived.delete(id)
      continue
    }
    archived.set(id, row)
    rows.delete(id)
  }
}

async function loadDetail($: EngineInterface, row: Obj) {
  const stamp = `${row.updated_at} ${row.session_status} ${row.status_bucket}`
  const held = details.get(row.id)
  if (held?.stamp === stamp && statusOf(row) !== 'working') return
  details.set(row.id, { stamp, data: await call($, 'get_session', { session_id: row.id }) })
}

async function loadEvents($: EngineInterface, id: string, since: number) {
  const held = events.get(id)
  if (held) {
    // רק מה שחדש מאז הפעם הקודמת
    for (let page = 0; page < MAX_PAGES; page++) {
      const reply = await call($, 'list_events', {
        session_id: id,
        limit: 100,
        kinds: KINDS,
        ...(held.lastId ? { after_id: held.lastId } : {}),
      })
      ingest(held, reply.data ?? [])
      if (reply.last_id) held.lastId = reply.last_id
      if (!reply.has_more || !reply.last_id) break
    }

    return
  }
  const fresh = newEvents()
  let before: string | undefined
  let isWhole = false
  for (let page = 0; page < MAX_PAGES; page++) {
    const reply = await call($, 'list_events', {
      session_id: id,
      limit: 100,
      kinds: KINDS,
      ...(before ? { before_id: before } : {}),
    })
    if (page === 0) fresh.lastId = reply.last_id
    ingest(fresh, reply.data ?? [])
    before = reply.first_id
    if (!reply.has_more || !before) {
      fresh.coveredFrom = 0
      isWhole = true
      break
    }
    if (fresh.coveredFrom <= since) {
      isWhole = true
      break
    }
  }
  if (!isWhole) fresh.isCostPartial = true
  events.set(id, fresh)
}

/** PLAN.md: בשיחה הזו מהדיסק; בשיחה אחרת רק מה שנדחף לענף שלה ב-GitHub. */
async function loadPlan($: EngineInterface, id: string, isSelf: boolean, now: number) {
  const held = plans.get(id)
  if (held && now - held.at < PLAN_EVERY) return
  let plan: Plan | null = null
  if (isSelf) {
    const text = await $.fs.read(`${await $.session.root()}/PLAN.md`).catch(() => null)
    plan = text === null ? null : planOf(text)
  } else {
    const { repo, branch } = placeOf(details.get(id)?.data)
    if (repo && branch) {
      const path = `repos/${repo}/contents/PLAN.md?ref=${encodeURIComponent(branch)}`
      const got = await $.process
        .run(['gh', 'api', '-H', 'Accept: application/vnd.github.raw', path], { timeoutMs: 15_000 })
        .catch(() => null)
      if (got?.exitCode === 0) plan = planOf(got.stdout)
    }
  }
  plans.set(id, { at: now, plan })
}

function placeOf(detail: Obj | undefined): { repo: string | null; branch: string | null } {
  const context: Obj = detail?.session_context ?? {}
  const info: Obj | undefined = context.outcomes?.[0]?.git_repository?.git_info
  const url = String(context.sources?.[0]?.git_repository?.url ?? '')
  const repo = info?.repo ?? url.match(/github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/)?.[1] ?? null
  const current = Object.values((detail?.external_metadata?.current_branches ?? {}) as Obj)[0]

  return {
    repo: typeof repo === 'string' && /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : null,
    branch: String(current ?? info?.branches?.[0] ?? '') || null,
  }
}

function doingOf(row: Obj, detail: Obj | undefined, status: Status, ev: Events | undefined): string {
  const summary: Obj = detail?.post_turn_summary ?? row.post_turn_summary ?? {}
  if (row.session_status === 'SESSION_STATUS_REQUIRES_ACTION' && ev?.ask) {
    const { tool, text } = ev.ask
    if (tool === 'AskUserQuestion') return text || 'שאלה עם אפשרויות לבחירה'
    if (tool === 'ExitPlanMode') return `לאשר תוכנית: ${text}`

    return `לאשר ${tool}${text ? `: ${text}` : ''}`
  }
  if (status === 'working') return detail?.task_summary ?? row.task_summary ?? ''
  if (isWaiting(status)) return summary.needs_action || summary.status_detail || summary.recent_action || ''

  return summary.recent_action || summary.status_detail || ''
}

function waitingSince(row: Obj, detail: Obj | undefined, status: Status, ev: Events | undefined): number | null {
  if (!isWaiting(status)) return null
  if (row.session_status === 'SESSION_STATUS_REQUIRES_ACTION' && ev?.ask) return ev.ask.at
  const asked = Date.parse(detail?.external_metadata?.open_ask?.asked_at ?? '')
  if (Number.isFinite(asked)) return asked
  const ended = Number(detail?.external_metadata?.turn?.ended_at)

  return Number.isFinite(ended) && ended > 0 ? ended : Date.parse(row.updated_at)
}

type Self = { id: string; percent: number | null; usd: number | null }

async function readSelf($: EngineInterface): Promise<Self> {
  const raw = (await $.env.get('CLAUDE_CODE_REMOTE_SESSION_ID').catch(() => undefined)) ?? ''
  const usage = await $.session.usage().catch(() => null)

  return {
    id: raw.replace(/^cse_/, 'session_'),
    percent: usage?.context.percent ?? null,
    usd: usage?.cost?.usd ?? null,
  }
}

const RANK: Record<Status, number> = { approval: 0, question: 1, working: 2, failed: 3, done: 4 }

function compose(now: number, self: Self, extra: number, picked: Obj[], isLoading: boolean): Snapshot {
  const { day, hour } = local(now)
  const hourly = Array.from({ length: 24 }, () => 0)
  let isCostPartial = failed.size > 0
  const cards = picked.map((row): Card => {
    const detail = details.get(row.id)?.data
    const live = detail && detail.updated_at >= row.updated_at ? { ...row, ...detail } : row
    const ev = events.get(row.id) ?? (quiet.has(row.id) ? { ...newEvents(), coveredFrom: 0 } : undefined)
    const status = statusOf(live, ev?.ask?.tool)
    const isSelf = row.id === self.id
    const meta: Obj = detail?.external_metadata ?? {}

    let costToday: number | null = null
    if (ev) {
      const mine = hourlyOf(ev, day)
      // בשיחה הזו ידועה גם העלות של התור שרץ עכשיו
      if (isSelf && self.usd !== null) mine[hour]! += Math.max(0, self.usd - ev.lastTotal)
      mine.forEach((usd, i) => (hourly[i]! += usd))
      costToday = mine.reduce((sum, usd) => sum + usd, 0)
      if (ev.isCostPartial) isCostPartial = true
    }
    const used = Number(meta.context_usage?.used_tokens) || 0
    const max = Number(meta.context_usage?.max_tokens) || 0
    const total = Number(meta.usage?.cost_usd)

    return {
      id: row.id,
      title: cut(live.title || 'שיחה בלי שם', 80),
      project: placeOf(detail).repo?.split('/')[1] ?? '',
      status,
      doing: cut(String(doingOf(live, detail, status, ev)), 220),
      waitingSince: waitingSince(live, detail, status, ev),
      createdAt: Date.parse(row.created_at),
      updatedAt: Math.max(Date.parse(live.updated_at), ev?.lastAt ?? 0),
      contextPercent: isSelf ? self.percent : used > 0 && max > 0 ? Math.round((used / max) * 100) : null,
      costTotal: isSelf && self.usd !== null ? self.usd : Number.isFinite(total) ? total : null,
      costToday,
      workTodayMs: ev ? (ev.work[day] ?? 0) : null,
      plan: plans.get(row.id)?.plan ?? null,
      activity: ev ? activityOf(ev, now) : null,
      isSelf,
    }
  })
  for (const id of archived.keys()) {
    const ev = events.get(id)
    if (!ev) continue
    hourlyOf(ev, day).forEach((usd, i) => (hourly[i]! += usd))
    if (ev.isCostPartial) isCostPartial = true
  }
  cards.sort(
    (a, b) =>
      RANK[a.status] - RANK[b.status] ||
      (isWaiting(a.status) ? (a.waitingSince ?? 0) - (b.waitingSince ?? 0) : b.updatedAt - a.updatedAt),
  )
  const olderWaiting = [...rows.values()].filter(
    row => isWaiting(statusOf(row)) && now - Date.parse(row.updated_at) > WAITING_WINDOW,
  ).length

  return {
    at: now,
    error: null,
    isLoading,
    total: rows.size,
    isTotalPartial,
    olderWaiting,
    hiddenCount: Math.max(0, rows.size - picked.length),
    cards,
    hourly,
    hour,
    costToday: hourly.reduce((sum, usd) => sum + usd, 0),
    isCostPartial,
  }
}

/** רענון אחד. `publish` נקרא פעמיים: מיד כשיש רשימה, ושוב כשהעלויות נטענו. */
export async function refresh($: EngineInterface, extra: number, publish: (snapshot: Snapshot) => Promise<void>) {
  const now = await $.clock.now()
  const self = await readSelf($)
  await loadList($, now)

  const byDate = [...rows.values()].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
  const age = (row: Obj) => now - Date.parse(row.updated_at)
  const isMain = (row: Obj) =>
    row.id === self.id ||
    statusOf(row) === 'working' ||
    age(row) < DAY ||
    (isWaiting(statusOf(row)) && age(row) < WAITING_WINDOW)
  const main = byDate.filter(isMain)
  const picked = [...main, ...byDate.filter(row => !isMain(row)).slice(0, extra)]

  await each(picked, row => loadDetail($, row))
  const since = Math.min(now - local(now).sinceMidnight, now - HOUR)
  const active = main.filter(
    row => statusOf(row) === 'working' || row.id === self.id || row.session_status === 'SESSION_STATUS_REQUIRES_ACTION' || Date.parse(row.updated_at) >= since,
  )
  active.push(...[...archived.values()].filter(row => Date.parse(row.updated_at) >= since))
  if (active.some(row => !events.has(row.id))) await publish(compose(now, self, extra, picked, true))
  failed.clear()
  await each(active, async row => {
    failed.add(row.id)
    await loadEvents($, row.id, since)
    failed.delete(row.id)
  })
  quiet.clear()
  for (const row of main) if (!active.includes(row)) quiet.add(row.id)
  await publish(compose(now, self, extra, picked, false))
  await each(main, row => loadPlan($, row.id, row.id === self.id, now))
  await publish(compose(now, self, extra, picked, false))
}

export async function send($: EngineInterface, id: string, text: string): Promise<void> {
  const reply = await $.mcp.call(SERVER, 'send_message', { session_id: id, message: text })
  const said = reply.content.map(block => ('text' in block ? String(block.text) : '')).join(' ')
  if (reply.isError || !/delivered/.test(said)) throw new Error(cut(said, 160) || 'ההודעה לא נמסרה')
}
