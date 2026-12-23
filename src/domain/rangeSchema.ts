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
  Solution,
  SourceKind,
  TableFormat,
} from '../types/strategy'
import { getFailedCheck } from './dataStatus'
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

function asNumber(value: unknown, path: string, min: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) fail(path, 'número inválido')
  return value
}

/** O terceiro lugar da mesa de 9 se chamava MP. Arquivos e ranges antigos continuam válidos. */
function asPosition(value: unknown, path: string): PositionId {
  return asOneOf<PositionId>(value === 'MP' ? 'UTG+2' : value, Object.keys(POSITIONS), path)
}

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
    ...(raw.versus === undefined ? {} : { versus: asPosition(raw.versus, `${path}.versus`) }),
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

function parseSizes(value: unknown, scenario: Scenario, path: string): Range['sizes'] {
  const allowed: readonly string[] = getActions(scenario)
  return Object.fromEntries(
    Object.entries(asObject(value, path)).map(([action, amount]) => {
      if (!allowed.includes(action)) fail(path, `ação inválida (${action})`)
      return [action, asNumber(amount, `${path}.${action}`, 0)]
    }),
  )
}

/** Só faz sentido quando o jogador já agiu na mão. */
function parseUnreached(value: unknown, { situation, position }: Scenario, hands: Range['hands'], path: string): HandId[] {
  if (situation !== 'facing-3bet' && !(situation === 'sb-vs-bb' && position === 'SB')) {
    fail(path, 'nesta situação toda mão chega à decisão')
  }
  if (!Array.isArray(value)) fail(path, 'esperada uma lista')
  value.forEach((id, index) => {
    if (typeof id !== 'string' || !isHandId(id)) fail(path, `mão inválida (${String(id)})`)
    if (hands[id] || value.indexOf(id) !== index) fail(path, `mão repetida (${id})`)
  })
  return value as HandId[]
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
  return {
    scenario,
    hands,
    ...(raw.unreached === undefined
      ? {}
      : { unreached: parseUnreached(raw.unreached, scenario, hands, `${path}.unreached`) }),
    ...(raw.source === undefined ? {} : { source: parseSource(raw.source, `${path}.source`) }),
    ...(raw.sizes === undefined ? {} : { sizes: parseSizes(raw.sizes, scenario, `${path}.sizes`) }),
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
  // Fichas antigas traziam uma só profundidade, em "stack".
  const stacks = raw.stacks ?? [raw.stack]
  if (!Array.isArray(stacks) || stacks.length === 0) fail(`${path}.stacks`, 'esperada uma lista')
  const optional = (key: 'method' | 'simplified' | 'accuracy' | 'version') =>
    raw[key] === undefined ? {} : { [key]: asText(raw[key], `${path}.${key}`) }
  return {
    source: asText(raw.source, `${path}.source`),
    solver: asText(raw.solver, `${path}.solver`),
    ...optional('method'),
    ...optional('simplified'),
    game: asOneOf<Solution['game']>(raw.game, ['mtt', 'cash'], `${path}.game`),
    players: asNumber(raw.players, `${path}.players`, 2),
    stacks: stacks.map((stack) => asNumber(stack, `${path}.stacks`, 1)),
    ante: {
      type: asOneOf<Solution['ante']['type']>(ante.type, ['none', 'big-blind', 'per-player'], `${path}.ante.type`),
      amount: asNumber(ante.amount, `${path}.ante.amount`, 0),
    },
    ...(raw.open === undefined ? {} : { open: asNumber(raw.open, `${path}.open`, 1) }),
    raiseSizes: asText(raw.raiseSizes, `${path}.raiseSizes`),
    model: asOneOf<Solution['model']>(raw.model, ['chip-ev', 'icm'], `${path}.model`),
    ...optional('accuracy'),
    ...(raw.exploitability === undefined
      ? {}
      : { exploitability: asNumber(raw.exploitability, `${path}.exploitability`, 0) }),
    exact: raw.exact,
    solvedAt,
    license: asText(raw.license, `${path}.license`),
    ...(original && sha256 ? { original: { file: asText(original.file, `${path}.original.file`), sha256 } } : {}),
    checked: raw.checked === true,
    ...optional('version'),
  }
}

function parseSource(value: unknown, path = 'source'): RangeSource {
  const raw = asObject(value, path)
  const kind = asOneOf<SourceKind>(raw.kind, SOURCES, `${path}.kind`)
  const text = {
    label: asText(raw.label, `${path}.label`),
    ...(raw.note === undefined ? {} : { note: asText(raw.note, `${path}.note`) }),
  }
  return kind === 'solver'
    ? { ...text, kind, solution: parseSolution(raw.solution, `${path}.solution`) }
    : { ...text, kind }
}

/** Na versão 1, "solver" não tinha ficha. Sem ela a origem não se comprova, e o dado passa a importado. */
function fromVersion1(raw: Json): Json {
  const withSource = <T,>(item: T): T => {
    const source = (item as { source?: Json } | null)?.source
    return source?.kind === 'solver' ? { ...item, source: { ...source, kind: 'imported' } } : item
  }
  return { ...withSource(raw), ranges: (raw.ranges as unknown[]).map(withSource) }
}

/** Porta de entrada de todo JSON de ranges: embutido, salvo ou importado. */
export function parseRangeSet(value: unknown): RangeSet {
  const file = asObject(value, 'arquivo')
  if (file.schemaVersion !== 1 && file.schemaVersion !== 2) fail('schemaVersion', 'versão não suportada')
  if (!Array.isArray(file.ranges)) fail('ranges', 'esperada uma lista')
  const raw = file.schemaVersion === 1 ? fromVersion1(file) : file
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
