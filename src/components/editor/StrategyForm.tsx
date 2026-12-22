import { useState } from 'react'
import { ACTION_ORDER, ACTIONS } from '../../config/actions'
import { setFrequency } from '../../domain/editing'
import { getShares } from '../../domain/strategy'
import type { ActionId, HandStrategy } from '../../types/strategy'
import { ActionBar } from '../ui/ActionBar'

interface Props {
  actions: readonly ActionId[]
  /** Estratégia já comum às mãos selecionadas, ponto de partida dos controles. */
  initial: HandStrategy | undefined
  count: number
  onApply: (strategy: HandStrategy | null) => void
}

/** Ação única em um clique, ou uma mistura cuja soma é sempre 100%. */
export function StrategyForm({ actions, initial, count, onApply }: Props) {
  const [mix, setMix] = useState<HandStrategy>(initial ?? { fold: 100 })
  const ordered = ACTION_ORDER.filter((action) => actions.includes(action))
  const disabled = count === 0

  return (
    <section className="editor-section">
      <h2>Aplicar 100%</h2>
      <div className="action-buttons">
        {ordered.map((action) => (
          <button
            type="button"
            key={action}
            disabled={disabled}
            style={{ background: ACTIONS[action].color }}
            onClick={() => {
              setMix({ [action]: 100 })
              onApply({ [action]: 100 })
            }}
          >
            {ACTIONS[action].label}
          </button>
        ))}
      </div>

      <h2>Dividir frequências</h2>
      {!initial && count > 1 && <p className="muted">As mãos selecionadas têm estratégias diferentes.</p>}
      <ActionBar shares={getShares(mix)} />
      <div className="mix">
        {ordered.map((action) => {
          const { label } = ACTIONS[action]
          const value = mix[action] ?? 0
          const change = (next: number) => setMix(setFrequency(mix, action, next, actions))
          return (
            <div key={action}>
              <span className="swatch" style={{ background: ACTIONS[action].color }} />
              <span>{label}</span>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={value}
                aria-label={`${label}: frequência`}
                onChange={(event) => change(event.target.valueAsNumber)}
              />
              <input
                type="number"
                min="0"
                max="100"
                step="any"
                inputMode="decimal"
                value={value}
                aria-label={`${label}: porcentagem`}
                onFocus={(event) => event.target.select()}
                onChange={(event) => change(event.target.valueAsNumber)}
              />
              <span aria-hidden="true">%</span>
            </div>
          )
        })}
      </div>
      <div className="editor-apply">
        <button type="button" className="button" disabled={disabled} onClick={() => onApply(mix)}>
          {disabled ? 'Selecione mãos para aplicar' : `Aplicar em ${count} ${count === 1 ? 'mão' : 'mãos'}`}
        </button>
        {!disabled && (
          <button type="button" className="text-button" onClick={() => onApply(null)}>
            Deixar sem dados
          </button>
        )}
      </div>
    </section>
  )
}
