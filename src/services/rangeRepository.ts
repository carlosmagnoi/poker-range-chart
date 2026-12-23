import pushFoldJson from '../data/solver/pushfold-3max.json'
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

const DEMO_EDITS_KEY = 'saved-ranges'

interface BuiltIn {
  id: string
  /** Repetido do arquivo, para a Biblioteca listar o conjunto antes de carregá-lo. */
  name: string
  /** As edições ficam à parte, para que o conjunto original nunca mude. */
  editsKey: string
  load: () => Promise<{ default: unknown }>
}

/** O padrão vem junto com o app: ele abre mesmo se nenhum outro arquivo puder ser lido. */
const defaultSet = parseRangeSet(pushFoldJson)
export const getDefaultSet = (): RangeSet => defaultSet

const DEMO_ID = 'demo-mtt-6max'
const OFFICIAL_EDITS_KEY = 'edits-gto-9max'

/** Conjuntos baixados só quando usados, na ordem da Biblioteca. O oficial entra pelo `gtoRepository`. */
const ON_DEMAND: BuiltIn[] = [
  {
    id: 'mtt-hu-pushfold',
    name: 'MTT Heads-Up Push/Fold',
    editsKey: 'edits-pushfold-hu',
    load: () => import('../data/solver/pushfold-hu.json'),
  },
  {
    // Aproximado: fica fora do conjunto GTO, que só aceita soluções validadas.
    id: 'mtt-9max-20bb-aproximado',
    name: 'MTT 9-Max 20 BB (aproximado)',
    editsKey: 'edits-9max-20bb',
    load: () => import('../data/solver/9max-20bb.json'),
  },
  {
    id: 'mtt-9max-30bb-aproximado',
    name: 'MTT 9-Max 30 BB (aproximado)',
    editsKey: 'edits-9max-30bb',
    load: () => import('../data/solver/9max-30bb.json'),
  },
  {
    id: DEMO_ID,
    name: 'MTT 6-Max (exemplo)',
    editsKey: DEMO_EDITS_KEY,
    load: () => import('../data/demo/demo-range-set.json'),
  },
]

const loaded = new Map<string, RangeSet>([[defaultSet.id, defaultSet]])

const getEditsKey = (id: string): string | undefined => {
  if (id === defaultSet.id) return 'edits-pushfold-3max'
  if (id === getOfficialSet().id) return OFFICIAL_EDITS_KEY
  return ON_DEMAND.find((item) => item.id === id)?.editsKey
}
export const isBuiltIn = (id: string): boolean => getEditsKey(id) !== undefined

/** Conjunto do app já carregado nesta visita. */
const getLoaded = (id: string): RangeSet | undefined => (id === getOfficialSet().id ? getOfficialSet() : loaded.get(id))

/** Conjuntos que vêm com o app, o padrão primeiro. `set` falta enquanto o arquivo não foi carregado. */
export function listBuiltIn(): { id: string; name: string; set?: RangeSet }[] {
  const items = [defaultSet, ...ON_DEMAND.slice(0, -1), getOfficialSet(), ...ON_DEMAND.slice(-1)]
  return items.map(({ id, name }) => ({ id, name, set: getLoaded(id) }))
}

/** Baixa e valida um conjunto do app, uma vez por visita. Rejeita se o arquivo não puder ser lido. */
export async function loadBuiltIn(id: string): Promise<RangeSet> {
  const known = getLoaded(id)
  if (known) return known
  const item = ON_DEMAND.find((other) => other.id === id)
  if (!item) throw new Error(`conjunto ${id} desconhecido`)
  const set = parseRangeSet((await item.load()).default)
  if (set.id !== id) throw new Error(`o arquivo é do conjunto ${set.id}`)
  loaded.set(id, set)
  return set
}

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

/** Um conjunto do app precisa ter sido carregado antes. Se não foi, abre o padrão. */
export function openSet(id: string): OpenSet {
  const builtIn = getLoaded(id)
  const set = builtIn ? undefined : loadSet(id)
  if (set) return { base: { ...set, ranges: [] }, saved: set.ranges }
  const base = builtIn ?? defaultSet
  return { base, saved: loadEdits(getEditsKey(base.id)!) }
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

function getActiveId(): string {
  // Quem já editou o exemplo sem nunca ter trocado de conjunto continua vendo as próprias edições.
  const initial = loadEdits(DEMO_EDITS_KEY).length > 0 ? DEMO_ID : defaultSet.id
  return readStored(ACTIVE_KEY, initial, (value) => typeof value === 'string')
}

/** Carrega o conjunto em uso antes da primeira tela. Nunca rejeita: sem ele, o app abre no padrão e avisa. */
export async function loadActiveSet(): Promise<void> {
  const id = getActiveId()
  if (!isBuiltIn(id)) return
  await loadBuiltIn(id).catch((error: unknown) => console.warn(`Conjunto ${id} não carregado:`, error))
}

/** Nome do conjunto em uso, se ele é do app e não pôde ser carregado. */
export const getMissingActiveSet = (): string | undefined => {
  const id = getActiveId()
  return listBuiltIn().find((item) => item.id === id && !item.set)?.name
}

export function openActiveSet(): OpenSet {
  keepVersion2Edits()
  return openSet(getActiveId())
}

export const rememberActiveSet = (id: string): boolean => writeStored(ACTIVE_KEY, id)

/** Relê o que está gravado, aplica a mudança e grava, para não apagar o que outra aba salvou. */
export function updateSavedRanges(
  base: RangeSet,
  update: (current: readonly Range[]) => Range[],
): Range[] | null {
  const editsKey = getEditsKey(base.id)
  if (editsKey) {
    const ranges = update(loadEdits(editsKey))
    const edits: RangeSet = { ...base, id: editsKey, name: 'Ranges editados', source: CREATED, ranges }
    return writeStored(editsKey, edits) ? ranges : null
  }
  const current = loadSet(base.id) ?? { ...base, ranges: [] }
  const ranges = update(current.ranges)
  return saveSet({ ...current, ranges }) ? ranges : null
}
