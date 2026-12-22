import { describe, expect, it } from 'vitest'
import { COMBOS_PER_KIND, getCell, getCombos, isHandId, MATRIX } from './hands'

const at = (row: number, col: number) => MATRIX[row * 13 + col].id

describe('matriz 13x13', () => {
  it('tem 169 mãos únicas: 13 pares, 78 suited e 78 offsuit', () => {
    expect(new Set(MATRIX.map((cell) => cell.id)).size).toBe(169)
    const count = (kind: string) => MATRIX.filter((cell) => cell.kind === kind).length
    expect([count('pair'), count('suited'), count('offsuit')]).toEqual([13, 78, 78])
  })

  it('põe pares na diagonal, suited acima e offsuit abaixo', () => {
    expect([at(0, 0), at(12, 12)]).toEqual(['AA', '22'])
    expect([at(0, 1), at(1, 3), at(0, 12)]).toEqual(['AKs', 'KJs', 'A2s'])
    expect([at(1, 0), at(3, 1), at(12, 0)]).toEqual(['AKo', 'KJo', 'A2o'])
  })

  it('reconhece apenas as notações da matriz', () => {
    expect(isHandId('AKs')).toBe(true)
    for (const id of ['KAs', 'AAs', 'AK', '10s', '']) expect(isHandId(id)).toBe(false)
  })
})

describe('combinações', () => {
  it('gera 6 por par, 4 por suited e 12 por offsuit, somando 1.326 sem repetição', () => {
    const all = MATRIX.flatMap(({ id }) => {
      const combos = getCombos(id)
      expect(combos).toHaveLength(COMBOS_PER_KIND[getCell(id).kind])
      return combos.map((combo) => combo.map((card) => card.rank + card.suit).sort().join(''))
    })
    expect(all).toHaveLength(1326)
    expect(new Set(all).size).toBe(1326)
  })
})
