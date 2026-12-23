import { createContext, type ReactNode, use, useCallback, useMemo, useState } from 'react'
import { parseScenario } from '../domain/rangeSchema'
import { findScenarioWithData, normalizeScenario } from '../domain/scenario'
import { isBuiltIn } from '../services/rangeRepository'
import { readStored, writeStored } from '../services/storage'
import { useRanges } from './RangesContext'
import type { RangeSet, Scenario } from '../types/strategy'

const STORAGE_KEY = 'scenario'
const INITIAL: Scenario = { situation: 'push-fold', position: 'BTN', stack: 10 }

function isScenario(value: unknown): value is Scenario {
  try {
    parseScenario(value, STORAGE_KEY)
    return true
  } catch {
    return false
  }
}

/** Último cenário visto. Em um conjunto do app que não tem essa situação, começa pelo inicial. */
function getFirstScenario(set: RangeSet): Scenario {
  // Relido pelo validador, que atualiza nomes antigos de posição.
  const stored = parseScenario(readStored(STORAGE_KEY, INITIAL, isScenario), STORAGE_KEY)
  const missing = isBuiltIn(set.id) && !findScenarioWithData(set, stored.situation)
  return missing && findScenarioWithData(set, INITIAL.situation) ? INITIAL : stored
}

interface ScenarioState {
  scenario: Scenario
  /** Aplica a mudança e ajusta o que deixou de ser possível. */
  changeScenario: (change: Partial<Scenario>) => void
}

const ScenarioContext = createContext<ScenarioState | null>(null)

/** Contexto selecionado, compartilhado entre as áreas e lembrado entre visitas. */
export function ScenarioProvider({ children }: { children: ReactNode }) {
  const { set } = useRanges()
  const [chosen, setChosen] = useState(() => getFirstScenario(set))
  // Recalculado também quando o conjunto muda: outro formato pode não ter a mesma posição.
  const scenario = useMemo(() => normalizeScenario(chosen, set), [chosen, set])

  const changeScenario = useCallback(
    (change: Partial<Scenario>) => {
      const next = normalizeScenario({ ...scenario, ...change }, set)
      setChosen(next)
      writeStored(STORAGE_KEY, next)
    },
    [scenario, set],
  )

  const state = useMemo(() => ({ scenario, changeScenario }), [scenario, changeScenario])
  return <ScenarioContext value={state}>{children}</ScenarioContext>
}

export function useScenario(): ScenarioState {
  const state = use(ScenarioContext)
  if (!state) throw new Error('useScenario precisa estar dentro de ScenarioProvider')
  return state
}
