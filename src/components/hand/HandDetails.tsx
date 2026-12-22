import { ACTIONS } from '../../config/actions'
import { getCell, getCombos } from '../../domain/hands'
import { getShares } from '../../domain/strategy'
import type { HandId, HandKind } from '../../types/hand'
import type { HandStrategy } from '../../types/strategy'
import { ActionBar } from '../ui/ActionBar'
import { ComboCards } from './ComboCards'

const KIND_LABEL: Record<HandKind, string> = {
  pair: 'Par',
  suited: 'Suited: mesmo naipe',
  offsuit: 'Offsuit: naipes diferentes',
}

interface Props {
  hand: HandId
  strategy: HandStrategy | undefined
}

export function HandDetails({ hand, strategy }: Props) {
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
                </dt>
                <dd>{frequency}%</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="muted">Sem dados para esta mão neste cenário.</p>
      )}

      <h3>{combos.length} combinações</h3>
      <ComboCards combos={combos} />
    </section>
  )
}
