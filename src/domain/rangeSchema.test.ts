import { describe, expect, it } from 'vitest'
import demoJson from '../data/demo/demo-range-set.json'
import { parseRangeSet, parseStrategy } from './rangeSchema'
import { getActionsInRange, getShares } from './strategy'

const RFI = { situation: 'rfi', position: 'BTN', stack: 100 } as const

describe('validação de ranges', () => {
  it('aceita os dados de exemplo, completos e identificados como tal', () => {
    const set = parseRangeSet(demoJson)
    expect(set.source.kind).toBe('demo')
    for (const range of set.ranges) expect(Object.keys(range.hands)).toHaveLength(169)
  })

  it('lê o que as versões anteriores salvaram', () => {
    const range = { scenario: { situation: 'facing-raise', position: 'LJ', versus: 'MP', stack: 20 }, hands: {} }
    const source = { kind: 'solver', label: 'Calculado' }
    const set = parseRangeSet({ ...demoJson, format: 'mtt-9max', ranges: [{ ...range, source }] })
    expect(set.schemaVersion).toBe(2)
    expect(set.ranges[0].scenario.versus).toBe('UTG+2')
    expect(set.ranges[0].source).toEqual({ kind: 'imported', label: 'Calculado' })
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
    const [range] = demoJson.ranges
    const withScenario = (scenario: object) => ({ ...demoJson, ranges: [{ ...range, scenario }] })
    expect(() => parseRangeSet(withScenario({ ...RFI, position: 'BB' }))).toThrow('combinação impossível')
    expect(() => parseRangeSet(withScenario({ ...RFI, versus: 'CO' }))).toThrow('combinação impossível')
    expect(() => parseRangeSet(withScenario({ ...RFI, situation: '3bet', versus: 'CO' }))).toThrow('não guarda ranges')
  })

  it('aceita mãos que não chegam à decisão só onde o jogador já agiu', () => {
    const scenario = { situation: 'facing-3bet', position: 'CO', versus: 'BTN', stack: 100 }
    const parse = (range: object) =>
      parseRangeSet({ ...demoJson, ranges: [{ scenario, hands: { AA: { call: 100 } }, ...range }] }).ranges[0]
    expect(parse({ unreached: ['72o'] }).unreached).toEqual(['72o'])
    expect(() => parse({ unreached: ['72x'] })).toThrow('mão inválida')
    expect(() => parse({ unreached: ['AA'] })).toThrow('mão repetida')
    expect(() => parse({ unreached: ['72o', '72o'] })).toThrow('mão repetida')
    expect(() => parse({ scenario: RFI, hands: {}, unreached: ['72o'] })).toThrow('toda mão chega')
  })

  it('rejeita mão inválida e cenário repetido', () => {
    const [range] = demoJson.ranges
    expect(() => parseRangeSet({ ...demoJson, ranges: [range, range] })).toThrow('cenário repetido')
    const invalid = { ...range, hands: { KAs: { raise: 100 } } }
    expect(() => parseRangeSet({ ...demoJson, ranges: [invalid] })).toThrow('mão inválida (KAs)')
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
