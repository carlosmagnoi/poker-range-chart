import { describe, expect, it } from 'vitest'
import { testSet } from '../test/fixtures'
import { parseRangeSet, parseStrategy } from './rangeSchema'
import { getActionsInRange, getShares } from './strategy'

const RFI = { situation: 'rfi', position: 'BTN', stack: 100 } as const

describe('validação de ranges', () => {
  it('converte o antigo MP em UTG+2', () => {
    const range = { scenario: { situation: 'facing-raise', position: 'LJ', versus: 'MP', stack: 50 }, hands: {} }
    const set = parseRangeSet({ ...testSet, schemaVersion: 1, format: 'mtt-9max', ranges: [range] })
    expect(set.ranges[0].scenario.versus).toBe('UTG+2')
    expect(set.schemaVersion).toBe(2)
  })

  it('exige soma de 100%', () => {
    expect(parseStrategy({ raise: 80, fold: 20 }, RFI, 'AKs')).toEqual({ raise: 80, fold: 20 })
    expect(() => parseStrategy({ raise: 80 }, RFI, 'AKs')).toThrow('somam 80%')
    expect(() => parseStrategy({}, RFI, 'AKs')).toThrow('somam 0%')
    expect(() => parseStrategy({ raise: 120, fold: -20 }, RFI, 'AKs')).toThrow('frequência inválida')
  })

  it('rejeita ações que não existem na situação', () => {
    expect(() => parseStrategy({ call: 100 }, RFI, 'AKs')).toThrow('Call não é possível em RFI')
    expect(() => parseStrategy({ toString: 100 }, RFI, 'AKs')).toThrow('ação desconhecida')
  })

  it('rejeita cenários impossíveis e ranges salvos em uma situação que é só visão', () => {
    const [range] = testSet.ranges
    const withScenario = (scenario: object) => ({ ...testSet, ranges: [{ ...range, scenario }] })
    expect(() => parseRangeSet(withScenario({ ...RFI, position: 'BB' }))).toThrow('combinação impossível')
    expect(() => parseRangeSet(withScenario({ ...RFI, versus: 'CO' }))).toThrow('combinação impossível')
    expect(() => parseRangeSet(withScenario({ ...RFI, situation: '3bet', versus: 'CO' }))).toThrow('não guarda ranges')
  })

  it('rejeita mão inválida e cenário repetido', () => {
    const [range] = testSet.ranges
    expect(() => parseRangeSet({ ...testSet, ranges: [range, range] })).toThrow('cenário repetido')
    const invalid = { ...range, hands: { KAs: { raise: 100 } } }
    expect(() => parseRangeSet({ ...testSet, ranges: [invalid] })).toThrow('mão inválida (KAs)')
  })
})

describe('estratégia', () => {
  it('ordena as ações e ignora as zeradas', () => {
    expect(getShares({ fold: 20, raise: 80, limp: 0 })).toEqual([
      { action: 'raise', frequency: 80 },
      { action: 'fold', frequency: 20 },
    ])
  })

  it('lista na legenda só as ações usadas', () => {
    const scenario = { situation: 'rfi', position: 'BTN', stack: 50 } as const
    expect(getActionsInRange({ scenario, hands: { AA: { raise: 100, limp: 0 }, '32o': { fold: 100 } } })).toEqual([
      'raise',
      'fold',
    ])
  })
})
