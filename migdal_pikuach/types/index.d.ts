export type Status = 'working' | 'approval' | 'question' | 'done' | 'failed'

export type Plan =
  | { step: number; total: number; isDone: boolean; title: string; isUnmarked?: undefined }
  | { total: number; isUnmarked: true }

export type Card = {
  id: string
  title: string
  project: string
  status: Status
  /** מה השיחה עושה עכשיו, או מה היא צריכה */
  doing: string
  /** ממתי מחכים (רק לשיחה שמחכה) */
  waitingSince: number | null
  createdAt: number
  updatedAt: number
  /** null = לא ידוע */
  contextPercent: number | null
  costTotal: number | null
  costToday: number | null
  workTodayMs: number | null
  plan: Plan | null
  /** 12 משבצות של 5 דקות, מהישנה לחדשה; null = לא נטען */
  activity: (number | null)[] | null
  isSelf: boolean
}

export type Snapshot = {
  at: number
  error: string | null
  isLoading: boolean
  total: number
  isTotalPartial: boolean
  olderWaiting: number
  hiddenCount: number
  cards: Card[]
  hourly: number[]
  hour: number
  costToday: number
  isCostPartial: boolean
}

export type Note = { text: string; isError: boolean }

declare module 'claude-code' {
  interface PluginState {
    'migdal-pikuach': {
      snapshot: Shaped<Snapshot | null>
      extra: number
      rank: 'today' | 'total'
      notes: Record<string, Note>
      numbers: string[]
    }
  }
}
