import { describe, expect, it } from 'vitest'
import { applyStrategy, asOwnContent } from '../domain/editing'
import { parseRangeSet } from '../domain/rangeSchema'
import { findRange, mergeRanges } from '../services/rangeRepository'
import { solverSet, testSet } from '../test/fixtures'
import type { Scenario } from '../types/strategy'
import { getBaseContent, getDirtyDrafts, getDraft, mergeDrafts, type RangesAction, rangesReducer, type RangesState } from './rangesReducer'

const base = testSet
const initial: RangesState = { base, saved: [], drafts: {}, clipboard: null }
const UTG: Scenario = { situation: 'rfi', position: 'UTG', stack: 100 }
const CO: Scenario = { ...UTG, position: 'CO' }

const foldAces = (scenario: Scenario): RangesAction => ({
  type: 'edit',
  scenario,
  update: (content) => applyStrategy(content, ['AA'], { fold: 100 }),
})
const run = (state: RangesState, ...actions: RangesAction[]) => actions.reduce(rangesReducer, state)
const aces = (state: RangesState, scenario: Scenario) => getDraft(state, scenario).history.present.hands.AA

describe('rascunhos', () => {
  it('desfaz e refaz por cenário, sem tocar nos outros nem no original', () => {
    const edited = run(initial, foldAces(UTG), foldAces(CO))
    const undone = run(edited, { type: 'undo', scenario: UTG })
    expect(aces(undone, UTG)).toEqual({ raise: 100 })
    expect(aces(undone, CO)).toEqual({ fold: 100 })
    expect(getDirtyDrafts(undone)).toHaveLength(1)
    expect(aces(run(undone, { type: 'redo', scenario: UTG }), UTG)).toEqual({ fold: 100 })
    expect(findRange(base, UTG)?.hands.AA).toEqual({ raise: 100 })
  })

  it('salva só o que mudou, em formato válido e com a origem mantida', () => {
    const edited = run(initial, foldAces(UTG))
    const saved = mergeDrafts(edited, [])
    expect(saved).toHaveLength(1)
    expect(saved[0].source?.label).toBe('Teste')
    expect(parseRangeSet(JSON.parse(JSON.stringify({ ...base, ranges: saved }))).ranges).toEqual(saved)

    const after = run(edited, { type: 'saved', saved })
    expect(getDirtyDrafts(after)).toHaveLength(0)
    expect(findRange(mergeRanges(base, saved), UTG)?.hands.AA).toEqual({ fold: 100 })
    expect(findRange(mergeRanges(base, saved), CO)?.hands.AA).toEqual({ raise: 100 })
  })

  it('restaurar o original remove o range salvo', () => {
    const saved = mergeDrafts(run(initial, foldAces(UTG)), [])
    const reloaded: RangesState = { ...initial, saved }
    expect(aces(reloaded, UTG)).toEqual({ fold: 100 })
    const original = getBaseContent(reloaded, UTG)!
    const restored = run(reloaded, { type: 'replace', scenarios: [UTG], content: original })
    expect(mergeDrafts(restored, saved)).toEqual([])
  })

  it('duplica para vários cenários, cada um com seu próprio desfazer', () => {
    const content = asOwnContent(getDraft(initial, UTG).history.present)
    const targets: Scenario[] = [CO, { ...CO, stack: 20 }]
    const copied = run(initial, { type: 'replace', scenarios: targets, content })
    for (const target of targets) expect(getDraft(copied, target).history.present.hands).toEqual(findRange(base, UTG)?.hands)
    expect(getDirtyDrafts(run(copied, { type: 'undo', scenario: CO }))).toHaveLength(1)
    expect(mergeDrafts(copied, [])).toHaveLength(2)
  })

  it('um range sem origem própria usa a do conjunto', () => {
    const { ranges, ...set } = solverSet()
    const draft = getDraft({ ...initial, base: { ...set, ranges: [] }, saved: ranges }, ranges[0].scenario)
    expect(draft.history.present.source.kind).toBe('solver')
  })

  it('editar pela visão de 3-Bet altera o range que guarda os dados', () => {
    const view: Scenario = { situation: '3bet', position: 'BB', versus: 'BTN', stack: 100 }
    const edited = run(initial, foldAces(view))
    expect(aces(edited, { ...view, situation: 'blind-defense' })).toEqual({ fold: 100 })
    expect(mergeDrafts(edited, [])[0].scenario.situation).toBe('blind-defense')
  })
})
