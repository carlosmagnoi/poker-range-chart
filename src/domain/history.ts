/** Histórico linear para desfazer e refazer. */
export interface History<T> {
  past: readonly T[]
  present: T
  future: readonly T[]
}

const LIMIT = 100

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [] })

export function pushHistory<T>(history: History<T>, next: T): History<T> {
  if (next === history.present) return history
  return { past: [...history.past, history.present].slice(-LIMIT), present: next, future: [] }
}

export function undoHistory<T>(history: History<T>): History<T> {
  if (history.past.length === 0) return history
  return {
    past: history.past.slice(0, -1),
    present: history.past[history.past.length - 1],
    future: [history.present, ...history.future],
  }
}

export function redoHistory<T>(history: History<T>): History<T> {
  if (history.future.length === 0) return history
  const [present, ...future] = history.future
  return { past: [...history.past, history.present], present, future }
}
