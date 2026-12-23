import { describe, expect, it } from 'vitest'
import type { ActionId, HandStrategy, Scenario } from '../types/strategy'
import { loadBuiltIn } from '../services/rangeRepository'
import { applyStrategy, EMPTY_CONTENT, getCommonStrategy, getCopySpots, getMissingHands, isCompatible, setFrequency } from './editing'

const demo = await loadBuiltIn('demo-mtt-6max')

const RFI: ActionId[] = ['allin', 'raise', 'limp', 'fold']
const sum = (strategy: HandStrategy) => Object.values(strategy).reduce((total, value) => total + value, 0)

describe('frequências', () => {
  it('tira do fold primeiro e depois das ações mais passivas', () => {
    const start = setFrequency({ fold: 100 }, 'raise', 50, RFI)
    expect(start).toMatchObject({ raise: 50, fold: 50 })
    const mixed = setFrequency(start, 'limp', 30, RFI)
    expect(mixed).toMatchObject({ raise: 50, limp: 30, fold: 20 })
    expect(setFrequency(mixed, 'raise', 90, RFI)).toMatchObject({ raise: 90, limp: 10, fold: 0 })
  })

  it('devolve ao fold o que sobra e, ao reduzir o fold, à ação mais frequente', () => {
    expect(setFrequency({ raise: 100 }, 'raise', 40, RFI)).toMatchObject({ raise: 40, fold: 60 })
    expect(setFrequency({ raise: 20, limp: 40, fold: 40 }, 'fold', 10, RFI)).toMatchObject({ raise: 20, limp: 70, fold: 10 })
  })

  it('soma 100% para qualquer sequência, inclusive com valores inválidos', () => {
    let strategy: HandStrategy = { fold: 100 }
    const values = [33.33, 120, -5, Number.NaN, 0, 66.67, 12.5, 100]
    for (let i = 0; i < 200; i++) {
      strategy = setFrequency(strategy, RFI[(i * 7) % 4], values[(i * 5) % 8], RFI)
      expect(sum(strategy)).toBeCloseTo(100, 5)
      expect(Math.min(...Object.values(strategy))).toBeGreaterThanOrEqual(0)
    }
  })
})

describe('edição de mãos', () => {
  const content = applyStrategy(EMPTY_CONTENT, ['AA', 'KK'], { raise: 100, fold: 0 })

  it('aplica a várias mãos, sem guardar ações zeradas', () => {
    expect(content.hands).toEqual({ AA: { raise: 100 }, KK: { raise: 100 } })
    expect(getMissingHands(content)).toHaveLength(167)
    expect(getCommonStrategy(content, ['AA', 'KK'])).toEqual({ raise: 100 })
    expect(getCommonStrategy(content, ['AA', 'QQ'])).toBeUndefined()
  })

  it('não cria alteração quando nada muda, e apagar tudo volta ao vazio', () => {
    expect(applyStrategy(content, ['AA'], { raise: 100 })).toBe(content)
    expect(applyStrategy(content, ['AA', 'KK'], null)).toBe(EMPTY_CONTENT)
  })

  it('só copia para cenários que aceitam as ações usadas', () => {
    const base: Scenario = { situation: 'sb-vs-bb', position: 'BB', stack: 50, versus: 'SB' }
    const threeBet = applyStrategy(EMPTY_CONTENT, ['AA'], { '3bet': 100 })
    expect(isCompatible(threeBet, { ...base, position: 'SB', versus: 'BB' })).toBe(false)
    expect(getCopySpots(base, threeBet).map(({ position }) => position)).toEqual(['BB'])
    expect(getCopySpots({ situation: 'rfi', position: 'CO', stack: 50 }, content, demo)).toHaveLength(5)
  })
})
