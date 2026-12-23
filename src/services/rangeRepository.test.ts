import { describe, expect, it } from 'vitest'
import { getSetStatus } from '../domain/dataStatus'
import { getDefaultSet, isBuiltIn, listBuiltIn, loadBuiltIn } from './rangeRepository'

describe('conjuntos do app', () => {
  it('lista todos sem baixar nenhum arquivo, e o padrão já vem pronto', () => {
    const items = listBuiltIn()
    expect(items).toHaveLength(6)
    expect(items[0].set).toBe(getDefaultSet())
    expect(items.filter(({ set }) => !set)).toHaveLength(4)
    for (const { id } of items) expect(isBuiltIn(id)).toBe(true)
  })

  it('carrega cada um uma vez, com o nome e o selo esperados', async () => {
    const found = []
    for (const { id, name } of listBuiltIn()) {
      const set = await loadBuiltIn(id)
      expect(set).toMatchObject({ id, name })
      expect(await loadBuiltIn(id)).toBe(set)
      found.push(getSetStatus(set))
    }
    expect(found).toEqual(['verified', 'verified', 'approximate', 'approximate', 'unavailable', 'demo'])
    expect(listBuiltIn().every(({ set }) => set)).toBe(true)
  })

  it('recusa um conjunto que não existe', async () => {
    await expect(loadBuiltIn('outro')).rejects.toThrow('desconhecido')
  })
})
