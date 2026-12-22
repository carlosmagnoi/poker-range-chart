import type { HandId } from '../../types/hand'
import { isHandId, MATRIX } from '../hands'
import { findRepeatedKey } from '../repeatedKey'
import type { SolverAction, SolverHand, SolverNode, SolverTree } from './tree'

/**
 * Único lugar que conhece o arquivo exportado pelo HRC em "Export Strategies".
 *
 * PROVISÓRIO: a estrutura abaixo ainda não foi conferida com um arquivo real.
 * Por isso a leitura é estrita (qualquer diferença interrompe, nada é presumido)
 * e o que ela produz não recebe o selo de verificado. Depois de comparar um
 * arquivo real com a tela do HRC, ajuste o que for preciso e mude a constante.
 *
 *   settings.json      handdata.stacks, handdata.blinds, eqmodel.id
 *   nodes/<n>.json     player, street, actions[type, amount, node], hands[mão: weight, played, evs]
 */
export const HRC_FORMAT_CONFIRMED = false

export interface HrcFiles {
  names: readonly string[]
  readText: (name: string) => Promise<string>
}

export interface HrcExport {
  tree: SolverTree
  /** Modelo declarado no arquivo, como o HRC o escreve. */
  model?: string
  bigBlind: number
}

type Json = Record<string, unknown>

/** O arquivo não tem a estrutura esperada. */
export class HrcFormatError extends Error {}

const TYPES: Record<string, SolverAction['type']> = { F: 'fold', C: 'call', R: 'raise' }

const fail = (where: string, message: string): never => {
  throw new HrcFormatError(`${where}: ${message}`)
}

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

const asObject = (value: unknown, where: string): Json => (isObject(value) ? value : fail(where, 'esperado um objeto'))
const asNumber = (value: unknown, where: string): number => (isNumber(value) ? value : fail(where, 'esperado um número'))
const asNumbers = (value: unknown, where: string): number[] =>
  Array.isArray(value) && value.every(isNumber) ? value : fail(where, 'esperada uma lista de números')

async function readJson(files: HrcFiles, name: string): Promise<Json> {
  if (!files.names.includes(name)) fail(name, 'não está no arquivo')
  const text = await files.readText(name)
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    fail(name, 'não é um JSON válido')
  }
  const repeated = findRepeatedKey(text)
  if (repeated !== undefined) fail(name, `"${repeated}" aparece mais de uma vez`)
  return asObject(json, name)
}

function parseHands(value: unknown, actions: number, where: string): Map<HandId, SolverHand> {
  const hands = new Map<HandId, SolverHand>()
  for (const [id, raw] of Object.entries(asObject(value, where))) {
    const path = `${where}.${id}`
    if (!isHandId(id)) return fail(path, 'mão desconhecida')
    const hand = asObject(raw, path)
    const reach = asNumber(hand.weight, `${path}.weight`)
    if (reach < 0 || reach > 1) fail(`${path}.weight`, 'esperado um valor de 0 a 1')
    const played = asNumbers(hand.played, `${path}.played`)
    const evs = hand.evs === undefined ? undefined : asNumbers(hand.evs, `${path}.evs`)
    if (played.length !== actions) fail(`${path}.played`, `esperados ${actions} valores, um por ação`)
    if (evs && evs.length !== actions) fail(`${path}.evs`, `esperados ${actions} valores, um por ação`)
    if (played.some((share) => share < 0 || share > 1)) fail(`${path}.played`, 'esperados valores de 0 a 1')
    hands.set(id, { reach, played, ...(evs ? { evs } : {}) })
  }
  if (hands.size !== MATRIX.length) fail(where, `tem ${hands.size} mãos, e não ${MATRIX.length}`)
  return hands
}

function parseNode(raw: Json, where: string, bigBlind: number): SolverNode {
  if (asNumber(raw.street, `${where}.street`) !== 0) fail(where, 'não é uma decisão pré-flop')
  if (!Array.isArray(raw.actions) || raw.actions.length === 0) return fail(`${where}.actions`, 'esperada uma lista')
  const actions = raw.actions.map((item, index): SolverAction => {
    const path = `${where}.actions[${index}]`
    const action = asObject(item, path)
    const type = TYPES[String(action.type)] ?? fail(`${path}.type`, `ação desconhecida (${String(action.type)})`)
    const { node } = action
    if (node !== undefined && node !== null && !isNumber(node)) fail(`${path}.node`, 'esperado um número')
    return {
      type,
      amount: asNumber(action.amount, `${path}.amount`) / bigBlind,
      ...(isNumber(node) ? { next: String(node) } : {}),
    }
  })
  return {
    player: asNumber(raw.player, `${where}.player`),
    actions,
    hands: parseHands(raw.hands, actions.length, `${where}.hands`),
  }
}

export async function readHrcExport(files: HrcFiles): Promise<HrcExport> {
  const settings = await readJson(files, 'settings.json')
  const hand = asObject(settings.handdata, 'settings.json.handdata')
  const stacks = asNumbers(hand.stacks, 'settings.json.handdata.stacks')
  const blinds = asNumbers(hand.blinds, 'settings.json.handdata.blinds')
  if (stacks.length < 2) fail('settings.json.handdata.stacks', 'esperados ao menos dois jogadores')
  if (blinds.length < 2 || blinds.length > 3) fail('settings.json.handdata.blinds', 'esperados big blind, small blind e ante')
  const bigBlind = Math.max(blinds[0], blinds[1])
  if (bigBlind <= 0) fail('settings.json.handdata.blinds', 'big blind inválido')
  if (stacks.some((stack) => stack !== stacks[0])) {
    throw new Error('os jogadores têm stacks diferentes. O app organiza os ranges por uma profundidade única')
  }

  const eqmodel = isObject(settings.eqmodel) ? settings.eqmodel : undefined
  return {
    bigBlind,
    ...(typeof eqmodel?.id === 'string' ? { model: eqmodel.id } : {}),
    tree: {
      players: stacks.length,
      stack: stacks[0] / bigBlind,
      ante: (blinds[2] ?? 0) / bigBlind,
      root: '0',
      readNode: async (id) => {
        const name = `nodes/${id}.json`
        return parseNode(await readJson(files, name), name, bigBlind)
      },
    },
  }
}

/** Nomes de campos e tipos, sem valores: o bastante para adaptar a leitura a outro formato. */
export async function describeStructure({ names, readText }: HrcFiles): Promise<string> {
  const describe = (value: unknown, depth: number): unknown => {
    if (Array.isArray(value)) return value.length ? [`${value.length} itens`, describe(value[0], depth + 1)] : []
    if (!isObject(value)) return typeof value
    if (depth > 5) return 'objeto'
    const keys = Object.keys(value)
    const shown = Object.fromEntries(keys.slice(0, 25).map((key) => [key, describe(value[key], depth + 1)]))
    return keys.length > 25 ? { [keys[0]]: shown[keys[0]], outros: keys.length - 1 } : shown
  }
  const folders = [...new Set(names.map((name) => name.replace(/[^/]*$/, '')))]
  const samples = folders.slice(0, 6).flatMap((folder) =>
    names.filter((name) => name.startsWith(folder) && !name.slice(folder.length).includes('/') && name.endsWith('.json')).slice(0, 4),
  )
  const parts = await Promise.all(
    samples.map(async (name) => {
      try {
        return `${name}\n${JSON.stringify(describe(JSON.parse(await readText(name)), 0), null, 1)}`
      } catch {
        return `${name}\n(não foi possível ler)`
      }
    }),
  )
  return [`${names.length} arquivos: ${names.slice(0, 12).join(', ')}`, ...parts].join('\n\n')
}
