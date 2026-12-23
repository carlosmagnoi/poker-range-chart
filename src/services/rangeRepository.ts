import demoJson from '../data/demo/demo-range-set.json'
import pushFoldJson from '../data/solver/pushfold-3max.json'
import nineMaxJson from '../data/solver/9max-20bb.json'
import headsUpJson from '../data/solver/pushfold-hu.json'
import { CREATED } from '../domain/editing'
import { createSet } from '../domain/library'
import { parseRangeSet } from '../domain/rangeSchema'
import { getStoredScenario, scenarioKey } from '../domain/scenario'
import type { Range, RangeSet, Scenario } from '../types/strategy'
import { getOfficialSet } from './gtoRepository'
import { listStoredKeys, readStored, removeStored, writeStored } from './storage'

const SET_PREFIX = 'set:'
const ACTIVE_KEY = 'active-set'

/** Ranges que a versão 2 guardava sobre o conjunto oficial de 9 lugares. */
const VERSION_2_EDITS_KEY = 'official-edits'

const demoSet = parseRangeSet(demoJson)
export const getDemoSet = (): RangeSet => demoSet

const DEMO_EDITS_KEY = 'saved-ranges'

/** Conjuntos que vêm com o app, o padrão primeiro. As edições ficam à parte, para que eles nunca mudem. */
const pushFoldSet = parseRangeSet(pushFoldJson)
const headsUpSet = parseRangeSet(headsUpJson)
const nineMaxSet = parseRangeSet(nineMaxJson)
const getBuiltIn = (): { set: RangeSet; editsKey: string }[] => [
  { set: pushFoldSet, editsKey: 'edits-pushfold-3max' },
  { set: headsUpSet, editsKey: 'edits-pushfold-hu' },
  // Aproximado: fica fora do conjunto GTO, que só aceita soluções validadas.
  { set: nineMaxSet, editsKey: 'edits-9max-20bb' },
  { set: getOfficialSet(), editsKey: 'edits-gto-9max' },
  { set: demoSet, editsKey: DEMO_EDITS_KEY },
]
export const getDefaultSet = (): RangeSet => pushFoldSet
export const getBuiltInSets = (): RangeSet[] => getBuiltIn().map(({ set }) => set)
const findBuiltIn = (id: string) => getBuiltIn().find(({ set }) => set.id === id)
export const isBuiltIn = (id: string): boolean => findBuiltIn(id) !== undefined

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

function loadEdits(key: string): Range[] {
  const raw = readRaw(key)
  if (raw === null) return []
  try {
    return parseRangeSet(raw).ranges
  } catch (error) {
    // Guarda o conteúdo ilegível antes que um novo salvamento o substitua.
    writeStored(`${key}-ilegivel`, raw)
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
  const builtIn = findBuiltIn(id)
  const set = builtIn ? undefined : loadSet(id)
  if (set) return { base: { ...set, ranges: [] }, saved: set.ranges }
  const { set: base, editsKey } = builtIn ?? getBuiltIn()[0]
  return { base, saved: loadEdits(editsKey) }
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
  // Quem já editou o exemplo sem nunca ter trocado de conjunto continua vendo as próprias edições.
  const initial = loadEdits(DEMO_EDITS_KEY).length > 0 ? demoSet : getDefaultSet()
  return openSet(readStored(ACTIVE_KEY, initial.id, (value) => typeof value === 'string'))
}

export const rememberActiveSet = (id: string): boolean => writeStored(ACTIVE_KEY, id)

/** Relê o que está gravado, aplica a mudança e grava, para não apagar o que outra aba salvou. */
export function updateSavedRanges(
  base: RangeSet,
  update: (current: readonly Range[]) => Range[],
): Range[] | null {
  const builtIn = findBuiltIn(base.id)
  if (builtIn) {
    const { editsKey } = builtIn
    const ranges = update(loadEdits(editsKey))
    const edits: RangeSet = { ...base, id: editsKey, name: 'Ranges editados', source: CREATED, ranges }
    return writeStored(editsKey, edits) ? ranges : null
  }
  const current = loadSet(base.id) ?? { ...base, ranges: [] }
  const ranges = update(current.ranges)
  return saveSet({ ...current, ranges }) ? ranges : null
}
