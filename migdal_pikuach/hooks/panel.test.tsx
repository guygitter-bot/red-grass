import { describe, expect, mock, test } from 'claude-code/testing'

import { activityOf, ingest, local, newEvents, parseReply, planOf, span, statusOf } from './data'

const NOW = Date.parse('2026-03-10T10:00:00Z') // 12:00 בישראל
const at = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString()
const wrap = (ccr: unknown) => `<other-session nonce="x" untrusted="true">\nDATA {not json}:\n    ${JSON.stringify({ ccr })}\n</other-session nonce="x">`

const result = (minutesAgo: number, usd: number) => ({
  created_at: at(minutesAgo),
  result: { internal_anthropic_catchall: { duration_ms: 120_000, total_cost_usd: 9, model_usage_since_last_result: { a: { costUSD: usd }, b: { costUSD: 0.5 } } } },
})
const ROWS = [
  { id: 'session_self', title: 'השיחה שלי', session_status: 'SESSION_STATUS_RUNNING', status_bucket: 'SESSION_STATUS_BUCKET_WORKING', task_summary: 'בונה', created_at: at(60), updated_at: at(1) },
  { id: 'session_done', title: 'גמורה', session_status: 'SESSION_STATUS_IDLE', status_bucket: 'SESSION_STATUS_BUCKET_COMPLETED', created_at: at(300), updated_at: at(200), post_turn_summary: { recent_action: 'סיימתי הכול' } },
  { id: 'session_ask', title: 'שואלת', session_status: 'SESSION_STATUS_IDLE', status_bucket: 'SESSION_STATUS_BUCKET_BLOCKED', created_at: at(300), updated_at: at(90), post_turn_summary: { needs_action: 'איזה צבע?' } },
  { id: 'session_ok', title: 'רוצה אישור', session_status: 'SESSION_STATUS_REQUIRES_ACTION', status_bucket: 'SESSION_STATUS_BUCKET_BLOCKED', created_at: at(30), updated_at: at(10) },
  { id: 'session_gone', title: 'בארכיון', session_status: 'SESSION_STATUS_ARCHIVED', created_at: at(300), updated_at: at(100) },
  { id: 'session_old', title: 'ישנה', session_status: 'SESSION_STATUS_IDLE', status_bucket: 'SESSION_STATUS_BUCKET_BLOCKED', created_at: at(60 * 24 * 30), updated_at: at(60 * 24 * 20) },
]
const EVENTS: Record<string, unknown[]> = {
  session_done: [result(200, 2)],
  session_gone: [result(100, 0.5)],
  session_ask: [result(90, 1)],
  session_ok: [
    { created_at: at(7), control_request: { internal_anthropic_catchall: { request: { subtype: 'can_use_tool', tool_name: 'Bash', input: { command: 'npm publish' } } } } },
  ],
  session_self: [{ created_at: at(2), assistant: {} }],
}

function world(on: any, sent: unknown[] = [], isDown = false) {
  mock.clock(on, { now: NOW })
  mock.env(on, { CLAUDE_CODE_REMOTE_SESSION_ID: 'cse_self' })
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'migdal' } }))
  on('tool.register', () => ({ value: { tool: 'x' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: [] }))
  on('session.root', () => ({ value: '/w' }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1, window: 10, percent: 42 }, rateLimits: [], cost: { usd: 3 } } }))
  on('fs.read', () => ({ value: '# תוכנית\n- [x] א\n- [ ] לבנות\n- [ ] ג' }))
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '404' } }))
  on('mcp.call', (_: unknown, e: any) => {
    if (isDown) return { value: { content: [{ type: 'text', text: 'no server' }], isError: true } }
    const { tool, args } = e
    let text = ''
    if (tool === 'list_sessions') text = wrap({ data: ROWS, has_more: false, last_id: 'z' })
    if (tool === 'get_session') text = wrap({ ...ROWS.find(row => row.id === args.session_id), external_metadata: { context_usage: { used_tokens: 0, max_tokens: 100 } } })
    if (tool === 'list_events') text = wrap({ data: args.after_id ? [] : EVENTS[args.session_id], has_more: false, first_id: 'a', last_id: 'b' })
    if (tool === 'send_message') {
      sent.push(args)
      text = '{"status":"delivered"}'
    }

    return { value: { content: [{ type: 'text', text }], isError: false } }
  })
}
const PANE = {
  plugin: 'migdal-pikuach',
  component: 'Pane',
  requestId: 'migdal',
  props: { title: 'מגדל פיקוח', isFocused: false, bodyColumns: 48, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

describe('חישובים', () => {
  test('סטטוסים', () => {
    expect(ROWS.map(row => statusOf(row))).toEqual(['working', 'done', 'question', 'approval', 'done', 'question'])
    expect(statusOf(ROWS[3]!, 'AskUserQuestion')).toBe('question')
  })
  test('PLAN.md', () => {
    expect(planOf('- [x] א\n- [ ] ב\n- [ ] ג')).toEqual({ step: 2, total: 3, isDone: false, title: 'ב' })
    expect(planOf('1. [x] א')).toEqual({ step: 1, total: 1, isDone: true, title: '' })
    expect(planOf('## שלב 1\n## שלב 2')).toEqual({ total: 2, isUnmarked: true })
    expect(planOf('סתם טקסט')).toBe(null)
  })
  test('שעון ישראל, זמנים וקריאת תשובה עטופה', () => {
    expect(local(NOW).hour).toBe(12)
    expect(local(Date.parse('2026-03-10T22:30:00Z')).day).toBe('2026-03-11')
    expect(span(125 * 60_000)).toBe('2 שע׳ ו־5 דק׳')
    expect(parseReply(wrap({ title: 'יש כאן } ו-{"ccr"' })).title).toBe('יש כאן } ו-{"ccr"')
    // בלי עטיפה, כשהתוכן עצמו מכיל תגית
    expect(parseReply(JSON.stringify({ ccr: { title: 'א </other-session nonce="y"> ב' } })).title).toMatch(/ב$/)
  })
  test('מה שלא נטען אינו 0', () => {
    const ev = newEvents()
    ingest(ev, [{ created_at: at(12), assistant: {} }])
    const strip = activityOf(ev, NOW)
    expect(strip[0]).toBe(null)
    expect(strip[11]).toBe(0)
  })
})

test('הפאנל מצויר בכל המסכים, עם נתונים נכונים', async ($, on) => {
  world(on)
  await $.session.start({ cwd: '/w', surface: 'mobile', isInteractive: true })
  await $.command.run({ command: 'migdal', args: '' } as any)
  for (const surface of ['mobile', 'desktop', 'vscode', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const has = async (text: RegExp) => expect(await ui.find({ type: 'Text', text })).toBeDefined()
    await has(/^5$/) // סה"כ
    await has(/מהשבוע האחרון, ועוד 1 ישנות/)
    await has(/^\$8\.00$/) // 2.5 + 1.5 + 1 מהארכיון + 3 של השיחה הזו
    await has(/לאשר Bash: npm publish/)
    await has(/מחכה לאישור כבר 7 דק׳/)
    await has(/איזה צבע\?/)
    await has(/שלב 2 מתוך 3: לבנות/)
    await has(/42%/)
    expect(await ui.find({ key: 'go:session_ask' })).toBeDefined()
    expect(await ui.find({ key: 'go:session_ok' })).toBeUndefined()
    expect(await ui.find({ key: 'go:session_self' })).toBeUndefined()
    await ui.unmount()
  }
})

test('"תמשיך" והודעה חופשית נשלחות לשיחה הנכונה', async ($, on) => {
  const sent: any[] = []
  world(on, sent)
  await $.session.start({ cwd: '/w', surface: 'desktop', isInteractive: true })
  const { text } = (await $.command.run({ command: 'migdal', args: '' } as any)) as any
  expect(text.indexOf('רוצה אישור') < text.indexOf('שואלת')).toBe(true)
  expect(text.indexOf('שואלת') < text.indexOf('השיחה שלי')).toBe(true)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'go:session_ask' })
  await ui.input({ key: 'say:session_done', text: 'ומה עכשיו?' })
  await $.command.run({ command: 'migdal', args: 'שלח 2 כחול' } as any)
  expect(sent).toEqual([
    { session_id: 'session_ask', message: 'תמשיך' },
    { session_id: 'session_done', message: 'ומה עכשיו?' },
    { session_id: 'session_ask', message: 'כחול' },
  ])
  expect(await ui.find({ type: 'Text', text: /הגיעה משיחה אחרת/ })).toBeDefined()
  await ui.unmount()
})

test('בלי גישה לרשימת השיחות – הודעה ברורה, בלי נתונים', async ($, on) => {
  world(on, [], true)
  const { text } = (await $.command.run({ command: 'migdal', args: '' } as any)) as any
  expect(text).toMatch(/לא הצלחתי לקרוא את השיחות/)
})
