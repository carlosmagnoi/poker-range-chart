import type { KeyboardEvent, MouseEventHandler, PointerEventHandler } from 'react'
import { getCell, MATRIX, RANKS } from '../../domain/hands'
import type { HandId } from '../../types/hand'
import type { ActionId, Range } from '../../types/strategy'
import { handFromEvent } from './handFromEvent'
import { MatrixCellButton } from './MatrixCellButton'

interface Props {
  hands: Range['hands'] | undefined
  /** Ações em destaque; as demais ficam atenuadas. */
  highlights?: readonly ActionId[]
  showFrequency?: boolean
  selection: ReadonlySet<HandId>
  multiselectable?: boolean
  /** Mão que recebe o foco do Tab. */
  active: HandId
  /** Chamado quando as setas, Home ou End levam o foco a outra mão. */
  onMove: (hand: HandId) => void
  onClick: MouseEventHandler<HTMLDivElement>
  onPointerDown?: PointerEventHandler<HTMLDivElement>
  onPointerOver?: PointerEventHandler<HTMLDivElement>
}

const SIZE = RANKS.length
const ROWS = RANKS.map((rank, row) => ({ rank, cells: MATRIX.slice(row * SIZE, (row + 1) * SIZE) }))

function nextIndex(key: string, row: number, col: number): number | null {
  const last = SIZE - 1
  switch (key) {
    case 'ArrowUp':
      return Math.max(row - 1, 0) * SIZE + col
    case 'ArrowDown':
      return Math.min(row + 1, last) * SIZE + col
    case 'ArrowLeft':
      return row * SIZE + Math.max(col - 1, 0)
    case 'ArrowRight':
      return row * SIZE + Math.min(col + 1, last)
    case 'Home':
      return row * SIZE
    case 'End':
      return row * SIZE + last
    default:
      return null
  }
}

/** Matriz 13x13. Quem usa decide o que clique e arraste significam. */
export function HandMatrix({
  hands,
  highlights,
  showFrequency = false,
  selection,
  multiselectable,
  active,
  onMove,
  ...handlers
}: Props) {
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const hand = handFromEvent(event)
    if (!hand || event.ctrlKey || event.metaKey || event.altKey) return
    const { row, col } = getCell(hand)
    const index = nextIndex(event.key, row, col)
    if (index === null) return
    event.preventDefault()
    const next = MATRIX[index].id
    event.currentTarget.querySelector<HTMLElement>(`[data-hand="${next}"]`)?.focus()
    onMove(next)
  }

  return (
    <div
      className="matrix"
      role="grid"
      aria-label="Matriz de mãos iniciais"
      aria-multiselectable={multiselectable}
      onKeyDown={handleKeyDown}
      {...handlers}
    >
      {ROWS.map(({ rank, cells }) => (
        <div className="matrix-row" role="row" key={rank}>
          {cells.map((cell) => (
            <MatrixCellButton
              key={cell.id}
              cell={cell}
              strategy={hands?.[cell.id]}
              highlights={highlights}
              showFrequency={showFrequency}
              selected={selection.has(cell.id)}
              focusable={cell.id === active}
            />
          ))}
        </div>
      ))}
    </div>
  )
}
