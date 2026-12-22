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

  it('lê o que a versão 2 salvou', () => {
    const range = {
      scenario: { situation: 'facing-raise', position: 'UTG+2', versus: 'UTG', stack: 20 },
      hands: { AA: { '3bet': 100 } },
      source: { kind: 'solver', label: 'Teste', solution: {} },
      ev: { AA: { '3bet': 1 } },
    }
    const set = parseRangeSet({ ...demoJson, schemaVersion: 2, format: 'mtt-9max', ranges: [range] })
    expect(set.schemaVersion).toBe(1)
    expect(set.ranges[0]).toEqual({
      scenario: { ...range.scenario, position: 'MP' },
      hands: range.hands,
      source: { kind: 'imported', label: 'Teste' },
    })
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
