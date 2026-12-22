import { describe, expect, it } from 'vitest'
import { testSet } from '../test/fixtures'
import type { HandStrategy } from '../types/strategy'
import { formatNumber, formatPercent } from './format'
import { MATRIX } from './hands'
import { computeStats, toPercent, TOTAL_COMBOS } from './stats'

const all = (strategy: HandStrategy) => Object.fromEntries(MATRIX.map(({ id }) => [id, strategy]))

describe('estatísticas', () => {
  it('separa tipos de mão de combinações: par 6, suited 4, offsuit 12', () => {
    const { range, groups } = computeStats({ hands: { AA: { raise: 100 }, AKs: { raise: 100 }, AKo: { raise: 100 } } })
    expect(range).toEqual({ hands: 3, combos: 22, alwaysHands: 3 })
    expect(groups.map(({ kind, combos, totalHands, totalCombos }) => [kind, combos, totalHands, totalCombos])).toEqual([
      ['pair', 6, 13, 78],
      ['suited', 4, 78, 312],
      ['offsuit', 12, 78, 936],
    ])
  })

  it('pondera as combinações pela frequência', () => {
    const { range, actions, missing } = computeStats({ hands: { AKs: { raise: 80, limp: 10, fold: 10 }, '72o': { fold: 100 } } })
    expect(range.hands).toBe(1)
    expect(range.alwaysHands).toBe(0)
    expect(range.combos).toBeCloseTo(3.6)
    expect(actions.map(({ action, hands }) => [action, hands])).toEqual([['raise', 1], ['limp', 1], ['fold', 2]])
    expect(actions[0].combos).toBeCloseTo(3.2)
    expect(actions[2].combos).toBeCloseTo(12.4)
    expect(missing).toEqual({ hands: 167, combos: 1326 - 16 })
  })

  it('vai de 0% a 100% das 1.326 combinações', () => {
    expect(TOTAL_COMBOS).toBe(1326)
    expect(toPercent(computeStats({ hands: all({ raise: 100 }) }).range.combos, TOTAL_COMBOS)).toBe(100)
    expect(computeStats({ hands: all({ fold: 100 }) }).range).toEqual({ hands: 0, combos: 0, alwaysHands: 0 })
    expect(computeStats({ hands: {} }).missing).toEqual({ hands: 169, combos: 1326 })
  })

  it('em uma visão, conta só as ações destacadas', () => {
    const hands = { AA: { '3bet': 100 }, KK: { '3bet': 50, call: 50 }, QQ: { call: 100 } }
    expect(computeStats({ hands }).range.combos).toBe(18)
    expect(computeStats({ hands }, ['allin', '3bet']).range).toEqual({ hands: 2, combos: 9, alwaysHands: 1 })
  })

  it('fecha em 1.326 combinações em todos os ranges', () => {
    for (const { hands } of testSet.ranges) {
      const { actions, missing, groups, range } = computeStats({ hands })
      expect(actions.reduce((sum, { combos }) => sum + combos, missing.combos)).toBeCloseTo(1326)
      expect(groups.reduce((sum, { combos }) => sum + combos, 0)).toBeCloseTo(range.combos)
    }
  })

  it('conta só o que chega à situação, com o peso de cada mão', () => {
    const { total, range, missing, actions } = computeStats({
      hands: { AA: { '4bet': 100 }, AKs: { call: 50, fold: 50 } },
      reach: { AKs: 0.5 },
      unreached: MATRIX.map(({ id }) => id).filter((id) => id !== 'AA' && id !== 'AKs'),
    })
    expect(total).toBe(8)
    expect(range.combos).toBe(7)
    expect(missing).toEqual({ hands: 0, combos: 0 })
    expect(actions.reduce((sum, { combos }) => sum + combos, 0)).toBe(total)
  })

  it('formata em português', () => {
    expect(formatPercent(43.06)).toBe('43,1%')
    expect(formatNumber(1326)).toBe('1.326')
    expect(formatNumber(571.5)).toBe('571,5')
  })
})
