import { EMPTY_CONTENT } from '../domain/editing'
import { type History, pushHistory, redoHistory, startHistory, undoHistory } from '../domain/history'
import { getStoredScenario, scenarioKey } from '../domain/scenario'
import { findRange } from '../services/rangeRepository'
import type { Range, RangeContent, RangeSet, Scenario } from '../types/strategy'

export interface Draft {
  scenario: Scenario
  history: History<RangeContent>
  /** Conteúdo gravado: igual ao presente quando não há nada a salvar. */
  saved: RangeContent
}

export interface RangesState {
  /** Conjunto aberto: identidade e ranges originais, que só existem nos que vêm com o app. */
  base: RangeSet
  saved: readonly Range[]
  /** Um rascunho por cenário já editado nesta visita. */
  drafts: Readonly<Record<string, Draft>>
  clipboard: RangeContent | null
}

export type RangesAction =
  | { type: 'edit'; scenario: Scenario; update: (content: RangeContent) => RangeContent }
  | { type: 'replace'; scenarios: readonly Scenario[]; content: RangeContent }
  | { type: 'undo' | 'redo'; scenario: Scenario }
  | { type: 'copy'; content: RangeContent }
  | { type: 'saved'; saved: readonly Range[] }
  | { type: 'open'; base: RangeSet; saved: readonly Range[] }
  | { type: 'rename'; name: string }
  | { type: 'discard' }

const sameKey = (scenario: Scenario) => {
  const key = scenarioKey(scenario)
  return (range: Range) => scenarioKey(range.scenario) === key
}

/** Conteúdo original do cenário, se houver. */
export function getBaseContent({ base }: RangesState, scenario: Scenario): RangeContent | undefined {
  const range = findRange(base, scenario)
  return range && { hands: range.hands, source: range.source ?? base.source }
}

export function getDraft(state: RangesState, scenario: Scenario): Draft {
  const stored = getStoredScenario(scenario)
  const existing = state.drafts[scenarioKey(stored)]
  if (existing) return existing
  const own = state.saved.find(sameKey(stored))
  const content = own
    ? { hands: own.hands, source: own.source ?? EMPTY_CONTENT.source }
    : (getBaseContent(state, stored) ?? EMPTY_CONTENT)
  return { scenario: stored, history: startHistory(content), saved: content }
}

export const isDirty = ({ history, saved }: Draft): boolean => history.present !== saved

export const getDirtyDrafts = (state: RangesState): Draft[] => Object.values(state.drafts).filter(isDirty)

/** Lista a gravar: o que voltou ao original deixa de ocupar espaço. */
export function mergeDrafts(state: RangesState, stored: readonly Range[]): Range[] {
  return getDirtyDrafts(state).reduce<Range[]>((ranges, { scenario, history: { present } }) => {
    const rest = ranges.filter((range) => !sameKey(scenario)(range))
    const original = getBaseContent(state, scenario) ?? EMPTY_CONTENT
    return present.hands === original.hands ? rest : [...rest, { scenario, ...present }]
  }, [...stored])
}

function withHistory(
  state: RangesState,
  scenario: Scenario,
  change: (history: History<RangeContent>) => History<RangeContent>,
): RangesState {
  const draft = getDraft(state, scenario)
  const history = change(draft.history)
  if (history === draft.history) return state
  return { ...state, drafts: { ...state.drafts, [scenarioKey(draft.scenario)]: { ...draft, history } } }
}

export function rangesReducer(state: RangesState, action: RangesAction): RangesState {
  switch (action.type) {
    case 'edit':
      return withHistory(state, action.scenario, (history) => pushHistory(history, action.update(history.present)))
    case 'replace':
      return action.scenarios.reduce(
        (next, scenario) => withHistory(next, scenario, (history) => pushHistory(history, action.content)),
        state,
      )
    case 'undo':
      return withHistory(state, action.scenario, undoHistory)
    case 'redo':
      return withHistory(state, action.scenario, redoHistory)
    case 'copy':
      return { ...state, clipboard: action.content }
    case 'open':
      // O range copiado continua disponível, para colar em outro conjunto.
      return { ...state, base: action.base, saved: action.saved, drafts: {} }
    case 'rename':
      return { ...state, base: { ...state.base, name: action.name } }
    case 'discard':
      return { ...state, drafts: {} }
    case 'saved':
      return {
        ...state,
        saved: action.saved,
        drafts: Object.fromEntries(
          Object.entries(state.drafts).map(([key, draft]) => [key, { ...draft, saved: draft.history.present }]),
        ),
      }
  }
}
