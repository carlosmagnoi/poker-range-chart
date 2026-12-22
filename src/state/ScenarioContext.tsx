import { createContext, type ReactNode, use, useCallback, useMemo, useState } from 'react'
import { parseScenario } from '../domain/rangeSchema'
import { normalizeScenario } from '../domain/scenario'
import { readStored, writeStored } from '../services/storage'
import { useRanges } from './RangesContext'
import type { Scenario } from '../types/strategy'

const STORAGE_KEY = 'scenario'
const INITIAL: Scenario = { situation: 'rfi', position: 'BTN', stack: 100 }

function isScenario(value: unknown): value is Scenario {
  try {
    parseScenario(value, STORAGE_KEY)
    return true
  } catch {
    return false
  }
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
  const [chosen, setChosen] = useState(() => readStored(STORAGE_KEY, INITIAL, isScenario))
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
