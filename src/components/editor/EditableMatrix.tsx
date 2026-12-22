import { type MouseEvent, type PointerEvent, useRef, useState } from 'react'
import { getCell, MATRIX } from '../../domain/hands'
import type { HandSelection } from '../../hooks/useHandSelection'
import type { HandId } from '../../types/hand'
import type { ActionId, Range } from '../../types/strategy'
import { handFromEvent } from '../matrix/handFromEvent'
import { HandMatrix } from '../matrix/HandMatrix'

interface Props {
  hands: Range['hands']
  unreached?: Range['unreached']
  highlights?: readonly ActionId[]
  selection: HandSelection
}

/** Todas as mãos no retângulo entre duas células. */
function getBlock(from: HandId, to: HandId): HandId[] {
  const a = getCell(from)
  const b = getCell(to)
  const inside = (value: number, x: number, y: number) => value >= Math.min(x, y) && value <= Math.max(x, y)
  return MATRIX.filter((cell) => inside(cell.row, a.row, b.row) && inside(cell.col, a.col, b.col)).map(({ id }) => id)
}

/**
 * Seleção múltipla: clique alterna, arrastar pinta e Shift+clique marca um bloco.
 * No toque só o clique vale, para o dedo continuar rolando a página.
 */
export function EditableMatrix({ hands, unreached, highlights, selection: { selection, mark } }: Props) {
  const [active, setActive] = useState<HandId>(MATRIX[0].id)
  const byMouse = useRef(false)
  /** Arraste em curso: inclui ou retira mãos, conforme a primeira. */
  const painting = useRef<boolean | null>(null)

  const start = (hand: HandId, extend: boolean) => {
    const selected = extend || !selection.has(hand)
    mark(extend ? getBlock(active, hand) : [hand], selected)
    setActive(hand)
    return selected
  }

  const handlePointerDown = (event: PointerEvent) => {
    byMouse.current = event.pointerType === 'mouse'
    painting.current = null
    const hand = handFromEvent(event)
    if (hand && byMouse.current && event.button === 0) painting.current = start(hand, event.shiftKey)
  }

  const handlePointerOver = (event: PointerEvent) => {
    if (painting.current === null) return
    if (!(event.buttons & 1)) {
      painting.current = null
      return
    }
    const hand = handFromEvent(event)
    if (hand) mark([hand], painting.current)
  }

  // Com o mouse, a seleção já aconteceu ao pressionar. Teclado (detail 0) e toque chegam aqui.
  const handleClick = (event: MouseEvent) => {
    const hand = handFromEvent(event)
    if (hand && (event.detail === 0 || !byMouse.current)) start(hand, event.shiftKey)
  }

  return (
    <HandMatrix
      hands={hands}
      unreached={unreached}
      highlights={highlights}
      selection={selection}
      multiselectable
      active={active}
      onMove={setActive}
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerOver={handlePointerOver}
    />
  )
}
