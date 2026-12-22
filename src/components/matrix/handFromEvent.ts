import type { HandId } from '../../types/hand'

/** Mão da célula onde o evento aconteceu. */
export function handFromEvent(event: { target: EventTarget }): HandId | undefined {
  const { target } = event
  return target instanceof Element
    ? (target.closest<HTMLElement>('[data-hand]')?.dataset.hand as HandId | undefined)
    : undefined
}
