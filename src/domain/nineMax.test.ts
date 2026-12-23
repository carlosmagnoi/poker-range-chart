import { describe, expect, it } from 'vitest'
import { getOfficialSet } from '../services/gtoRepository'
import { findRange, getBuiltInSets } from '../services/rangeRepository'
import { requestSolution } from '../services/solutionService'
import type { PositionId, RangeSource } from '../types/strategy'
import { getDataStatus } from './dataStatus'
import { COMBOS_PER_KIND, MATRIX } from './hands'
import { importSet, serializeSet } from './library'
import { parseOfficialFile } from './officialSet'
import { getSpots } from './scenario'
import { getGame } from './solutionQuery'

const set = getBuiltInSets().find(({ id }) => id === 'mtt-9max-20bb-aproximado')!
const official = getGame(getOfficialSet())!
const open = (position: PositionId) => findRange(set, { situation: 'rfi', position, stack: 20 })!
const played = (position: PositionId) =>
  MATRIX.reduce((sum, { id, kind }) => sum + COMBOS_PER_KIND[kind] * (100 - (open(position).hands[id]?.fold ?? 0)), 0) / 1326

describe('MTT 9-Max a 20 BB, aproximado', () => {
  it('cobre as 169 mãos das oito posições que abrem, com raise de 2,2 BB', () => {
    const spots = getSpots({ situation: 'rfi', stack: 20 }, set)
    expect(spots).toHaveLength(8)
    expect(set.ranges).toHaveLength(8)
    for (const spot of spots) {
      const range = findRange(set, spot)!
      expect(Object.keys(range.hands)).toHaveLength(169)
      expect(range.sizes).toEqual({ raise: 2.2 })
      expect(range.hands.AA?.fold ?? 0).toBe(0)
    }
  })

  it('segue a lógica do jogo: quanto mais perto do botão, mais mãos', () => {
    const order = (['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN'] as const).map(played)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(order[0]).toBeLessThan(20)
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
    expect(requestSolution({ game: official, scenario }).status).toBe('unavailable')
    expect(requestSolution({ game: getGame(set)!, scenario }).status).toBe('available')
  })

  it('mantém a lista de simplificações ao exportar e importar', () => {
    const copy = importSet(JSON.parse(serializeSet(set)), [])
    expect(copy.source).toMatchObject({ solution: { simplified: expect.stringContaining('flop') } })
  })
})
