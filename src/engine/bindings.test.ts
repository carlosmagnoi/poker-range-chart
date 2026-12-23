import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COMBOS_PER_KIND, getCombos, MATRIX } from '../domain/hands'
import type { Combo, HandId } from '../types/hand'
import { createEngine } from './bindings'

// O arquivo publicado, e não uma versão de teste.
const engine = await createEngine(readFileSync(new URL('./engine.wasm', import.meta.url)))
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
    const counts = engine.getFinalHands('AA')
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(2_118_760)
    // Com um par na mão não existe carta alta.
    expect(counts[0]).toBe(0)
    // Quadra de ases exige os outros dois no bordo: C(48, 3) = 17.296. As demais vêm inteiras do bordo: 12 × 46.
    expect(counts[7]).toBe(17_296 + 12 * 46)
    // Do mesmo naipe, a mão chega mais vezes ao straight flush.
    expect(engine.getFinalHands('AKs')[8]).toBeGreaterThan(engine.getFinalHands('AKo')[8])
  })

  it('recusam uma mão que não existe', () => {
    expect(() => engine.getFinalHands('KAs' as HandId)).toThrow('mão desconhecida')
  })
})
