import demoJson from '../data/demo/demo-range-set.json'
import { CREATED } from '../domain/editing'
import { createSet } from '../domain/library'
import { parseRangeSet } from '../domain/rangeSchema'
import { getStoredScenario, scenarioKey } from '../domain/scenario'
import type { Range, RangeSet, Scenario } from '../types/strategy'
import { listStoredKeys, readStored, removeStored, writeStored } from './storage'

const SET_PREFIX = 'set:'
const ACTIVE_KEY = 'active-set'
/** Edições sobre o conjunto de exemplo, guardadas à parte para que ele nunca mude. */
const DEMO_EDITS_KEY = 'saved-ranges'

/** Ranges que a versão 2 guardava sobre o conjunto oficial de 9 lugares. */
const VERSION_2_EDITS_KEY = 'official-edits'

const demoSet = parseRangeSet(demoJson)
export const getDemoSet = (): RangeSet => demoSet
export const isDemoSet = (id: string): boolean => id === demoSet.id

export function findRange(set: RangeSet, scenario: Scenario): Range | undefined {
  const key = scenarioKey(getStoredScenario(scenario))
  return set.ranges.find((range) => scenarioKey(range.scenario) === key)
}

/** Ranges salvos pelo usuário têm prioridade sobre os do conjunto original. */
export function mergeRanges(set: RangeSet, saved: readonly Range[]): RangeSet {
  const own = new Set(saved.map(({ scenario }) => scenarioKey(scenario)))
  return { ...set, ranges: [...set.ranges.filter(({ scenario }) => !own.has(scenarioKey(scenario))), ...saved] }
}

const readRaw = (key: string) => readStored<unknown>(key, null, (value): value is unknown => value !== undefined)

function loadDemoEdits(): Range[] {
  const raw = readRaw(DEMO_EDITS_KEY)
  if (raw === null) return []
  try {
    return parseRangeSet(raw).ranges
  } catch (error) {
    // Guarda o conteúdo ilegível antes que um novo salvamento o substitua.
    writeStored(`${DEMO_EDITS_KEY}-ilegivel`, raw)
    console.warn('Ranges salvos ignorados:', error)
    return []
  }
}

export function loadSet(id: string): RangeSet | undefined {
  const raw = readRaw(SET_PREFIX + id)
  if (raw === null) return undefined
  try {
    const set = parseRangeSet(raw)
    return set.id === id ? set : undefined
  } catch (error) {
    console.warn(`Conjunto ${id} ignorado:`, error)
    return undefined
  }
}

export interface Library {
  /** Conjuntos do usuário, em ordem alfabética. */
  sets: RangeSet[]
  /** Conjuntos gravados que não puderam ser lidos. Continuam no navegador, intactos. */
  unreadable: number
}

export function loadLibrary(): Library {
  const keys = listStoredKeys(SET_PREFIX)
  const sets = keys.flatMap((key) => loadSet(key.slice(SET_PREFIX.length)) ?? [])
  return {
    sets: sets.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true })),
    unreadable: keys.length - sets.length,
  }
}

/** Devolve false quando o navegador recusa a gravação. */
export const saveSet = (set: RangeSet): boolean =>
  writeStored(SET_PREFIX + set.id, { ...set, updatedAt: new Date().toISOString() })

export const deleteSet = (id: string): void => removeStored(SET_PREFIX + id)

/** Conjunto aberto: a parte original, somente leitura, e o que o usuário salvou. */
export interface OpenSet {
  base: RangeSet
  saved: Range[]
}

export function openSet(id: string): OpenSet {
  const set = isDemoSet(id) ? undefined : loadSet(id)
  return set ? { base: { ...set, ranges: [] }, saved: set.ranges } : { base: demoSet, saved: loadDemoEdits() }
}

/** Aqui não há conjunto oficial: o que foi criado sobre ele vira um conjunto do usuário. */
function keepVersion2Edits() {
  const raw = readRaw(VERSION_2_EDITS_KEY)
  if (raw === null) return
  try {
    const { ranges } = parseRangeSet(raw)
    const set = { ...createSet('MTT 9-Max (seus ranges)', 'mtt-9max'), id: 'mtt-9max-pessoal', ranges }
    if (ranges.length === 0 || saveSet(set)) removeStored(VERSION_2_EDITS_KEY)
  } catch (error) {
    console.warn('Ranges da versão 2 mantidos, mas ilegíveis:', error)
  }
}

export function openActiveSet(): OpenSet {
  keepVersion2Edits()
  return openSet(readStored(ACTIVE_KEY, demoSet.id, (value) => typeof value === 'string'))
}

export const rememberActiveSet = (id: string): boolean => writeStored(ACTIVE_KEY, id)

/** Relê o que está gravado, aplica a mudança e grava, para não apagar o que outra aba salvou. */
export function updateSavedRanges(
  base: RangeSet,
  update: (current: readonly Range[]) => Range[],
): Range[] | null {
  if (isDemoSet(base.id)) {
    const ranges = update(loadDemoEdits())
    const edits: RangeSet = { ...base, id: DEMO_EDITS_KEY, name: 'Ranges editados', source: CREATED, ranges }
    return writeStored(DEMO_EDITS_KEY, edits) ? ranges : null
  }
  const current = loadSet(base.id) ?? { ...base, ranges: [] }
  const ranges = update(current.ranges)
  return saveSet({ ...current, ranges }) ? ranges : null
}
