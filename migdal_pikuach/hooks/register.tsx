// מגדל פיקוח: הפאנל, הכפתורים והפקודה /migdal.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Card, Snapshot, Status } from '../types'
import { refresh, send } from './collect'
import { cut, isWaiting, local, money, span } from './data'

const PANE = 'migdal'
const TITLE = 'מגדל פיקוח'
const TICK = 20_000

const snapshot = atom({ plugin: 'migdal-pikuach', key: 'snapshot' } as const, null, { shape: 'snapshot-1' })
const extra = atom({ plugin: 'migdal-pikuach', key: 'extra' } as const, 0)
const rank = atom({ plugin: 'migdal-pikuach', key: 'rank' } as const, 'today')
const notes = atom({ plugin: 'migdal-pikuach', key: 'notes' } as const, {})
const numbers = atom({ plugin: 'migdal-pikuach', key: 'numbers' } as const, [])

const C = {
  page: '#0f1722',
  panel: '#1a2536',
  light: '#f4f6fa',
  ink: '#1b2430',
  soft: '#55627a',
  onDark: '#e8edf5',
  onDarkSoft: '#9fb0c8',
  bar: '#3987e5',
  track: '#d5dbe6',
  unknown: '#e6e9f0',
}
const LOOK: Record<Status, { name: string; icon: string; pill: string; text: string; card: string }> = {
  working: { name: 'עובדת', icon: '●', pill: '#157f45', text: '#ffffff', card: C.light },
  approval: { name: 'מחכה לאישור', icon: '■', pill: '#c62828', text: '#ffffff', card: '#fdeaea' },
  question: { name: 'מחכה לתשובה', icon: '◆', pill: '#f59e0b', text: C.ink, card: '#fff4e0' },
  done: { name: 'סיימה', icon: '✓', pill: '#64748b', text: '#ffffff', card: C.light },
  failed: { name: 'נעצרה בשגיאה', icon: '✕', pill: '#6b2130', text: '#ffffff', card: C.light },
}

const linkOf = (id: string) => `https://claude.ai/code/${id}`

let current: Promise<void> | null = null
let isAgain = false

/** רענון אחד בכל רגע. מי שמבקש באמצע – מחכה לרענון נוסף, כדי לקבל נתונים עדכניים. */
function run($: EngineInterface): Promise<void> {
  if (current) {
    isAgain = true

    return current
  }
  current = refreshAll($).finally(() => {
    current = null
  })

  return current
}

async function refreshAll($: EngineInterface): Promise<void> {
  try {
    do {
      isAgain = false
      await refresh($, await read($, extra), async next => {
        await update($, snapshot, () => next)
      })
    } while (isAgain)
  } catch (error) {
    const text = cut(String(error instanceof Error ? error.message : error), 200)
    const now = await $.clock.now()
    await update($, snapshot, held => (held ? { ...held, error: text } : { ...EMPTY, at: now, error: text }))
  }
}

const EMPTY: Snapshot = {
  at: 0,
  error: null,
  isLoading: false,
  total: 0,
  isTotalPartial: false,
  olderWaiting: 0,
  hiddenCount: 0,
  cards: [],
  hourly: [],
  hour: 0,
  costToday: 0,
  isCostPartial: false,
}

async function deliver($: EngineInterface, id: string, text: string): Promise<string> {
  const message = text.trim()
  if (!message) return 'אין מה לשלוח'
  let note = {
    text: 'נמסר. ההודעה מסומנת שם כ"הגיעה משיחה אחרת", ולכן Claude עלול לא לפעול לפיה. אם הוא לא ממשיך – לפתוח את השיחה ולכתוב שם.',
    isError: false,
  }
  try {
    await send($, id, message)
  } catch (error) {
    note = { text: `לא נשלח: ${cut(String(error instanceof Error ? error.message : error), 160)}`, isError: true }
  }
  await update($, notes, held => ({ ...held, [id]: note }))
  void run($)

  return note.text
}

function planText({ plan }: Card): string {
  if (!plan) return ''
  if (plan.isUnmarked) return `PLAN.md: ${plan.total} שלבים, בלי סימון מה בוצע`
  if (plan.isDone) return `הושלמו כל ${plan.total} השלבים ב־PLAN.md`

  return `שלב ${plan.step} מתוך ${plan.total}${plan.title ? `: ${plan.title}` : ''}`
}

const clockText = (ms: number) => {
  const { hour, minute } = local(ms)

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** גיבוי בטקסט, למסך שלא מציג פאנלים. */
function report(snap: Snapshot): string {
  const waiting = snap.cards.filter(card => isWaiting(card.status)).length
  const working = snap.cards.filter(card => card.status === 'working').length
  const lines = [
    `סה"כ שיחות: ${snap.total}${snap.isTotalPartial ? '+' : ''} · עובדות עכשיו: ${working} · מחכות לי: ${waiting} · עלות היום: ${money(snap.costToday)} (הערכה)`,
    '',
  ]
  snap.cards.forEach((card, i) => {
    const wait = card.waitingSince ? ` כבר ${span(snap.at - card.waitingSince)}` : ''
    lines.push(`${i + 1}. ${LOOK[card.status].icon} ${card.title} – ${LOOK[card.status].name}${wait}${card.isSelf ? ' (השיחה הזו)' : ''}`)
    if (card.doing) lines.push(`   ${card.doing}`)
    if (card.plan) lines.push(`   ${planText(card)}`)
    if (isWaiting(card.status) && !card.isSelf) lines.push(`   ${linkOf(card.id)}`)
  })
  lines.push('', 'לשליחת הודעה: /migdal שלח <מספר> <הודעה>')

  return lines.join('\n')
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'migdal',
      description: 'מגדל פיקוח: כל השיחות, מי מחכה לך וכמה זה עולה',
      argumentHint: '[שלח <מספר> <הודעה>]',
    })
    void $.ui.open({ id: PANE, title: TITLE }).catch(() => undefined)
    void run($)
    // מתעדכן לבד, אבל רק כשהפאנל באמת מוצג (כדי לא לעבוד סתם)
    $.clock.every(TICK, async () => {
      const panes = await $.ui.panes().catch(() => [])
      if (panes.some(pane => pane.id === PANE && pane.isPlaced)) await run($)
    })

    return next(e)
  })

  on('session.attach', async ($, e, next) => {
    const result = await next(e)
    void run($)

    return result
  })

  on('command.run', { command: 'migdal' }, async ($, e) => {
    const order = e.args.trim().match(/^(?:שלח|send)\s+(\d+)\s+([\s\S]+)$/)
    if (order) {
      const id = (await read($, numbers))[Number(order[1]) - 1]
      if (!id) return { text: 'אין שיחה במספר הזה. כתבו /migdal כדי לראות את הרשימה.' }

      return { text: await deliver($, id, order[2]!) }
    }
    void $.ui.open({ id: PANE, title: TITLE }).catch(() => undefined)
    await run($)
    const snap = await read($, snapshot)
    if (!snap || (snap.error && snap.cards.length === 0)) return { text: `לא הצלחתי לקרוא את השיחות: ${snap?.error ?? 'אין נתונים'}` }
    await update($, numbers, () => snap.cards.map(card => card.id))

    return { text: report(snap) }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Input, Link } = $.ui.resolve(e)
    const snap = await read($, snapshot)
    const sent = await read($, notes)
    const by = await read($, rank)

    if (!snap || (snap.cards.length === 0 && snap.error)) {
      return (
        <Box flexDirection="column" backgroundColor={C.page} padding={1} gap={1}>
          <Text dir="rtl" size="title" weight="bold" color={C.onDark}>{TITLE}</Text>
          <Text dir="rtl" color={C.onDarkSoft}>
            {snap?.error ? `לא הצלחתי לקרוא את השיחות: ${snap.error}` : 'טוען את השיחות…'}
          </Text>
          {snap?.error && <Text dir="rtl" color={C.onDarkSoft}>הפאנל עובד בשיחות ענן של Claude Code, שבהן יש גישה לרשימת השיחות.</Text>}
        </Box>
      )
    }

    const waiting = snap.cards.filter(card => isWaiting(card.status))
    const working = snap.cards.filter(card => card.status === 'working')
    const about = snap.isCostPartial || snap.isLoading ? 'לפחות ' : ''
    const tile = (label: string, value: string, note: string, color: string) => (
      <Box flexDirection="column" flexGrow={1} width="47%" backgroundColor={C.light} padding={1}>
        <Text dir="rtl" size="footnote" color={C.soft}>{label}</Text>
        <Text dir="rtl" size="title" weight="bold" color={color}>{value}</Text>
        <Text dir="rtl" size="caption" color={C.soft}>{note}</Text>
      </Box>
    )
    const tiles = (
      <Box flexDirection="row-reverse" flexWrap="wrap" gap={1}>
        {tile('סה"כ שיחות', `${snap.total}${snap.isTotalPartial ? '+' : ''}`, 'בכל החשבון', C.ink)}
        {tile('עובדות עכשיו', String(working.length), working.length ? '● פעילות' : 'אין כרגע', working.length ? '#157f45' : C.ink)}
        {tile(
          'מחכות לי',
          String(waiting.length),
          snap.olderWaiting ? `מהשבוע האחרון, ועוד ${snap.olderWaiting} ישנות` : 'מהשבוע האחרון',
          waiting.length ? '#c62828' : C.ink,
        )}
        {tile('עלות היום', `${about}${money(snap.costToday)}`, 'הערכה לפי מחירון API', C.ink)}
      </Box>
    )
    if (e.props.placement === 'widget') {
      return <Box flexDirection="column" backgroundColor={C.page} padding={1}>{tiles}</Box>
    }

    const card = (one: Card) => {
      const look = LOOK[one.status]
      const note = sent[one.id]
      const top = Math.max(1, ...(one.activity ?? []).map(count => count ?? 0))
      // בשיחה אחרת, מה שהתור הנוכחי עלה ידוע רק כשהוא נגמר
      const isOpen = !one.isSelf && (one.status === 'working' || one.status === 'approval')
      const facts = [
        `נפתחה לפני ${span(snap.at - one.createdAt)}`,
        `עבדה היום ${one.workTodayMs === null ? '—' : span(one.workTodayMs)}${isOpen || one.isSelf ? ' (בלי התור הנוכחי)' : ''}`,
        `עדכון אחרון לפני ${span(snap.at - one.updatedAt)}`,
      ]

      return (
        <Box key={`card:${one.id}`} flexDirection="column" backgroundColor={look.card} borderStyle="round" borderColor={look.pill} padding={1} gap={1}>
          <Box flexDirection="row-reverse" justifyContent="space-between" flexWrap="wrap" gap={1}>
            <Text dir="rtl" size="heading" weight="bold" color={C.ink}>{one.title}{one.isSelf ? ' (השיחה הזו)' : ''}</Text>
            <Box backgroundColor={look.pill} paddingX={1}>
              <Text dir="rtl" size="footnote" weight="bold" color={look.text}>
                {look.icon} {look.name}{one.waitingSince ? ` כבר ${span(snap.at - one.waitingSince)}` : ''}
              </Text>
            </Box>
          </Box>
          {one.project !== '' && <Text dir="rtl" size="footnote" color={C.soft}>פרויקט: {one.project}</Text>}
          {isWaiting(one.status) && <Text dir="rtl" size="footnote" weight="bold" color={C.ink}>מה צריך ממך:</Text>}
          <Text dir="rtl" color={C.ink}>{one.doing || (one.status === 'working' ? 'עובדת, עדיין בלי תיאור' : 'אין תיאור')}</Text>
          {one.plan && <Text dir="rtl" size="footnote" weight="semibold" color={C.ink}>{planText(one)}</Text>}
          <Text dir="rtl" size="footnote" color={C.soft}>{facts.join(' · ')}</Text>
          <Text dir="rtl" size="footnote" color={C.soft}>
            חלון הקשר: {one.contextPercent === null ? '—' : `${one.contextPercent}%`} · עלות: {money(one.costToday)} היום, {money(one.costTotal)} בסך הכול{isOpen ? ' (בלי התור הנוכחי)' : ''}
          </Text>
          {one.contextPercent !== null && (
            <Box flexDirection="row-reverse" height={0.3} backgroundColor={C.track}>
              <Box width={`${Math.min(100, one.contextPercent)}%`} height={0.3} backgroundColor={one.contextPercent >= 80 ? '#c62828' : C.bar} />
            </Box>
          )}
          {one.activity && (
            <Box flexDirection="column">
              <Box flexDirection="row" alignItems="flex-end" height={1.5} columnGap={0.2}>
                {one.activity.map(count => (
                  <Box
                    flexGrow={1}
                    width="7%"
                    height={count ? Math.max(0.4, (count / top) * 1.5) : 0.15}
                    backgroundColor={count === null ? C.unknown : count ? '#157f45' : C.track}
                  />
                ))}
              </Box>
              <Box flexDirection="row" justifyContent="space-between">
                <Text size="caption" color={C.soft}>לפני שעה</Text>
                <Text size="caption" color={C.soft}>{one.activity.includes(null) ? 'פעילות (נטענה חלקית)' : 'פעילות'}</Text>
                <Text size="caption" color={C.soft}>עכשיו</Text>
              </Box>
            </Box>
          )}
          {!one.isSelf && (
            <Box flexDirection="column" gap={1}>
              {one.status !== 'approval' && (
                <Input
                  key={`say:${one.id}`}
                  placeholder="הודעה לשיחה הזו…"
                  submitLabel="לשלוח"
                  value=""
                  onSubmit={value => void deliver($, one.id, value)}
                />
              )}
              <Box flexDirection="row-reverse" flexWrap="wrap" gap={1} alignItems="center">
                {one.status !== 'approval' && (
                  <Button key={`go:${one.id}`} variant="primary" onPress={() => void deliver($, one.id, 'תמשיך')}>תמשיך</Button>
                )}
                <Link href={linkOf(one.id)} label={one.status === 'approval' ? 'לפתוח את השיחה ולאשר' : 'לפתוח את השיחה'} />
              </Box>
              {one.status === 'approval' && <Text dir="rtl" size="caption" color={C.soft}>אישור אפשר לתת רק בתוך השיחה עצמה.</Text>}
              {note && <Text dir="rtl" size="footnote" color={note.isError ? '#c62828' : C.ink}>{note.text}</Text>}
            </Box>
          )}
        </Box>
      )
    }

    const peak = Math.max(...snap.hourly, 0)
    const cost = (one: Card) => (by === 'today' ? one.costToday : one.costTotal) ?? 0
    const ranked = snap.cards.filter(one => cost(one) > 0).sort((a, b) => cost(b) - cost(a)).slice(0, 8)
    const most = Math.max(...ranked.map(cost), 0)

    return (
      <Box flexDirection="column" backgroundColor={C.page} padding={1} gap={1}>
        <Box flexDirection="row-reverse" justifyContent="space-between" alignItems="center" gap={1}>
          <Text dir="rtl" size="title" weight="bold" color={C.onDark}>{TITLE}</Text>
          <Button key="refresh" onPress={() => void run($)}>רענון</Button>
        </Box>
        <Text dir="rtl" size="caption" color={C.onDarkSoft}>
          עודכן ב־{clockText(snap.at)}{snap.isLoading ? ' · טוען עלויות…' : ''}
        </Text>
        {snap.error && <Text dir="rtl" color="#ff9b9b">העדכון האחרון נכשל, מוצגים הנתונים הקודמים: {snap.error}</Text>}
        {tiles}
        {snap.cards.map(card)}
        {snap.hiddenCount > 0 && (
          <Button key="more" onPress={() => void update($, extra, count => count + 10).then(() => run($))}>
            {`עוד שיחות ישנות (${snap.hiddenCount})`}
          </Button>
        )}

        <Box flexDirection="column" backgroundColor={C.light} padding={1} gap={1}>
          <Text dir="rtl" size="heading" weight="bold" color={C.ink}>עלות לפי שעה, היום</Text>
          {peak > 0 ? (
            <Box flexDirection="column">
              <Text dir="rtl" size="caption" color={C.soft}>
                השעה היקרה: {String(snap.hourly.indexOf(peak)).padStart(2, '0')}:00, {money(peak)}
              </Text>
              <Box flexDirection="row" alignItems="flex-end" height={6} columnGap={0.2}>
                {snap.hourly.map((usd, hour) => (
                  <Box
                    flexGrow={1}
                    width="3%"
                    height={usd > 0 ? Math.max(0.3, (usd / peak) * 6) : 0.1}
                    backgroundColor={usd > 0 ? C.bar : hour > snap.hour ? C.unknown : C.track}
                  />
                ))}
              </Box>
              <Box flexDirection="row" justifyContent="space-between">
                {['00', '06', '12', '18', '23'].map(label => <Text size="caption" color={C.soft}>{label}</Text>)}
              </Box>
            </Box>
          ) : (
            <Text dir="rtl" color={C.soft}>{snap.isLoading ? 'טוען…' : 'עוד לא נרשמה עלות היום.'}</Text>
          )}
          <Text dir="rtl" size="caption" color={C.soft}>
            עלות נרשמת בשעה שבה Claude סיים תור. בשיחות אחרות, תור שעדיין רץ ייכנס רק כשייגמר.{snap.isCostPartial ? ' חלק מהיום לא נטען, ולכן הסכום הוא לפחות.' : ''}
          </Text>
        </Box>

        <Box flexDirection="column" backgroundColor={C.light} padding={1} gap={1}>
          <Text dir="rtl" size="heading" weight="bold" color={C.ink}>השיחות היקרות</Text>
          <Box flexDirection="row-reverse" gap={1}>
            <Button key="rank:today" variant={by === 'today' ? 'primary' : 'secondary'} onPress={() => void update($, rank, () => 'today')}>היום</Button>
            <Button key="rank:total" variant={by === 'total' ? 'primary' : 'secondary'} onPress={() => void update($, rank, () => 'total')}>מההתחלה</Button>
          </Box>
          {ranked.length === 0 && <Text dir="rtl" color={C.soft}>אין עדיין עלות להצגה.</Text>}
          {ranked.map((one, i) => (
            <Box flexDirection="column">
              <Box flexDirection="row-reverse" justifyContent="space-between" gap={1}>
                <Text dir="rtl" size="footnote" color={C.ink}>{i + 1}. {cut(one.title, 40)}</Text>
                <Text size="footnote" weight="bold" tabular color={C.ink}>{money(cost(one))}</Text>
              </Box>
              <Box flexDirection="row-reverse" height={0.4}>
                <Box width={`${Math.max(1, Math.round((cost(one) / most) * 100))}%`} height={0.4} backgroundColor={C.bar} />
              </Box>
            </Box>
          ))}
          <Text dir="rtl" size="caption" color={C.soft}>הדירוג הוא מתוך השיחות שמוצגות כאן. הסכומים הם הערכה לפי מחירון API, לא חיוב.</Text>
        </Box>
      </Box>
    )
  })
}
