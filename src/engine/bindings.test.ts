import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COMBOS_PER_KIND, getCombos, MATRIX } from '../domain/hands'
import { getPlayedWeights } from '../domain/strategy'
import type { Range } from '../types/strategy'
import type { Combo, HandId } from '../types/hand'
import { createEngine } from './bindings'

// O arquivo publicado, e não uma versão de teste.
const engine = await createEngine(readFileSync(new URL('./engine.wasm', import.meta.url)))
const final = (hand: HandId) => engine.run({ type: 'final-hands', hand })
const equity = (hand: HandId, range: Range['hands'], opponents = 1) =>
  engine.run({ type: 'equity', hand, weights: getPlayedWeights(range), opponents })
const names = (combos: Combo[]) => combos.map((combo) => combo.map(({ rank, suit }) => rank + suit).sort().join('')).sort()

describe('motor e matriz', () => {
  it('têm as mesmas 1.326 combinações nas mesmas 169 células', () => {
    for (const { id, kind } of MATRIX) {
      const combos = engine.getCombos(id)
      expect(combos).toHaveLength(COMBOS_PER_KIND[kind])
      expect(names(combos)).toEqual(names(getCombos(id)))
    }
  })

  it('contam o jogo final em todos os 2.118.760 bordos', () => {
    const counts = final('AA')
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(2_118_760)
    // Com um par na mão não existe carta alta.
    expect(counts[0]).toBe(0)
    // Quadra de ases exige os outros dois no bordo: C(48, 3) = 17.296. As demais vêm inteiras do bordo: 12 × 46.
    expect(counts[7]).toBe(17_296 + 12 * 46)
    // Do mesmo naipe, a mão chega mais vezes ao straight flush.
    expect(final('AKs')[8]).toBeGreaterThan(final('AKo')[8])
  })

  it('calculam a equity exata contra o range que a matriz mostra', () => {
    const kings = equity('AA', { KK: { allin: 100 } })!
    // AA contra KK: 81,95%, o valor publicado.
    expect(kings.share).toBeCloseTo(0.8195, 4)
    expect(kings.error).toBe(0)
    // Fold não conta, e uma mão jogada em metade das vezes pesa a metade.
    const mixed = equity('AA', { KK: { allin: 50, fold: 50 }, QQ: { call: 100 }, '72o': { fold: 100 } })!
    const queens = equity('AA', { QQ: { call: 100 } })!
    expect(mixed.share).toBeCloseTo((kings.share + 2 * queens.share) / 3, 12)
  })

  it('estimam a equity contra vários, com margem de erro, e reconhecem o impossível', () => {
    const any = Object.fromEntries(MATRIX.map(({ id }) => [id, { call: 100 }]))
    const two = equity('AA', any, 2)!
    // AA contra duas mãos quaisquer: 73,4%, o valor publicado.
    expect(Math.abs(two.share - 0.734)).toBeLessThan(0.0005 + 4 * two.error)
    expect(two.error).toBeGreaterThan(0)
    expect(two.error).toBeLessThan(0.001)
    expect(equity('AA', { AA: { call: 100 } }, 2)).toBeNull()
    expect(equity('AA', {})).toBeNull()
  })

  it('recusam uma mão que não existe', () => {
    expect(() => final('KAs' as HandId)).toThrow('mão desconhecida')
  })
})
