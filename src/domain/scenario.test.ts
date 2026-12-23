import { describe, expect, it } from 'vitest'
import { SITUATION_ORDER, SITUATIONS } from '../config/situations'
import { STACK_DEPTHS } from '../config/stacks'
import { findRange, loadBuiltIn } from '../services/rangeRepository'
import type { Scenario } from '../types/strategy'
import {
  findScenarioWithData,
  getOpponents,
  getPositions,
  getStacks,
  getStoredScenario,
  isPlayable,
  normalizeScenario,
  scenarioKey,
} from './scenario'

/** Tudo o que os filtros permitem escolher. */
const ALL: Scenario[] = SITUATION_ORDER.flatMap((situation) =>
  getPositions(situation).flatMap((position) =>
    getStacks(situation).flatMap((stack) => {
      const opponents = getOpponents({ situation, position })
      return opponents.length
        ? opponents.map((versus) => ({ situation, position, stack, versus }))
        : [{ situation, position, stack }]
    }),
  ),
)

const demo = await loadBuiltIn('demo-mtt-6max')

describe('cenários', () => {
  it('lista todas as situações', () => {
    expect([...SITUATION_ORDER].sort()).toEqual(Object.keys(SITUATIONS).sort())
  })

  it('tem chave única para cada escolha, e nenhuma é alterada pela normalização', () => {
    expect(new Set(ALL.map(scenarioKey)).size).toBe(ALL.length)
    for (const scenario of ALL) {
      expect(isPlayable(scenario)).toBe(true)
      expect(normalizeScenario(scenario)).toEqual(scenario)
    }
  })

  it('sempre chega a um cenário válido ao trocar de situação', () => {
    for (const scenario of ALL) {
      for (const situation of SITUATION_ORDER) {
        const next = normalizeScenario({ ...scenario, situation })
        expect(isPlayable(next)).toBe(true)
        expect(getStacks(situation)).toContain(next.stack)
      }
    }
  })

  it('preserva o que ainda vale e corrige o resto', () => {
    expect(normalizeScenario({ situation: 'rfi', position: 'BB', stack: 30, versus: 'CO' })).toEqual({
      situation: 'rfi',
      position: 'SB',
      stack: 30,
    })
    expect(normalizeScenario({ situation: 'push-fold', position: 'CO', stack: 100 }).stack).toBe(20)
  })

  it('não repete o mesmo confronto contra raise em duas situações', () => {
    const facing = ALL.filter(({ situation }) => ['facing-raise', 'blind-defense', 'sb-vs-bb'].includes(situation))
    const spots = facing.map(({ position, versus, stack }) => `${position}/${versus}/${stack}`)
    expect(new Set(spots).size).toBe(spots.length)
  })

  it('resolve a visão de 3-bet no range que guarda os dados', () => {
    const view = { situation: '3bet', stack: 50 } as const
    expect(getStoredScenario({ ...view, position: 'BTN', versus: 'CO' }).situation).toBe('facing-raise')
    expect(getStoredScenario({ ...view, position: 'BB', versus: 'BTN' }).situation).toBe('blind-defense')
    expect(getStoredScenario({ ...view, position: 'BB', versus: 'SB' }).situation).toBe('sb-vs-bb')
    for (const scenario of ALL) expect(SITUATIONS[getStoredScenario(scenario).situation].highlights).toBeUndefined()
  })
})

describe('formato e stacks do conjunto', () => {
  const nineMax = { ...demo, format: 'mtt-9max' } as const

  it('oferece só as posições do formato', () => {
    expect(getPositions('rfi', demo)).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB'])
    expect(getPositions('rfi', nineMax)).toHaveLength(8)
    expect(getOpponents({ situation: 'facing-raise', position: 'HJ' }, demo)).toEqual(['UTG'])
    expect(getOpponents({ situation: 'facing-raise', position: 'HJ' }, nineMax)).toEqual(['UTG', 'UTG+1', 'UTG+2', 'LJ'])
    const lojack: Scenario = { situation: 'rfi', position: 'LJ', stack: 50 }
    expect(normalizeScenario(lojack, nineMax)).toEqual(lojack)
    expect(normalizeScenario(lojack, demo).position).toBe('SB')
  })

  it('oferece stacks que só existem nos ranges, apenas na situação deles', () => {
    const scenario: Scenario = { situation: 'blind-defense', position: 'BB', versus: 'BTN', stack: 75 }
    const set = { ...demo, ranges: [...demo.ranges, { scenario, hands: {} }] }
    expect(getStacks('blind-defense', set)).toEqual([100, 75, 50, 30, 20])
    expect(getStacks('3bet', set)).toContain(75)
    expect(getStacks('rfi', set)).not.toContain(75)
  })
})

describe('dados de exemplo', () => {
  const set = demo

  it('cobrem RFI em todas as posições e stacks, com ranges diferentes entre si', () => {
    const ranges = getPositions('rfi', set).flatMap((position) =>
      STACK_DEPTHS.map((stack) => findRange(set, { situation: 'rfi', position, stack })),
    )
    expect(ranges).not.toContain(undefined)
    expect(new Set(ranges.map((range) => JSON.stringify(range?.hands))).size).toBe(20)
  })

  it('têm ao menos um cenário em cada situação, menos nas de all-in', () => {
    for (const situation of SITUATION_ORDER) {
      if (situation === 'facing-allin' || situation === 'allin-overcall') continue
      const scenario = findScenarioWithData(set, situation)
      expect(scenario?.situation).toBe(situation)
      expect(findRange(set, scenario!)).toBeDefined()
    }
  })
})
