import { COMBOS_PER_KIND, getCell, MATRIX } from '../../domain/hands'
import type { HandSelection } from '../../hooks/useHandSelection'
import type { HandId, HandKind } from '../../types/hand'

const idsOf = (kind?: HandKind): HandId[] => MATRIX.filter((cell) => !kind || cell.kind === kind).map(({ id }) => id)

const GROUPS = [
  { label: 'Pares', hands: idsOf('pair') },
  { label: 'Suited', hands: idsOf('suited') },
  { label: 'Offsuit', hands: idsOf('offsuit') },
  { label: 'Todas', hands: idsOf() },
]

export function SelectionTools({ selection: { selection, mark, clear } }: { selection: HandSelection }) {
  const count = selection.size
  const combos = [...selection].reduce((total, hand) => total + COMBOS_PER_KIND[getCell(hand).kind], 0)

  return (
    <section className="editor-section">
      <header>
        <h2 aria-live="polite">
          {count === 0 ? 'Nenhuma mão selecionada' : `${count} ${count === 1 ? 'mão' : 'mãos'}`}
          {count > 0 && <small>{combos.toLocaleString('pt-BR')} combinações</small>}
        </h2>
        {count > 0 && (
          <button type="button" className="text-button" onClick={clear}>
            Limpar seleção
          </button>
        )}
      </header>
      <div className="chips" role="group" aria-label="Adicionar à seleção">
        {GROUPS.map(({ label, hands }) => (
          <button type="button" key={label} onClick={() => mark(hands, true)}>
            {label}
          </button>
        ))}
      </div>
      {count === 0 && <p className="muted">Clique ou arraste na matriz. Shift + clique marca um bloco.</p>}
    </section>
  )
}
