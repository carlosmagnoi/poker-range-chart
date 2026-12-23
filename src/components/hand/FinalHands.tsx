import { useState } from 'react'
import { formatShare } from '../../domain/format'
import { useFinalHands } from '../../hooks/useFinalHands'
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
  const counts = useFinalHands(hand, open)
  const total = counts?.reduce((sum, count) => sum + count, 0) ?? 0

  return (
    <details className="final-hands" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Jogo formado até o river</summary>
      {counts === undefined && <p className="muted">Calculando…</p>}
      {counts === null && <p className="muted">Não foi possível calcular neste navegador. Feche e abra para tentar de novo.</p>}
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
