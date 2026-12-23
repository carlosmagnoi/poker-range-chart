import { describe, expect, it } from 'vitest'
import { findRange, getDefaultSet, loadBuiltIn } from '../services/rangeRepository'
import type { Scenario } from '../types/strategy'
import { getDataStatus } from './dataStatus'
import { applyStrategy } from './editing'
import { COMBOS_PER_KIND, MATRIX } from './hands'
import { duplicateSet, importSet, serializeSet } from './library'
import { parseRangeSet } from './rangeSchema'
import { getPositions, getSituations, getSpots, normalizeScenario } from './scenario'

const solved = getDefaultSet()
const demo = await loadBuiltIn('demo-mtt-6max')
const hands = (scenario: Scenario) => findRange(solved, scenario)!.hands
const played = (scenario: Scenario) =>
  MATRIX.reduce((sum, { id, kind }) => sum + (COMBOS_PER_KIND[kind] * (100 - (hands(scenario)[id]?.fold ?? 0))) / 100, 0) / 1326

describe('push/fold 3-Max', () => {
  it('cobre as 169 mãos nas seis decisões de cada stack', () => {
    const stacks = [...new Set(solved.ranges.map(({ scenario }) => scenario.stack))]
    expect(solved.ranges).toHaveLength(stacks.length * 6)
    expect(solved.source.kind).toBe('solver')
    for (const range of solved.ranges) expect(Object.keys(range.hands)).toHaveLength(169)
    for (const stack of stacks) {
      for (const situation of ['push-fold', 'facing-allin', 'allin-overcall'] as const) {
        for (const spot of getSpots({ situation, stack }, solved)) expect(findRange(solved, spot)).toBeDefined()
      }
      expect(hands({ situation: 'push-fold', position: 'BTN', stack }).AA).toEqual({ allin: 100 })
      expect(hands({ situation: 'allin-overcall', position: 'BB', stack }).AA).toEqual({ call: 100 })
    }
  })

  it('segue a lógica do jogo: stack menor joga mais, e contra dois se paga menos', () => {
    const btn = (stack: number) => played({ situation: 'push-fold', position: 'BTN', stack })
    expect(btn(5)).toBeGreaterThan(btn(10))
    expect(btn(10)).toBeGreaterThan(btn(15))
    expect(played({ situation: 'push-fold', position: 'SB', stack: 10 })).toBeGreaterThan(btn(10))
    expect(played({ situation: 'allin-overcall', position: 'BB', stack: 10 })).toBeLessThan(
      played({ situation: 'facing-allin', position: 'BB', versus: 'BTN', stack: 10 }),
    )
  })

  it('oferece só as situações que existem na mesa', () => {
    expect(getSituations(solved)).not.toContain('facing-raise')
    expect(getPositions('3bet', solved)).toEqual(['SB', 'BB'])
    expect(getSituations(demo)).not.toContain('allin-overcall')
    const scenario: Scenario = { situation: 'facing-raise', position: 'BTN', versus: 'CO', stack: 50 }
    expect(normalizeScenario(scenario, solved)).toEqual({ situation: 'rfi', position: 'BTN', stack: 50 })
    const range = { scenario: { situation: 'allin-overcall', position: 'BB', stack: 10 }, hands: {} }
    expect(() => parseRangeSet({ ...demo, ranges: [range] })).toThrow('não existe em MTT 6-Max')
  })

  it('deixa de ser verificado ao ser editado ou importado', () => {
    const copy = duplicateSet(solved, [])
    const [range] = copy.ranges
    expect(range.source?.kind).toBe('solver')
    expect(applyStrategy({ hands: range.hands, source: range.source! }, ['AA'], { fold: 100 }).source).toMatchObject({
      kind: 'manual',
      note: expect.stringContaining('já não é o equilíbrio'),
    })
    const imported = importSet(JSON.parse(serializeSet(copy)), [])
    expect(getDataStatus(range, range.source!)).toBe('verified')
    expect(imported.ranges.every((item) => getDataStatus(item, item.source!) === 'approximate')).toBe(true)
  })
})
