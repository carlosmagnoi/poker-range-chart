import { applyStrategy, asOwnContent, EMPTY_CONTENT, isCompatible } from '../domain/editing'
import { getStoredScenario } from '../domain/scenario'
import { useRanges } from '../state/RangesContext'
import { getBaseContent, getDraft } from '../state/rangesReducer'
import { useScenario } from '../state/ScenarioContext'
import type { HandId } from '../types/hand'
import type { HandStrategy, RangeContent, Scenario } from '../types/strategy'

/** Rascunho do cenário selecionado e as operações possíveis sobre ele. */
export function useRangeEditor() {
  const { scenario } = useScenario()
  const { state, set, dispatch, pending, save, saveFailed } = useRanges()
  const { history } = getDraft(state, scenario)
  const content = history.present
  const original = getBaseContent(state, scenario)
  const { clipboard } = state

  const replace = (scenarios: readonly Scenario[], next: RangeContent) =>
    dispatch({ type: 'replace', scenarios, content: next })

  return {
    set,
    scenario,
    /** Cenário que recebe a edição: difere do selecionado na visão de 3-Bet. */
    stored: getStoredScenario(scenario),
    content,
    pending,
    save,
    saveFailed,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo: () => dispatch({ type: 'undo', scenario }),
    redo: () => dispatch({ type: 'redo', scenario }),
    apply: (hands: Iterable<HandId>, strategy: HandStrategy | null) =>
      dispatch({ type: 'edit', scenario, update: (current) => applyStrategy(current, hands, strategy) }),
    clear: () => dispatch({ type: 'edit', scenario, update: () => EMPTY_CONTENT }),
    copy: () => dispatch({ type: 'copy', content: asOwnContent(content) }),
    paste: clipboard && isCompatible(clipboard, scenario) ? () => replace([scenario], clipboard) : undefined,
    hasClipboard: clipboard !== null,
    restore: original && original.hands !== content.hands ? () => replace([scenario], original) : undefined,
    duplicateTo: (targets: readonly Scenario[]) => replace(targets, asOwnContent(content)),
    hasData: (target: Scenario) => Object.keys(getDraft(state, target).history.present.hands).length > 0,
  }
}

export type RangeEditor = ReturnType<typeof useRangeEditor>
