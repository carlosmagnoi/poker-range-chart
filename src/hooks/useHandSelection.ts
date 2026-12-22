import { useCallback, useState } from 'react'
import type { HandId } from '../types/hand'

export function useHandSelection() {
  const [selection, setSelection] = useState<ReadonlySet<HandId>>(new Set())

  /** Inclui ou retira mãos, preservando o resto da seleção. */
  const mark = useCallback((hands: readonly HandId[], selected: boolean) => {
    setSelection((current) => {
      const next = new Set(current)
      for (const hand of hands) {
        if (selected) next.add(hand)
        else next.delete(hand)
      }
      return next
    })
  }, [])

  const clear = useCallback(() => setSelection(new Set()), [])
  return { selection, mark, clear }
}

export type HandSelection = ReturnType<typeof useHandSelection>
