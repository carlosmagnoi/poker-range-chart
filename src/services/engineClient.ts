import type { EngineAnswer, EngineCall, EngineRequest, EngineResponse } from '../engine/protocol'

interface Pending {
  resolve: (answer: EngineAnswer<EngineCall>) => void
  reject: (error: Error) => void
}

let worker: Worker | undefined
let nextId = 0
const pending = new Map<number, Pending>()
/** Respostas recentes: o motor é determinístico, e a mesma pergunta não precisa ser refeita. */
const answers = new Map<string, Promise<EngineAnswer<EngineCall>>>()
const MAX_ANSWERS = 200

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
    if ('answer' in data) request?.resolve(data.answer)
    else {
      request?.reject(new Error(data.error))
      // Se o motor não carregou, este worker nunca vai responder.
      reset(data.error)
    }
  })
  worker.addEventListener('error', ({ message }) => reset(message || 'o motor parou'))
  return worker
}

/** Pede um cálculo, feito fora da tela principal. */
export function askEngine<C extends EngineCall>(call: C): Promise<EngineAnswer<C>> {
  const key = JSON.stringify(call)
  const known = answers.get(key)
  if (known) return known as Promise<EngineAnswer<C>>
  const answer = new Promise<EngineAnswer<EngineCall>>((resolve, reject) => {
    const id = nextId++
    pending.set(id, { resolve, reject })
    getWorker().postMessage({ id, call } satisfies EngineRequest)
  })
  if (answers.size >= MAX_ANSWERS) answers.delete([...answers.keys()][0])
  answers.set(key, answer)
  // Uma falha não fica guardada: pedir de novo tenta outra vez.
  answer.catch(() => answers.delete(key))
  return answer as Promise<EngineAnswer<C>>
}
