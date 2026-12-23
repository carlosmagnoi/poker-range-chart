import { createEngine } from './bindings'
import wasmUrl from './engine.wasm?url&no-inline'
import type { EngineRequest, EngineResponse } from './protocol'

async function load() {
  const response = await fetch(wasmUrl)
  if (!response.ok) throw new Error(`motor não encontrado (${response.status})`)
  return createEngine(await response.arrayBuffer())
}

const engine = load()

self.addEventListener('message', ({ data: { id, call } }: MessageEvent<EngineRequest>) => {
  engine
    .then(({ run }): EngineResponse => ({ id, answer: run(call) }))
    .catch((error: unknown): EngineResponse => ({ id, error: String(error) }))
    .then((response) => self.postMessage(response))
})
