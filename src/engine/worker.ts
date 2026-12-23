import type { HandId } from '../types/hand'
import { createEngine, type FinalHands } from './bindings'
import wasmUrl from './engine.wasm?url&no-inline'

export interface EngineRequest {
  id: number
  hand: HandId
}
export type EngineResponse = { id: number } & ({ result: FinalHands } | { error: string })

async function load() {
  const response = await fetch(wasmUrl)
  if (!response.ok) throw new Error(`motor não encontrado (${response.status})`)
  return createEngine(await response.arrayBuffer())
}

const engine = load()

self.addEventListener('message', ({ data: { id, hand } }: MessageEvent<EngineRequest>) => {
  engine
    .then(({ getFinalHands }): EngineResponse => ({ id, result: getFinalHands(hand) }))
    .catch((error: unknown): EngineResponse => ({ id, error: String(error) }))
    .then((response) => self.postMessage(response))
})
