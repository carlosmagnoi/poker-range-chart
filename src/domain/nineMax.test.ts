import { describe, expect, it } from 'vitest'
import { getOfficialSet } from '../services/gtoRepository'
import { findRange, loadBuiltIn } from '../services/rangeRepository'
import { requestSolution } from '../services/solutionService'
import type { HandId } from '../types/hand'
import type { PositionId, Range, RangeSource } from '../types/strategy'
import { getDataStatus } from './dataStatus'
import { COMBOS_PER_KIND, MATRIX } from './hands'
import { importSet, serializeSet } from './library'
import { parseOfficialFile } from './officialSet'
import { getSpots, scenarioKey } from './scenario'
import { getGame } from './solutionQuery'

const official = getGame(getOfficialSet())!
const played = ({ hands }: Range) =>
  MATRIX.reduce((sum, { id, kind }) => sum + COMBOS_PER_KIND[kind] * (100 - (hands[id]?.fold ?? 0)), 0) / 1326

/** A 20 BB o único reraise é o all-in. A 30 BB há também um 3-bet de 6 BB. */
const SETS = [
  { stack: 20, set: await loadBuiltIn('mtt-9max-20bb-aproximado'), answers: 35, threeBet: undefined },
  { stack: 30, set: await loadBuiltIn('mtt-9max-30bb-aproximado'), answers: 9, threeBet: 6 },
] as const

describe.each(SETS)('MTT 9-Max a $stack BB, aproximado', ({ stack, set, answers: count, threeBet }) => {
  const open = (position: PositionId) => findRange(set, { situation: 'rfi', position, stack })!

  it('cobre as 169 mãos em cada cenário publicado, e todas as posições que abrem', () => {
    const spots = getSpots({ situation: 'rfi', stack }, set)
    expect(spots).toHaveLength(8)
    for (const spot of spots) expect(findRange(set, spot)?.sizes).toEqual({ raise: 2.2 })
    for (const range of set.ranges) {
      expect(Object.keys(range.hands).length + (range.unreached?.length ?? 0)).toBe(169)
      expect(range.hands.AA?.fold ?? 0, scenarioKey(range.scenario)).toBe(0)
    }
  })

  it('segue a lógica do jogo: quanto mais perto do botão, mais mãos', () => {
    const order = (['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN'] as const).map((id) => played(open(id)))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(order[0]).toBeLessThan(20)
  })

  it('publica a defesa do BB contra o raise de cada posição', () => {
    const versus = (['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN'] as const).map((id) =>
      played(findRange(set, { situation: 'blind-defense', position: 'BB', stack, versus: id })!),
    )
    const all = [...versus, played(findRange(set, { situation: 'sb-vs-bb', position: 'BB', stack, versus: 'SB' })!)]
    // Quanto mais larga a abertura, mais o BB defende.
    expect(all).toEqual([...all].sort((a, b) => a - b))
  })

  it('só responde a um reraise com as mãos que abre', () => {
    const answers = set.ranges.filter(({ scenario }) => scenario.situation === 'facing-3bet')
    expect(answers).toHaveLength(count)
    for (const { scenario, hands, unreached = [] } of answers) {
      const opening = open(scenario.position).hands
      for (const id of unreached) expect(opening[id]?.raise ?? 0, id).toBeLessThan(1)
      for (const id of Object.keys(hands) as HandId[]) expect(opening[id]?.raise, id).toBeGreaterThanOrEqual(1)
    }
    const copy = importSet(JSON.parse(serializeSet(set)), [])
    expect(copy.ranges.filter((range) => range.unreached)).toHaveLength(count)
  })

  it('contra um raise há fold: ninguém realiza toda a equity de uma mão ruim', () => {
    const answers = set.ranges.filter(({ scenario }) => scenario.situation !== 'rfi')
    expect(answers.length).toBeGreaterThan(0)
    for (const range of answers) {
      if (!range.unreached?.includes('72o')) expect(range.hands['72o']?.fold).toBeGreaterThan(99)
    }
  })

  it('informa o tamanho do reraise quando ele não é o all-in', () => {
    const answers = set.ranges.filter(({ scenario }) =>
      ['facing-raise', 'blind-defense', 'sb-vs-bb'].includes(scenario.situation),
    )
    for (const { hands, sizes } of answers) {
      expect(sizes?.['3bet']).toBe(threeBet)
      expect(Object.values(hands).some((mix) => mix['3bet'])).toBe(threeBet !== undefined)
    }
  })

  it('nunca passa de aproximado, mesmo com a ficha completa', () => {
    expect(set.source).toMatchObject({ kind: 'solver', solution: { checked: true, exact: true } })
    for (const range of set.ranges) expect(getDataStatus(range, set.source)).toBe('approximate')
    const { solution } = set.source as Extract<RangeSource, { kind: 'solver' }>
    const complete = { ...set.source, solution: { ...solution, simplified: undefined } } as RangeSource
    expect(getDataStatus(set.ranges[0], complete)).toBe('verified')
  })

  it('não entra no conjunto GTO nem responde por ele', () => {
    expect(() => parseOfficialFile(set, '1')).toThrow()
    const scenario = open('BTN').scenario
    expect(requestSolution(set, { game: official, scenario }).status).toBe('unavailable')
    expect(requestSolution(set, { game: getGame(set)!, scenario }).status).toBe('available')
  })

  it('mantém a lista de simplificações ao exportar e importar', () => {
    const copy = importSet(JSON.parse(serializeSet(set)), [])
    expect(copy.source).toMatchObject({ solution: { simplified: expect.stringContaining('flop') } })
  })
})
