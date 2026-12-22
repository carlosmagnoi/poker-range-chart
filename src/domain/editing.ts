import { ACTION_ORDER } from '../config/actions'
import { SITUATIONS } from '../config/situations'
import type { HandId } from '../types/hand'
import type { ActionId, HandStrategy, RangeContent, RangeSet, RangeSource, Scenario } from '../types/strategy'
import { MATRIX } from './hands'
import { getActions, getSpots, getStoredScenario } from './scenario'
import { getShares } from './strategy'

export const CREATED: RangeSource = { kind: 'manual', label: 'Criado por você' }
const EDITED_DEMO: RangeSource = {
  kind: 'manual',
  label: 'Editado por você',
  note: 'Partiu dos dados de exemplo: o que você não alterou continua sendo ilustrativo.',
}

const EDITED_SOLUTION: RangeSource = {
  kind: 'manual',
  label: 'Editado por você',
  note: 'Partiu de uma solução calculada, mas já não é o equilíbrio.',
}

export const EMPTY_CONTENT: RangeContent = { hands: {}, source: CREATED }

/** Conteúdo alterado ou copiado deixa de ser exemplo ou solução, mas guarda de onde veio. */
export function asOwnContent(content: RangeContent): RangeContent {
  if (content.source.kind === 'demo') return { ...content, source: EDITED_DEMO }
  if (content.source.kind === 'solver') return { ...content, source: EDITED_SOLUTION }
  return content
}

export function isSameStrategy(a: HandStrategy | undefined, b: HandStrategy | undefined): boolean {
  if (!a || !b) return a === b
  return ACTION_ORDER.every((action) => (a[action] ?? 0) === (b[action] ?? 0))
}

/** Aplica a mesma estratégia a várias mãos. `null` deixa as mãos sem dados. */
export function applyStrategy(
  content: RangeContent,
  hands: Iterable<HandId>,
  strategy: HandStrategy | null,
): RangeContent {
  const clean = strategy
    ? (Object.fromEntries(getShares(strategy).map((s) => [s.action, s.frequency])) as HandStrategy)
    : undefined
  const next = { ...content.hands }
  let changed = false
  for (const hand of hands) {
    if (isSameStrategy(next[hand], clean)) continue
    changed = true
    if (clean) next[hand] = clean
    else delete next[hand]
  }
  if (!changed) return content
  return Object.keys(next).length === 0 ? EMPTY_CONTENT : { ...asOwnContent(content), hands: next }
}

export const getMissingHands = (content: RangeContent): HandId[] =>
  MATRIX.filter(({ id }) => !content.hands[id]).map(({ id }) => id)

/** Estratégia comum a todas as mãos, ou undefined se diferem ou não têm dados. */
export function getCommonStrategy(content: RangeContent, hands: Iterable<HandId>): HandStrategy | undefined {
  const [first, ...rest] = hands
  const strategy = first && content.hands[first]
  return strategy && rest.every((hand) => isSameStrategy(content.hands[hand], strategy)) ? strategy : undefined
}

const round = (value: number) => Math.round(value * 100) / 100

/**
 * Muda a frequência de uma ação mantendo a soma em 100%.
 * O fold absorve a diferença; quando ele acaba, cedem as ações mais passivas.
 * Ao reduzir o próprio fold, ganha a ação que já era a mais frequente.
 */
export function setFrequency(
  strategy: HandStrategy,
  action: ActionId,
  value: number,
  allowed: readonly ActionId[],
): HandStrategy {
  const target = Number.isFinite(value) ? round(Math.min(100, Math.max(0, value))) : 0
  const next: HandStrategy = { ...strategy, [action]: target }
  const others = ACTION_ORDER.filter((id) => id !== action && allowed.includes(id)).reverse()
  let difference = round(target - (strategy[action] ?? 0))

  if (difference < 0) {
    const receiver =
      action === 'fold'
        ? others.reduce((best, id) => ((strategy[id] ?? 0) >= (strategy[best] ?? 0) && strategy[id] ? id : best))
        : 'fold'
    next[receiver] = round((strategy[receiver] ?? 0) - difference)
    return next
  }
  for (const id of others) {
    const taken = Math.min(next[id] ?? 0, difference)
    next[id] = round((next[id] ?? 0) - taken)
    difference = round(difference - taken)
  }
  return next
}

/** O conteúdo só usa ações que existem no cenário de destino? */
export function isCompatible(content: RangeContent, scenario: Scenario): boolean {
  const allowed = getActions(scenario)
  return Object.values(content.hands).every((strategy) =>
    getShares(strategy).every(({ action }) => allowed.includes(action)),
  )
}

/** Posições, com seus oponentes, que aceitam uma cópia deste range na mesma situação. */
export function getCopySpots(scenario: Scenario, content: RangeContent, set?: RangeSet): Scenario[] {
  const stored = getStoredScenario(scenario)
  if (SITUATIONS[stored.situation].highlights) return []
  return getSpots(stored, set).filter((spot) => isCompatible(content, spot))
}
