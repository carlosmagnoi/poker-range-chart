import type { FinalHands } from '../engine/bindings'
import type { EngineRequest, EngineResponse } from '../engine/worker'
import type { HandId } from '../types/hand'

interface Pending {
  resolve: (result: FinalHands) => void
  reject: (error: Error) => void
}

let worker: Worker | undefined
let nextId = 0
const pending = new Map<number, Pending>()
const finalHands = new Map<HandId, Promise<FinalHands>>()

/** Descarta o worker e tudo o que esperava por ele. O próximo pedido começa de novo. */
function reset(message: string) {
  worker?.terminate()
  worker = undefined
  const waiting = [...pending.values()]
  pending.clear()
  waiting.forEach(({ reject }) => reject(new Error(message)))
}

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' })
  worker.addEventListener('message', ({ data }: MessageEvent<EngineResponse>) => {
    const request = pending.get(data.id)
    pending.delete(data.id)
    if ('result' in data) request?.resolve(data.result)
    else {
      request?.reject(new Error(data.error))
      // Se o motor não carregou, este worker nunca vai responder.
      reset(data.error)
    }
  })
  worker.addEventListener('error', ({ message }) => reset(message || 'o motor parou'))
  return worker
}

/** Bordos que terminam em cada jogo. Calculado fora da tela principal, uma vez por mão. */
export function requestFinalHands(hand: HandId): Promise<FinalHands> {
  const known = finalHands.get(hand)
  if (known) return known
  const result = new Promise<FinalHands>((resolve, reject) => {
    const id = nextId++
    pending.set(id, { resolve, reject })
    getWorker().postMessage({ id, hand } satisfies EngineRequest)
  })
  finalHands.set(hand, result)
  // Uma falha não fica guardada: abrir de novo tenta outra vez.
  result.catch(() => finalHands.delete(hand))
  return result
}
