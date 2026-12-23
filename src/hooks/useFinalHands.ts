import { useEffect, useState } from 'react'
import type { FinalHands } from '../engine/bindings'
import { requestFinalHands } from '../services/engineClient'
import type { HandId } from '../types/hand'

type Answer = { hand: HandId; result: FinalHands | undefined }

/** `undefined` enquanto calcula e `null` se o motor não pôde ser usado. */
export function useFinalHands(hand: HandId, enabled: boolean): FinalHands | null | undefined {
  const [answer, setAnswer] = useState<Answer>()

  useEffect(() => {
    if (!enabled) return
    let current = true
    requestFinalHands(hand)
      .catch((error: unknown) => {
        console.warn('Motor indisponível:', error)
        return undefined
      })
      .then((result) => {
        if (current) setAnswer({ hand, result })
      })
    return () => {
      current = false
    }
  }, [hand, enabled])

  if (answer?.hand !== hand) return undefined
  return answer.result ?? null
}
