import { EngineStatus } from './EngineStatus'
import { useState } from 'react'
import { formatShare } from '../../domain/format'
import { useEngine } from '../../hooks/useEngine'
import type { HandId } from '../../types/hand'

/** Na ordem do motor, da mais fraca para a mais forte. */
const CATEGORIES = [
  'Carta alta',
  'Um par',
  'Dois pares',
  'Trinca',
  'Sequência',
  'Flush',
  'Full house',
  'Quadra',
  'Straight flush',
] as const

/** Jogo que a mão forma até o river. O motor só é carregado quando a pessoa abre. */
export function FinalHands({ hand }: { hand: HandId }) {
  const [open, setOpen] = useState(false)
  const engine = useEngine(open ? { type: 'final-hands', hand } : null)
  const counts = engine.status === 'done' ? engine.answer : undefined
  const total = counts?.reduce((sum, count) => sum + count, 0) ?? 0

  return (
    <details className="engine-section" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Jogo formado até o river</summary>
      <EngineStatus status={engine.status} />
      {counts && (
        <>
          <dl>
            {CATEGORIES.map((label, index) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{formatShare(counts[index], total)}</dd>
              </div>
            )).reverse()}
          </dl>
          <p className="muted">
            Melhor jogo de cinco cartas em cada um dos {total.toLocaleString('pt-BR')} bordos possíveis. Não é equity: não
            considera a mão do oponente.
          </p>
        </>
      )}
    </details>
  )
}
