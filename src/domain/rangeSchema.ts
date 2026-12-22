import { ACTIONS } from '../config/actions'
import { FORMAT_ORDER, FORMATS } from '../config/formats'
import { POSITIONS } from '../config/positions'
import { SITUATIONS } from '../config/situations'
import type { HandId } from '../types/hand'
import type {
  ActionId,
  HandEv,
  HandStrategy,
  PositionId,
  Range,
  RangeSet,
  RangeSource,
  Scenario,
  SituationId,
  Solution,
  TableFormat,
} from '../types/strategy'
import { getFailedCheck } from './dataStatus'
import { isHandId } from './hands'
import { getActions, isPlayable, scenarioKey } from './scenario'

const SOURCES: readonly string[] = ['manual', 'imported', 'solver'] satisfies RangeSource['kind'][]
/** Versão 1: os dados de exemplo ainda existiam e o UTG+2 se chamava MP. */
const VERSIONS: readonly unknown[] = [1, 2]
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

function asNumber(value: unknown, path: string, min = -Infinity): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) fail(path, 'número inválido')
  return value
}

const asPosition = (value: unknown, path: string): PositionId =>
  asOneOf<PositionId>(value === 'MP' ? 'UTG+2' : value, Object.keys(POSITIONS), path)

export function parseScenario(value: unknown, path: string): Scenario {
  const raw = asObject(value, path)
  const { stack } = raw
  if (typeof stack !== 'number' || !Number.isFinite(stack) || stack <= 0) {
    fail(`${path}.stack`, 'esperado um número positivo')
  }
  const scenario: Scenario = {
    situation: asOneOf<SituationId>(raw.situation, Object.keys(SITUATIONS), `${path}.situation`),
    position: asPosition(raw.position, `${path}.position`),
    stack,
    ...(raw.versus === undefined
      ? {}
      : { versus: asPosition(raw.versus, `${path}.versus`) }),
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

/** Valores por ação, como EV ou tamanho. */
function parseValues(value: unknown, scenario: Scenario, path: string, min?: number): HandEv {
  const allowed: readonly string[] = getActions(scenario)
  return Object.fromEntries(
    Object.entries(asObject(value, path)).map(([action, amount]) => {
      if (!allowed.includes(action)) fail(path, `ação inválida (${action})`)
      return [action, asNumber(amount, `${path}.${action}`, min)]
    }),
  )
}

function parseReach(value: unknown, path: string): number {
  const reach = asNumber(value, path, 0)
  if (reach === 0 || reach > 1) fail(path, 'esperado um valor acima de 0, até 1')
  return reach
}

function asHand(id: unknown, path: string): HandId {
  if (typeof id !== 'string' || !isHandId(id)) fail(path, `mão inválida (${String(id)})`)
  return id
}

function parseRange(value: unknown, path: string): Range {
  const raw = asObject(value, path)
  const scenario = parseScenario(raw.scenario, `${path}.scenario`)
  if (SITUATIONS[scenario.situation].highlights) {
    fail(`${path}.scenario`, `${SITUATIONS[scenario.situation].label} é uma visão de outras situações e não guarda ranges`)
  }
  const mapHands = <T,>(field: unknown, name: string, parse: (item: unknown, itemPath: string) => T) =>
    Object.fromEntries(
      Object.entries(asObject(field, `${path}.${name}`)).map(([id, item]) => [
        asHand(id, `${path}.${name}`),
        parse(item, `${path}.${name}.${id}`),
      ]),
    ) as Partial<Record<HandId, T>>

  if (raw.unreached !== undefined && !Array.isArray(raw.unreached)) fail(`${path}.unreached`, 'esperada uma lista')
  return {
    scenario,
    hands: mapHands(raw.hands, 'hands', (item, itemPath) => parseStrategy(item, scenario, itemPath)),
    ...(raw.source === undefined ? {} : { source: parseSource(raw.source, `${path}.source`) }),
    ...(raw.unreached === undefined
      ? {}
      : { unreached: (raw.unreached as unknown[]).map((id) => asHand(id, `${path}.unreached`)) }),
    ...(raw.reach === undefined ? {} : { reach: mapHands(raw.reach, 'reach', parseReach) }),
    ...(raw.ev === undefined ? {} : { ev: mapHands(raw.ev, 'ev', (item, itemPath) => parseValues(item, scenario, itemPath)) }),
    ...(raw.sizes === undefined ? {} : { sizes: parseValues(raw.sizes, scenario, `${path}.sizes`, 0) }),
  }
}

/** Toda a ficha é obrigatória, menos o que só um dado verificado precisa ter. */
function parseSolution(value: unknown, path: string): Solution {
  const raw = asObject(value, path)
  const ante = asObject(raw.ante, `${path}.ante`)
  const solvedAt = asText(raw.solvedAt, `${path}.solvedAt`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(solvedAt) || Number.isNaN(Date.parse(solvedAt))) fail(`${path}.solvedAt`, 'data inválida')
  if (typeof raw.exact !== 'boolean') fail(`${path}.exact`, 'esperado true ou false')
  const original = raw.original === undefined ? undefined : asObject(raw.original, `${path}.original`)
  const sha256 = original && asText(original.sha256, `${path}.original.sha256`)
  if (sha256 && !/^[0-9a-f]{64}$/.test(sha256)) fail(`${path}.original.sha256`, 'valor inválido')
  return {
    source: asText(raw.source, `${path}.source`),
    solver: asText(raw.solver, `${path}.solver`),
    game: asOneOf<Solution['game']>(raw.game, ['mtt', 'cash'], `${path}.game`),
    players: asNumber(raw.players, `${path}.players`, 2),
    stack: asNumber(raw.stack, `${path}.stack`, 1),
    ante: {
      type: asOneOf<Solution['ante']['type']>(ante.type, ['none', 'big-blind', 'per-player'], `${path}.ante.type`),
      amount: asNumber(ante.amount, `${path}.ante.amount`, 0),
    },
    raiseSizes: asText(raw.raiseSizes, `${path}.raiseSizes`),
    model: asOneOf<Solution['model']>(raw.model, ['chip-ev', 'icm'], `${path}.model`),
    solvedAt,
    license: asText(raw.license, `${path}.license`),
    exact: raw.exact,
    ...(raw.accuracy === undefined ? {} : { accuracy: asText(raw.accuracy, `${path}.accuracy`) }),
    ...(original && sha256 ? { original: { file: asText(original.file, `${path}.original.file`), sha256 } } : {}),
    checked: raw.checked === true,
  }
}

function parseSource(value: unknown, path = 'source'): RangeSource {
  const raw = asObject(value, path)
  const kind = asOneOf<RangeSource['kind']>(raw.kind, SOURCES, `${path}.kind`)
  const text = {
    label: asText(raw.label, `${path}.label`),
    ...(raw.note === undefined ? {} : { note: asText(raw.note, `${path}.note`) }),
  }
  return kind === 'solver'
    ? { ...text, kind, solution: parseSolution(raw.solution, `${path}.solution`) }
    : { ...text, kind }
}

const isDemo = (value: unknown): boolean =>
  typeof value === 'object' && value !== null && (value as { kind?: unknown }).kind === 'demo'

/**
 * Retira os antigos valores de fórmula que ninguém editou. O que o usuário criou
 * ou alterou tem origem própria e permanece.
 */
function withoutDemo(raw: Json): Json {
  const ranges = (raw.ranges as { source?: unknown }[]).filter((range) => !isDemo(range?.source ?? raw.source))
  return { ...raw, ranges, source: isDemo(raw.source) ? { kind: 'imported', label: 'Importado' } : raw.source }
}

/** Porta de entrada de todo JSON de ranges: embutido, salvo ou importado. */
export function parseRangeSet(value: unknown): RangeSet {
  const file = asObject(value, 'arquivo')
  if (!VERSIONS.includes(file.schemaVersion)) fail('schemaVersion', 'versão não suportada')
  if (!Array.isArray(file.ranges)) fail('ranges', 'esperada uma lista')
  const raw = withoutDemo(file)
  const ranges = (raw.ranges as unknown[]).map((range, index) => parseRange(range, `ranges[${index}]`))
  const format = asOneOf<TableFormat>(raw.format, FORMAT_ORDER, 'format')
  const { label, positions } = FORMATS[format]
  ranges.forEach(({ scenario: { position, versus } }, index) => {
    const missing = [position, versus].find((id) => id && !positions.includes(id))
    if (missing) fail(`ranges[${index}].scenario`, `${missing} não existe em ${label}`)
  })
  if (raw.updatedAt !== undefined && Number.isNaN(Date.parse(asText(raw.updatedAt, 'updatedAt')))) {
    fail('updatedAt', 'data inválida')
  }
  const keys = ranges.map((range) => scenarioKey(range.scenario))
  const repeated = keys.find((key, index) => keys.indexOf(key) !== index)
  if (repeated) fail('ranges', `cenário repetido (${repeated})`)
  const source = parseSource(raw.source)
  for (const range of ranges) {
    const failed = getFailedCheck(range, range.source ?? source, format)
    if (failed) fail(scenarioKey(range.scenario), `${failed.label}: ${failed.detail}`)
  }
  return {
    schemaVersion: 2,
    id: asText(raw.id, 'id'),
    name: asText(raw.name, 'name'),
    format,
    source,
    ...(raw.updatedAt === undefined ? {} : { updatedAt: raw.updatedAt as string }),
    ranges,
  }
}
