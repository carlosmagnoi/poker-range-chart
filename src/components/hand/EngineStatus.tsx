import type { EngineState } from '../../hooks/useEngine'
import type { EngineCall } from '../../engine/protocol'

/** Aviso enquanto o motor calcula ou quando ele não pôde ser usado. */
export function EngineStatus({ status }: { status: EngineState<EngineCall>['status'] }) {
  if (status === 'running') return <p className="muted">Calculando…</p>
  if (status !== 'failed') return null
  return <p className="muted">Não foi possível calcular neste navegador. Feche e abra para tentar de novo.</p>
}
