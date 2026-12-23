import { GTO_SPEC } from '../config/gto'
import type { Range, RangeSet } from '../types/strategy'
import { getDataStatus } from './dataStatus'
import { parseRangeSet } from './rangeSchema'
import { scenarioKey } from './scenario'

export interface IndexEntry {
  file: string
  /** Muda a cada publicação do arquivo e aparece na ficha dos dados. */
  version: string
  sha256: string
}

/** Lista das soluções publicadas em public/gto. */
export function parseIndex(value: unknown): IndexEntry[] {
  const { schemaVersion, files } = (value ?? {}) as { schemaVersion?: unknown; files?: unknown }
  if (schemaVersion !== 1 || !Array.isArray(files)) throw new Error('índice de soluções inválido')
  return files.map((entry: Partial<IndexEntry>) => {
    const { file, version, sha256 } = entry
    if (typeof file !== 'string' || !/^[\w.-]+\.json$/.test(file)) throw new Error('índice: nome de arquivo inválido')
    if (typeof version !== 'string' || !version) throw new Error(`índice: ${file} sem versão`)
    if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) throw new Error(`índice: ${file} sem SHA-256`)
    return { file, version, sha256 }
  })
}

/**
 * Lê uma solução oficial. Além da validação comum, exige os parâmetros do conjunto
 * e tudo o que torna o dado verificável.
 */
export function parseOfficialFile(value: unknown, version: string): Range[] {
  const set = parseRangeSet(value)
  return set.ranges.map((range) => {
    const fail = (message: string): never => {
      throw new Error(`${scenarioKey(range.scenario)}: ${message}`)
    }
    const source = range.source ?? set.source
    if (set.format !== GTO_SPEC.format) return fail(`formato ${set.format}, esperado ${GTO_SPEC.format}`)
    if (source.kind !== 'solver') return fail('a origem não é um solver')
    if (getDataStatus(range, source) !== 'verified') return fail('faltam método, precisão, arquivo original ou conferência')
    const { model, ante, open } = source.solution
    if (model !== GTO_SPEC.model) fail('o modelo não é Chip EV')
    if (ante.type !== 'big-blind' || ante.amount !== GTO_SPEC.ante) fail(`o ante não é de ${GTO_SPEC.ante} BB pago pelo BB`)
    if (open !== GTO_SPEC.open) fail(`o raise inicial da solução não é de ${GTO_SPEC.open} BB`)
    if (!GTO_SPEC.stacks.includes(range.scenario.stack)) fail('stack fora do conjunto')
    if (range.scenario.situation === 'rfi' && range.sizes?.raise !== GTO_SPEC.open) {
      fail(`o raise não é de ${GTO_SPEC.open} BB`)
    }
    return { ...range, source: { ...source, solution: { ...source.solution, version } } }
  })
}

export const buildOfficialSet = (ranges: Range[]): RangeSet => ({
  schemaVersion: 2,
  id: GTO_SPEC.id,
  name: 'GTO MTT 9-Max',
  format: GTO_SPEC.format,
  source: { kind: 'imported', label: ranges.length > 0 ? 'Soluções de solver' : 'Nenhuma solução publicada ainda' },
  ranges,
})
