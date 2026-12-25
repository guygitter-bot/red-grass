// חישובים טהורים: קריאת התשובות של שרת השיחות והפיכתן לנתונים לתצוגה.
import type { Plan, Status } from '../types'

export const TZ = 'Asia/Jerusalem'
export const SLOT = 5 * 60_000
export const HOUR = 3_600_000
export const DAY = 24 * HOUR

export type Obj = Record<string, any>

/** התשובה עטופה בתגית אבטחה; מוציאים ממנה רק את ה-JSON. */
export function parseReply(text: string): Obj {
  const from = text.indexOf('{"ccr"')
  // השיחה הזו חוזרת בלי עטיפה, וגם התוכן שלה עלול להכיל תגית כזו
  const wrapEnd = text.trimStart().startsWith('<other-session') ? text.lastIndexOf('</other-session') : -1
  const body = text.slice(Math.max(0, from), wrapEnd > from ? wrapEnd : undefined)
  const to = body.lastIndexOf('}')
  if (from < 0 || to < 0) throw new Error('תשובה לא מובנת משרת השיחות')

  return JSON.parse(body.slice(0, to + 1)).ccr
}

const clock = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

export function local(ms: number) {
  const part: Record<string, string> = {}
  for (const { type, value } of clock.formatToParts(new Date(ms))) part[type] = value
  const hour = Number(part.hour)

  return {
    day: `${part.year}-${part.month}-${part.day}`,
    hour,
    minute: Number(part.minute),
    sinceMidnight: ((hour * 60 + Number(part.minute)) * 60 + Number(part.second)) * 1000,
  }
}

export function statusOf(row: Obj, askTool?: string): Status {
  const status = String(row.session_status ?? '').replace('SESSION_STATUS_', '')
  const bucket = String(row.status_bucket ?? '').replace('SESSION_STATUS_BUCKET_', '')
  if (status === 'REQUIRES_ACTION') return askTool === 'AskUserQuestion' ? 'question' : 'approval'
  if (status === 'RUNNING' || status === 'PENDING') return 'working'
  if (bucket === 'BLOCKED') return 'question'
  if (bucket === 'FAILED') return 'failed'

  return 'done'
}

export const isWaiting = (status: Status) => status === 'approval' || status === 'question'

export type Ask = { at: number; tool: string; text: string }

/** מה שנאסף מהאירועים של שיחה אחת. */
export type Events = {
  lastId?: string
  /** נטען אחורה עד הזמן הזה */
  coveredFrom: number
  isCostPartial: boolean
  slots: Record<number, number>
  cost: Record<string, number>
  work: Record<string, number>
  lastTotal: number
  lastAt: number
  ask: Ask | null
}

export const newEvents = (): Events => ({
  coveredFrom: Infinity,
  isCostPartial: false,
  slots: {},
  cost: {},
  work: {},
  lastTotal: 0,
  lastAt: 0,
  ask: null,
})

export function askOf(at: number, request: Obj): Ask {
  const input: Obj = request.input ?? {}
  const what =
    input.questions?.[0]?.question ??
    input.description ??
    input.command ??
    input.plan ??
    input.file_path ??
    request.server_ask_title ??
    ''

  return { at, tool: String(request.tool_name ?? ''), text: String(what).trim() }
}

export function ingest(into: Events, items: Obj[]) {
  for (const item of items) {
    const at = Date.parse(item.created_at)
    if (!Number.isFinite(at)) continue
    into.coveredFrom = Math.min(into.coveredFrom, at)
    into.lastAt = Math.max(into.lastAt, at)
    const slot = Math.floor(at / SLOT)
    into.slots[slot] = (into.slots[slot] ?? 0) + 1

    const request = item.control_request?.internal_anthropic_catchall?.request
    if (request?.subtype === 'can_use_tool' && at >= (into.ask?.at ?? 0)) into.ask = askOf(at, request)

    const result = item.result?.internal_anthropic_catchall
    if (!result) continue
    const { day, hour } = local(at)
    const usage = result.model_usage_since_last_result
    if (usage && typeof usage === 'object') {
      let usd = 0
      for (const one of Object.values(usage) as Obj[]) usd += Number(one.costUSD) || 0
      const key = `${day} ${hour}`
      into.cost[key] = (into.cost[key] ?? 0) + usd
    } else into.isCostPartial = true
    into.work[day] = (into.work[day] ?? 0) + (Number(result.duration_ms) || 0)
    into.lastTotal = Math.max(into.lastTotal, Number(result.total_cost_usd) || 0)
  }
}

export function hourlyOf(events: Events, day: string): number[] {
  return Array.from({ length: 24 }, (_, hour) => events.cost[`${day} ${hour}`] ?? 0)
}

/** 12 משבצות של 5 דקות. מה שלא נטען נשאר null, ולא 0. */
export function activityOf(events: Events, now: number): (number | null)[] {
  const last = Math.floor(now / SLOT)

  return Array.from({ length: 12 }, (_, i) => {
    const slot = last - 11 + i
    const count = events.slots[slot]
    if (count) return count

    return (slot + 1) * SLOT <= events.coveredFrom ? null : 0
  })
}

export function planOf(text: string): Plan | null {
  const boxes = [...text.matchAll(/^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s+(.+)$/gm)]
  if (boxes.length > 0) {
    const done = boxes.filter(box => box[1] !== ' ').length
    const next = boxes.find(box => box[1] === ' ')

    return {
      step: Math.min(done + 1, boxes.length),
      total: boxes.length,
      isDone: !next,
      title: cut((next?.[2] ?? '').replace(/[*_`]/g, ''), 80),
    }
  }
  const heads = [...text.matchAll(/^#{1,4}\s*(?:שלב|step|phase)\s*\d+/gim)]

  return heads.length > 0 ? { total: heads.length, isUnmarked: true } : null
}

export function span(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000))
  if (minutes < 1) return 'פחות מדקה'
  if (minutes < 60) return `${minutes} דק׳`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return minutes % 60 ? `${hours} שע׳ ו־${minutes % 60} דק׳` : `${hours} שע׳`
  const days = Math.floor(hours / 24)

  return days === 1 ? 'יום' : days === 2 ? 'יומיים' : `${days} ימים`
}

export const money = (usd: number | null) =>
  usd === null ? '—' : usd > 0 && usd < 0.01 ? 'פחות מ־$0.01' : `$${usd.toFixed(2)}`

export function cut(text: string, max: number): string {
  const flat = [...text.replace(/\s+/g, ' ').trim()]

  return flat.length > max ? flat.slice(0, max - 1).join('') + '…' : flat.join('')
}
