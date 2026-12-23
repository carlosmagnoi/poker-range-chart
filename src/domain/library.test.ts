import { describe, expect, it } from 'vitest'
import { loadBuiltIn } from '../services/rangeRepository'
import { applyStrategy, asOwnContent } from './editing'
import { createSet, duplicateSet, getFileName, getFreeName, hasDemoRanges, importSet, serializeSet } from './library'
import { parseRangeSet } from './rangeSchema'

const demo = await loadBuiltIn('demo-mtt-6max')

describe('conjuntos', () => {
  it('evita nomes repetidos, sem diferenciar maiúsculas', () => {
    expect(getFreeName('Novo', ['Outro'])).toBe('Novo')
    expect(getFreeName('Novo', ['novo', 'Novo (2)'])).toBe('Novo (3)')
    expect(getFreeName('Novo (2)', ['Novo (2)'])).toBe('Novo (3)')
  })

  it('duplica com identidade própria e mantém o aviso de exemplo em cada range', () => {
    const copy = duplicateSet(demo, [])
    expect(copy.id).not.toBe(demo.id)
    expect(copy.name).toBe('MTT 6-Max (cópia)')
    expect(copy.ranges).toHaveLength(demo.ranges.length)
    expect(hasDemoRanges(copy)).toBe(true)
    expect(hasDemoRanges(createSet('Vazio', 'custom'))).toBe(false)
    expect(copy.ranges.every((range) => range.source?.kind === 'demo')).toBe(true)
  })

  it('exporta e importa sem perder dados', () => {
    const imported = importSet(JSON.parse(serializeSet(demo)), [demo.name])
    expect(imported.ranges).toEqual(demo.ranges)
    expect(imported.source.kind).toBe('demo')
    expect(imported.name).toBe('MTT 6-Max (exemplo) (2)')
    const empty = createSet('Vazio', 'sng')
    expect(importSet(JSON.parse(serializeSet(empty)), []).ranges).toEqual([])
  })

  it('troca "você" pela origem declarada e preserva o aviso de que partiu do exemplo', () => {
    const [range] = demo.ranges
    const edited = applyStrategy(asOwnContent({ hands: range.hands, source: demo.source }), ['AA'], { fold: 100 })
    const set = { ...createSet('Meu', 'mtt-6max'), ranges: [{ ...range, ...edited }] }
    const imported = importSet(JSON.parse(serializeSet(set)), [])
    expect(imported.source).toMatchObject({ kind: 'imported', note: 'Origem no arquivo: Criado por você.' })
    expect(imported.ranges[0].source?.note).toContain('Partiu dos dados de exemplo')
    expect(importSet(JSON.parse(serializeSet(imported)), []).ranges).toEqual(imported.ranges)
  })

  it('recusa posição que não existe no formato', () => {
    const range = { scenario: { situation: 'rfi', position: 'LJ', stack: 50 }, hands: {} }
    expect(() => parseRangeSet({ ...demo, ranges: [range] })).toThrow('LJ não existe em MTT 6-Max')
    expect(parseRangeSet({ ...demo, format: 'mtt-9max', ranges: [range] }).ranges).toHaveLength(1)
  })

  it('gera nomes de arquivo seguros', () => {
    expect(getFileName('Estratégia agressiva (2)')).toBe('estrategia-agressiva-2.json')
    expect(getFileName('***')).toBe('ranges.json')
  })
})
