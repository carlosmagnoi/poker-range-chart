import { createContext, type Dispatch, type ReactNode, use, useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import { mergeRanges, openActiveSet, updateSavedRanges } from '../services/rangeRepository'
import type { RangeSet } from '../types/strategy'
import { getDirtyDrafts, mergeDrafts, type RangesAction, rangesReducer, type RangesState } from './rangesReducer'

interface RangesStore {
  state: RangesState
  dispatch: Dispatch<RangesAction>
  /** Conjunto aberto com os ranges salvos: o que as outras áreas exibem. */
  set: RangeSet
  /** Quantidade de ranges com alterações ainda não gravadas. */
  pending: number
  save: () => void
  saveFailed: boolean
}

const RangesContext = createContext<RangesStore | null>(null)

const createState = (): RangesState => ({ ...openActiveSet(), drafts: {}, clipboard: null })

export function RangesProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(rangesReducer, undefined, createState)
  const [saveFailed, setSaveFailed] = useState(false)
  const pending = getDirtyDrafts(state).length
  const set = useMemo(() => mergeRanges(state.base, state.saved), [state.base, state.saved])

  const save = useCallback(() => {
    const saved = updateSavedRanges(state.base, (current) => mergeDrafts(state, current))
    setSaveFailed(saved === null)
    if (saved) dispatch({ type: 'saved', saved })
  }, [state])

  useEffect(() => {
    if (pending === 0) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [pending])

  const store = useMemo(
    () => ({ state, dispatch, set, pending, save, saveFailed: saveFailed && pending > 0 }),
    [state, set, pending, save, saveFailed],
  )
  return <RangesContext value={store}>{children}</RangesContext>
}

export function useRanges(): RangesStore {
  const store = use(RangesContext)
  if (!store) throw new Error('useRanges precisa estar dentro de RangesProvider')
  return store
}
