import { describe, expect, it } from 'vitest'
import { getGame, type GameConfig, solutionKey } from '../domain/solutionQuery'
import type { Scenario } from '../types/strategy'
import { getOfficialSet } from './gtoRepository'
import { getDefaultSet } from './rangeRepository'
import { requestSolution } from './solutionService'

const pushFold = getDefaultSet()
const game = getGame(pushFold)!
const scenario: Scenario = { situation: 'push-fold', position: 'BTN', stack: 10 }

describe('pedido de solução por parâmetros', () => {
  it('encontra cada solução calculada, com as mesmas frequências do conjunto', () => {
    const keys = pushFold.ranges.map((range) => {
      const answer = requestSolution(pushFold, { game, scenario: range.scenario })
      expect(answer).toMatchObject({ status: 'available', range, source: { kind: 'solver' } })
      return answer.key
    })
    expect(new Set(keys).size).toBe(48)
  })

  it.each<[string, Partial<GameConfig>]>([
    ['modalidade', { game: 'cash' }],
    ['jogadores', { players: 9 }],
    ['modelo', { model: 'icm' }],
    ['tipo de ante', { ante: { type: 'per-player', amount: 1 } }],
    ['valor do ante', { ante: { type: 'big-blind', amount: 1.5 } }],
    ['sem ante', { ante: { type: 'none', amount: 0 } }],
    ['raise', { open: 2.2 }],
  ])('não aproxima quando muda: %s', (_, change) => {
    const query = { game: { ...game, ...change }, scenario }
    expect(solutionKey(query)).not.toBe(solutionKey({ game, scenario }))
    expect(requestSolution(pushFold, query).status).toBe('unavailable')
  })

  it('não aproxima o stack nem inventa dados para o 9-Max', () => {
    expect(requestSolution(pushFold, { game, scenario: { ...scenario, stack: 11 } }).status).toBe('unavailable')
    const official = getGame(getOfficialSet())!
    const answer = requestSolution(getOfficialSet(), { game: official, scenario: { situation: 'rfi', position: 'BTN', stack: 20 } })
    expect(answer).toEqual({
      status: 'unavailable',
      key: 'mtt/9p/chip-ev/big-blind-1/open-2.2/rfi/BTN/20bb',
      loadFailed: false,
    })
  })
})
