import { FORMATS } from '../config/formats'
import type { HandId } from '../types/hand'
import type { Range, RangeSource, TableFormat } from '../types/strategy'
import { COMBOS_PER_KIND, getCell, MATRIX } from './hands'

/** Confiança nos dados exibidos. Calculada aqui, nunca declarada pelo arquivo. */
export type DataStatus = 'verified' | 'approximate' | 'personal' | 'unavailable'

export function getDataStatus(range: Range | undefined, source: RangeSource): DataStatus {
  if (!range || Object.keys(range.hands).length === 0) return 'unavailable'
  if (source.kind !== 'solver') return 'personal'
  const { checked, exact, accuracy, original } = source.solution
  return checked && exact && accuracy && original ? 'verified' : 'approximate'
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
  const listed = [...(Object.keys(hands) as HandId[]), ...unreached]
  const present = new Set(listed)
  const missing = MATRIX.length - present.size
  const repeated = listed.length - present.size
  const wrongSum = Object.entries(hands).find(
    ([, strategy]) => Math.abs(Object.values(strategy).reduce((sum, value) => sum + value, 0) - 100) > TOLERANCE,
  )
  const checks: Check[] = [
    { label: 'Frequências somam 100%', ok: !wrongSum, detail: wrongSum ? `erro em ${wrongSum[0]}` : 'todas as mãos' },
    {
      label: '169 mãos representadas',
      ok: missing === 0 && repeated === 0,
      detail: repeated ? `${repeated} em duplicidade` : missing ? `faltam ${missing}` : 'completo',
    },
    ...(['pair', 'suited', 'offsuit'] as const).map((kind) => {
      const count = countCombos([...present].filter((hand) => getCell(hand).kind === kind))
      const expected = countCombos(MATRIX.filter((cell) => cell.kind === kind).map(({ id }) => id))
      const name = { pair: 'Pares', suited: 'Suited', offsuit: 'Offsuit' }[kind]
      return {
        label: `${name}: ${COMBOS_PER_KIND[kind]} combinações por mão`,
        ok: count === expected,
        detail: `${count} de ${expected}`,
      }
    }),
  ]
  if (source.kind !== 'solver') return checks

  const { stack, players, game } = source.solution
  const table = FORMATS[format]
  return [
    ...checks,
    {
      label: 'Profundidade corresponde à solução',
      ok: stack === scenario.stack,
      detail: `solução em ${stack} BB, range em ${scenario.stack} BB`,
    },
    {
      label: 'Mesa e posições correspondem à solução',
      ok: players === table.positions.length,
      detail: `solução para ${players} jogadores, conjunto para ${table.positions.length}`,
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
