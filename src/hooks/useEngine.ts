import { useEffect, useState } from 'react'
import type { EngineAnswer, EngineCall } from '../engine/protocol'
import { askEngine } from '../services/engineClient'

export type EngineState<C extends EngineCall> =
  | { status: 'idle' | 'running' | 'failed' }
  | { status: 'done'; answer: EngineAnswer<C> }

/** Resposta do motor para o pedido atual. Sem pedido (`null`), o motor nem é carregado. */
export function useEngine<C extends EngineCall>(call: C | null): EngineState<C> {
  const key = call && JSON.stringify(call)
  const [last, setLast] = useState<{ key: string; state: EngineState<C> }>()

  useEffect(() => {
    if (!key) return
    let current = true
    const finish = (state: EngineState<C>) => {
      if (current) setLast({ key, state })
    }
    askEngine(JSON.parse(key) as C).then(
      (answer) => finish({ status: 'done', answer }),
      (error: unknown) => {
        console.warn('Motor indisponível:', error)
        finish({ status: 'failed' })
      },
    )
    return () => {
      current = false
    }
  }, [key])

  if (!key) return { status: 'idle' }
  return last?.key === key ? last.state : { status: 'running' }
}
