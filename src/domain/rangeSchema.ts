import { ACTIONS } from '../config/actions'
import { FORMAT_ORDER, FORMATS } from '../config/formats'
import { POSITIONS } from '../config/positions'
import { SITUATIONS } from '../config/situations'
import type { HandId } from '../types/hand'
import type {
  ActionId,
  HandStrategy,
  PositionId,
  Range,
  RangeSet,
  RangeSource,
  Scenario,
  SituationId,
  SourceKind,
  TableFormat,
} from '../types/strategy'
import { isHandId } from './hands'
import { getActions, isPlayable, scenarioKey } from './scenario'

const SOURCES: readonly string[] = ['demo', 'manual', 'imported', 'solver'] satisfies SourceKind[]
const TOLERANCE = 0.01

type Json = Record<string, unknown>

function fail(path: string, message: string): never {
  throw new Error(`${path}: ${message}`)
}

function asObject(value: unknown, path: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(path, 'esperado um objeto')
  return value as Json
}

function asText(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.trim() === '') fail(path, 'esperado um texto')
  return value
}

function asOneOf<T extends string>(value: unknown, allowed: readonly string[], path: string): T {
  if (typeof value !== 'string' || !allowed.includes(value)) fail(path, `valor inválido (${String(value)})`)
  return value as T
}

export function parseScenario(value: unknown, path: string): Scenario {
  const raw = asObject(value, path)
  const { stack } = raw
  if (typeof stack !== 'number' || !Number.isFinite(stack) || stack <= 0) {
    fail(`${path}.stack`, 'esperado um número positivo')
  }
  const positions = Object.keys(POSITIONS)
  const scenario: Scenario = {
    situation: asOneOf<SituationId>(raw.situation, Object.keys(SITUATIONS), `${path}.situation`),
    position: asOneOf<PositionId>(raw.position, positions, `${path}.position`),
    stack,
    ...(raw.versus === undefined
      ? {}
      : { versus: asOneOf<PositionId>(raw.versus, positions, `${path}.versus`) }),
  }
  if (!isPlayable(scenario)) fail(path, `combinação impossível (${scenarioKey(scenario)})`)
  return scenario
}

/** Valida uma mão: só ações possíveis na situação e soma de 100%. */
export function parseStrategy(value: unknown, scenario: Scenario, path: string): HandStrategy {
  const strategy: HandStrategy = {}
  const allowed = getActions(scenario)
  let total = 0
  for (const [action, frequency] of Object.entries(asObject(value, path))) {
    if (!Object.hasOwn(ACTIONS, action)) fail(path, `ação desconhecida (${action})`)
    const id = action as ActionId
    if (!allowed.includes(id)) {
      fail(path, `${ACTIONS[id].label} não é possível em ${SITUATIONS[scenario.situation].label}`)
    }
    if (typeof frequency !== 'number' || !(frequency >= 0 && frequency <= 100)) {
      fail(path, `frequência inválida para ${ACTIONS[id].label}`)
    }
    strategy[id] = frequency
    total += frequency
  }
  if (Math.abs(total - 100) > TOLERANCE) fail(path, `as frequências somam ${total}%, e não 100%`)
  return strategy
}

function parseRange(value: unknown, path: string): Range {
  const raw = asObject(value, path)
  const scenario = parseScenario(raw.scenario, `${path}.scenario`)
  if (SITUATIONS[scenario.situation].highlights) {
    fail(`${path}.scenario`, `${SITUATIONS[scenario.situation].label} é uma visão de outras situações e não guarda ranges`)
  }
  const hands: Partial<Record<HandId, HandStrategy>> = {}
  for (const [id, strategy] of Object.entries(asObject(raw.hands, `${path}.hands`))) {
    if (!isHandId(id)) fail(`${path}.hands`, `mão inválida (${id})`)
    hands[id] = parseStrategy(strategy, scenario, `${path}.hands.${id}`)
  }
  return { scenario, hands, ...(raw.source === undefined ? {} : { source: parseSource(raw.source, `${path}.source`) }) }
}

function parseSource(value: unknown, path = 'source'): RangeSource {
  const raw = asObject(value, path)
  return {
    kind: asOneOf<SourceKind>(raw.kind, SOURCES, `${path}.kind`),
    label: asText(raw.label, `${path}.label`),
    ...(raw.note === undefined ? {} : { note: asText(raw.note, `${path}.note`) }),
  }
}

/**
 * Arquivos e conjuntos salvos pela versão 2, de 9 lugares: o UTG+2 volta a ser MP e
 * dados de solver viram importados. O que só existe nela, como EV, não é lido.
 */
function fromVersion2(raw: Json): Json {
  const position = (value: unknown) => (value === 'UTG+2' ? 'MP' : value)
  const source = (value: unknown) => {
    if (typeof value !== 'object' || value === null || (value as Json).kind !== 'solver') return value
    return { ...value, kind: 'imported' }
  }
  const ranges = (raw.ranges as Json[]).map((range, index) => {
    const scenario = asObject(asObject(range, `ranges[${index}]`).scenario, `ranges[${index}].scenario`)
    return {
      ...range,
      scenario: { ...scenario, position: position(scenario.position), versus: position(scenario.versus) },
      source: source(range.source),
    }
  })
  return { ...raw, schemaVersion: 1, source: source(raw.source), ranges }
}

/** Porta de entrada de todo JSON de ranges: embutido, salvo ou importado. */
export function parseRangeSet(value: unknown): RangeSet {
  const file = asObject(value, 'arquivo')
  if (file.schemaVersion !== 1 && file.schemaVersion !== 2) fail('schemaVersion', 'versão não suportada')
  if (!Array.isArray(file.ranges)) fail('ranges', 'esperada uma lista')
  const raw = file.schemaVersion === 2 ? fromVersion2(file) : file
  const items = raw.ranges as unknown[]
  const ranges = items.map((range, index) => parseRange(range, `ranges[${index}]`))
  const format = asOneOf<TableFormat>(raw.format, FORMAT_ORDER, 'format')
  const { label, positions } = FORMATS[format]
  ranges.forEach(({ scenario: { situation, position, versus } }, index) => {
    const missing = [position, versus].find((id) => id && !positions.includes(id))
    if (missing) fail(`ranges[${index}].scenario`, `${missing} não existe em ${label}`)
    if (SITUATIONS[situation].formats?.includes(format) === false) {
      fail(`ranges[${index}].scenario`, `${SITUATIONS[situation].label} não existe em ${label}`)
    }
  })
  if (raw.updatedAt !== undefined && Number.isNaN(Date.parse(asText(raw.updatedAt, 'updatedAt')))) {
    fail('updatedAt', 'data inválida')
  }
  const keys = ranges.map((range) => scenarioKey(range.scenario))
  const repeated = keys.find((key, index) => keys.indexOf(key) !== index)
  if (repeated) fail('ranges', `cenário repetido (${repeated})`)
  return {
    schemaVersion: 1,
    id: asText(raw.id, 'id'),
    name: asText(raw.name, 'name'),
    format,
    source: parseSource(raw.source),
    ...(raw.updatedAt === undefined ? {} : { updatedAt: raw.updatedAt as string }),
    ranges,
  }
}
