import { CREATED } from '../domain/editing'
import { createSet } from '../domain/library'
import { parseRangeSet } from '../domain/rangeSchema'
import { getStoredScenario, scenarioKey } from '../domain/scenario'
import type { Range, RangeSet, Scenario } from '../types/strategy'
import { listStoredKeys, readStored, removeStored, writeStored } from './storage'

const SET_PREFIX = 'set:'
const ACTIVE_KEY = 'active-set'
/** Edições sobre o conjunto oficial, guardadas à parte para que ele nunca mude. */
const EDITS_KEY = 'official-edits'
/** Edições feitas sobre os antigos dados de exemplo, de 6 lugares. */
const LEGACY_EDITS_KEY = 'saved-ranges'
const LEGACY_SET_ID = 'mtt-6max-editado'

const solutions = import.meta.glob<unknown>('../data/gto/*.json', { eager: true, import: 'default' })

/** Soluções incluídas no app. Sem arquivos em data/gto, o conjunto existe, mas vazio. */
const officialSet: RangeSet = parseRangeSet({
  schemaVersion: 2,
  id: 'gto-mtt-9max',
  name: 'GTO MTT 9-Max',
  format: 'mtt-9max',
  source: { kind: 'imported', label: 'Conjunto oficial do app' },
  ranges: Object.values(solutions).flatMap((json) => {
    const { ranges, source } = parseRangeSet(json)
    return ranges.map((range) => ({ ...range, source: range.source ?? source }))
  }),
})
export const getOfficialSet = (): RangeSet => officialSet
export const isOfficialSet = (id: string): boolean => id === officialSet.id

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

function loadEdits(): Range[] {
  const raw = readRaw(EDITS_KEY)
  if (raw === null) return []
  try {
    return parseRangeSet(raw).ranges
  } catch (error) {
    // Guarda o conteúdo ilegível antes que um novo salvamento o substitua.
    writeStored(`${EDITS_KEY}-ilegivel`, raw)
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
  const set = isOfficialSet(id) ? undefined : loadSet(id)
  return set ? { base: { ...set, ranges: [] }, saved: set.ranges } : { base: officialSet, saved: loadEdits() }
}

/** Edições antigas viram um conjunto pessoal de 6 lugares, já que o oficial é de 9. */
function migrateLegacyEdits() {
  const raw = readRaw(LEGACY_EDITS_KEY)
  if (raw === null) return
  try {
    const { ranges } = parseRangeSet(raw)
    const set = { ...createSet('MTT 6-Max (suas edições)', 'mtt-6max'), id: LEGACY_SET_ID, ranges }
    if (ranges.length === 0 || saveSet(set)) removeStored(LEGACY_EDITS_KEY)
  } catch (error) {
    console.warn('Edições antigas mantidas, mas ilegíveis:', error)
  }
}

export function openActiveSet(): OpenSet {
  migrateLegacyEdits()
  return openSet(readStored(ACTIVE_KEY, officialSet.id, (value) => typeof value === 'string'))
}

export const rememberActiveSet = (id: string): boolean => writeStored(ACTIVE_KEY, id)

/** Relê o que está gravado, aplica a mudança e grava, para não apagar o que outra aba salvou. */
export function updateSavedRanges(
  base: RangeSet,
  update: (current: readonly Range[]) => Range[],
): Range[] | null {
  if (isOfficialSet(base.id)) {
    const ranges = update(loadEdits())
    const edits: RangeSet = { ...base, id: EDITS_KEY, name: 'Ranges editados', source: CREATED, ranges }
    return writeStored(EDITS_KEY, edits) ? ranges : null
  }
  const current = loadSet(base.id) ?? { ...base, ranges: [] }
  const ranges = update(current.ranges)
  return saveSet({ ...current, ranges }) ? ranges : null
}
