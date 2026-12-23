import { MAX_EXPLOITABILITY } from '../config/gto'
import { FORMATS } from '../config/formats'
import type { HandId } from '../types/hand'
import type { Range, RangeSet, RangeSource, TableFormat } from '../types/strategy'
import { COMBOS_PER_KIND, getCell, MATRIX } from './hands'

/** Confiança nos dados exibidos. Calculada aqui, nunca declarada pelo arquivo. */
export type DataStatus = 'verified' | 'approximate' | 'imported' | 'personal' | 'demo' | 'unavailable'

export function getDataStatus(range: Pick<Range, 'hands'> | undefined, source: RangeSource): DataStatus {
  if (!range || Object.keys(range.hands).length === 0) return 'unavailable'
  if (source.kind === 'manual') return 'personal'
  if (source.kind !== 'solver') return source.kind
  const { checked, exact, method, simplified, accuracy, original, exploitability = 0 } = source.solution
  if (simplified) return 'approximate'
  return exploitability <= MAX_EXPLOITABILITY && checked && exact && method && accuracy && original ? 'verified' : 'approximate'
}

/** Do menos ao mais confiável. */
const CONFIDENCE = ['demo', 'imported', 'personal', 'approximate', 'verified'] as const

/** Selo de um conjunto: o do seu range menos confiável. */
export function getSetStatus({ ranges, source }: RangeSet): DataStatus {
  const found = new Set(ranges.map((range) => getDataStatus(range, range.source ?? source)))
  return CONFIDENCE.find((status) => found.has(status)) ?? 'unavailable'
}

export interface Check {
  label: string
  ok: boolean
  detail: string
}

const TOLERANCE = 0.01
const countCombos = (hands: readonly HandId[]) =>
  hands.reduce((sum, hand) => sum + COMBOS_PER_KIND[getCell(hand).kind], 0)

/** Verificações de integridade de um range, na ordem em que aparecem na interface. */
export function checkRange({ scenario, hands, unreached = [] }: Range, source: RangeSource, format: TableFormat): Check[] {
  // Uma mão que não chega à decisão conta como representada, porque o arquivo a declara.
  const present = [...(Object.keys(hands) as HandId[]), ...unreached]
  const missing = MATRIX.length - present.length
  const total = countCombos(MATRIX.map(({ id }) => id))
  const wrongSum = Object.entries(hands).find(
    ([, strategy]) => Math.abs(Object.values(strategy).reduce((sum, value) => sum + value, 0) - 100) > TOLERANCE,
  )
  const checks: Check[] = [
    { label: 'Frequências somam 100%', ok: !wrongSum, detail: wrongSum ? `erro em ${wrongSum[0]}` : 'todas as mãos' },
    { label: '169 mãos representadas', ok: missing === 0, detail: missing ? `faltam ${missing}` : unreached.length ? `${unreached.length} não chegam a esta decisão` : 'completo' },
    {
      label: 'Combinações',
      ok: countCombos(present) === total,
      detail: `${countCombos(present).toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')}`,
    },
  ]
  if (source.kind !== 'solver') return checks

  const { stacks, players, game } = source.solution
  const seats = FORMATS[format].positions.length
  return [
    ...checks,
    {
      label: 'Stack corresponde à solução',
      ok: stacks.includes(scenario.stack),
      detail: `solução em ${stacks.join(', ')} BB, range em ${scenario.stack} BB`,
    },
    {
      label: 'Mesa corresponde à solução',
      ok: players === seats,
      detail: `solução para ${players} jogadores, conjunto para ${seats}`,
    },
    {
      label: 'Modalidade corresponde à solução',
      ok: game === 'mtt' || !format.startsWith('mtt'),
      detail: game === 'mtt' ? 'torneio' : 'solução de cash game',
    },
  ]
}

/** Dados de solver só entram se passarem em tudo. Um range pessoal pode estar incompleto. */
export const getFailedCheck = (range: Range, source: RangeSource, format: TableFormat): Check | undefined =>
  source.kind === 'solver' ? checkRange(range, source, format).find(({ ok }) => !ok) : undefined
