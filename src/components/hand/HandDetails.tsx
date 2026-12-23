import { ACTIONS } from '../../config/actions'
import { formatFrequency, formatSize } from '../../domain/format'
import { getCell, getCombos } from '../../domain/hands'
import { getShares } from '../../domain/strategy'
import type { HandId, HandKind } from '../../types/hand'
import type { HandStrategy, Range } from '../../types/strategy'
import { ActionBar } from '../ui/ActionBar'
import { ComboCards } from './ComboCards'
import { EquityPanel } from './EquityPanel'
import { FinalHands } from './FinalHands'

const KIND_LABEL: Record<HandKind, string> = {
  pair: 'Par',
  suited: 'Suited: mesmo naipe',
  offsuit: 'Offsuit: naipes diferentes',
}

interface Props {
  hand: HandId
  strategy: HandStrategy | undefined
  sizes?: Range['sizes']
  /** A mão não chega a esta decisão pelas ações do próprio jogador. */
  unreached?: boolean
}

export function HandDetails({ hand, strategy, sizes, unreached }: Props) {
  const combos = getCombos(hand)
  const shares = getShares(strategy)

  return (
    <section className="hand-details" aria-live="polite" aria-label={`Detalhes de ${hand}`}>
      <header>
        <h2>{hand}</h2>
        <p>{KIND_LABEL[getCell(hand).kind]}</p>
      </header>

      {shares.length > 0 ? (
        <>
          <ActionBar shares={shares} />
          <dl className="shares">
            {shares.map(({ action, frequency }) => (
              <div key={action}>
                <dt>
                  <span className="swatch" style={{ background: ACTIONS[action].color }} />
                  {ACTIONS[action].label}
                  {sizes?.[action] !== undefined && ` ${formatSize(sizes[action])} BB`}
                </dt>
                <dd>{formatFrequency(frequency)}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="muted">
          {unreached
            ? 'Esta mão quase nunca abre com raise aqui, então não tem resposta ao reraise.'
            : 'Sem dados para esta mão neste cenário.'}
        </p>
      )}

      <h3>{combos.length} combinações</h3>
      <ComboCards combos={combos} />
      <EquityPanel hand={hand} />
      <FinalHands hand={hand} />
    </section>
  )
}
