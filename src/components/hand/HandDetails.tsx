import { ACTIONS } from '../../config/actions'
import { formatEv, formatFrequency, formatNumber } from '../../domain/format'
import { getCell, getCombos } from '../../domain/hands'
import { getShares } from '../../domain/strategy'
import type { HandId, HandKind } from '../../types/hand'
import type { Range } from '../../types/strategy'
import { ActionBar } from '../ui/ActionBar'
import { ComboCards } from './ComboCards'

const KIND_LABEL: Record<HandKind, string> = {
  pair: 'Par',
  suited: 'Suited: mesmo naipe',
  offsuit: 'Offsuit: naipes diferentes',
}

interface Props {
  hand: HandId
  range: Range
}

export function HandDetails({ hand, range: { hands, unreached, reach, ev, sizes } }: Props) {
  const combos = getCombos(hand)
  const shares = getShares(hands[hand])
  const evs = ev?.[hand]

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
                  {sizes?.[action] !== undefined && <small>{formatNumber(sizes[action])} BB</small>}
                </dt>
                <dd>
                  {evs?.[action] !== undefined && <small>EV {formatEv(evs[action])} BB</small>}
                  {formatFrequency(frequency)}
                </dd>
              </div>
            ))}
          </dl>
          {reach?.[hand] !== undefined && (
            <p className="muted">Chega a esta situação em {formatFrequency(reach[hand] * 100)} das vezes.</p>
          )}
        </>
      ) : (
        <p className="muted">
          {unreached?.includes(hand)
            ? 'Nesta solução, esta mão nunca chega a esta situação.'
            : 'Sem dados para esta mão neste cenário.'}
        </p>
      )}

      <h3>{combos.length} combinações</h3>
      <ComboCards combos={combos} />
    </section>
  )
}
