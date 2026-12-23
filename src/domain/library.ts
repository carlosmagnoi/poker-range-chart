import type { RangeSet, RangeSource, TableFormat } from '../types/strategy'
import { CREATED } from './editing'
import { parseRangeSet } from './rangeSchema'

/** randomUUID só existe em páginas seguras (https ou localhost). */
const createId = (): string =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

const normalize = (name: string) => name.trim().toLocaleLowerCase('pt-BR')

export const isNameTaken = (name: string, taken: readonly string[]): boolean =>
  taken.some((other) => normalize(other) === normalize(name))

/** Acrescenta (2), (3)... quando o nome já existe. */
export function getFreeName(name: string, taken: readonly string[]): string {
  if (!isNameTaken(name, taken)) return name
  const stem = name.replace(/ \(\d+\)$/, '')
  let number = 2
  while (isNameTaken(`${stem} (${number})`, taken)) number++
  return `${stem} (${number})`
}

export const createSet = (name: string, format: TableFormat): RangeSet => ({
  schemaVersion: 2,
  id: createId(),
  name: name.trim(),
  format,
  source: CREATED,
  ranges: [],
})

/** Cópia independente. Cada range leva sua origem, então um exemplo copiado continua exemplo. */
export function duplicateSet(set: RangeSet, taken: readonly string[]): RangeSet {
  return {
    ...createSet(getFreeName(`${set.name.replace(/ \(exemplo\)$/, '')} (cópia)`, taken), set.format),
    ranges: set.ranges.map((range) => ({ ...range, source: range.source ?? set.source })),
  }
}

/** Um conjunto do usuário pode conter ranges copiados do exemplo e ainda não editados. */
export const hasDemoRanges = ({ ranges, source }: RangeSet): boolean =>
  ranges.some((range) => (range.source ?? source).kind === 'demo')

/** Um arquivo não comprova "criado por você" nem "conferido": a origem passa a ser a declarada nele. */
function asImported(source: RangeSource): RangeSource {
  if (source.kind === 'solver') return { ...source, solution: { ...source.solution, checked: false } }
  if (source.kind !== 'manual') return source
  return {
    kind: 'imported',
    label: 'Importado',
    note: `Origem no arquivo: ${source.label}.${source.note ? ` ${source.note}` : ''}`,
  }
}

/** Valida o arquivo e o transforma em um conjunto novo, sem substituir nenhum existente. */
export function importSet(json: unknown, taken: readonly string[]): RangeSet {
  const set = parseRangeSet(json)
  return {
    ...set,
    id: createId(),
    name: getFreeName(set.name, taken),
    source: asImported(set.source),
    ranges: set.ranges.map((range) => (range.source ? { ...range, source: asImported(range.source) } : range)),
  }
}

/** Um range por linha: legível e fácil de comparar. */
export function serializeSet({ ranges, ...meta }: RangeSet): string {
  const head = JSON.stringify(meta, null, 2).replace(/\n}$/, '')
  const lines = ranges.map((range) => `    ${JSON.stringify(range)}`).join(',\n')
  return `${head},\n  "ranges": [${lines && `\n${lines}\n  `}]\n}\n`
}

export function getFileName(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `${slug || 'ranges'}.json`
}
