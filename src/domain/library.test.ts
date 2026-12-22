import { describe, expect, it } from 'vitest'
import { solverSet, testSet } from '../test/fixtures'
import { getDataStatus } from './dataStatus'
import { CREATED } from './editing'
import { createSet, duplicateSet, getFileName, getFreeName, importSet, serializeSet } from './library'
import { parseRangeSet } from './rangeSchema'

const original = testSet

describe('conjuntos', () => {
  it('evita nomes repetidos, sem diferenciar maiúsculas', () => {
    expect(getFreeName('Novo', ['Outro'])).toBe('Novo')
    expect(getFreeName('Novo', ['novo', 'Novo (2)'])).toBe('Novo (3)')
    expect(getFreeName('Novo (2)', ['Novo (2)'])).toBe('Novo (3)')
  })

  it('duplica com identidade própria e mantém a origem em cada range', () => {
    const copy = duplicateSet(original, [])
    expect(copy.id).not.toBe(original.id)
    expect(copy.name).toBe('Conjunto de teste (cópia)')
    expect(copy.ranges).toHaveLength(original.ranges.length)
    expect(copy.ranges.every((range) => range.source?.label === 'Teste')).toBe(true)
  })

  it('exporta e importa sem perder dados', () => {
    const imported = importSet(JSON.parse(serializeSet(original)), [original.name])
    expect(imported.ranges).toEqual(original.ranges)
    expect(imported.name).toBe('Conjunto de teste (2)')
    const empty = createSet('Vazio', 'sng')
    expect(importSet(JSON.parse(serializeSet(empty)), []).ranges).toEqual([])
  })

  it('troca "você" pela origem declarada', () => {
    const set = { ...createSet('Meu', 'mtt-6max'), ranges: [{ ...original.ranges[0], source: CREATED }] }
    const imported = importSet(JSON.parse(serializeSet(set)), [])
    expect(imported.source).toMatchObject({ kind: 'imported', note: 'Origem no arquivo: Criado por você.' })
    expect(importSet(JSON.parse(serializeSet(imported)), []).ranges).toEqual(imported.ranges)
  })

  it('um arquivo não se declara verificado', () => {
    const set = solverSet()
    expect(getDataStatus(set.ranges[0], set.source)).toBe('verified')
    const imported = importSet(JSON.parse(serializeSet(set)), [])
    expect(getDataStatus(imported.ranges[0], imported.source)).toBe('approximate')
  })

  it('descarta os antigos dados de exemplo, mas mantém o que o usuário editou', () => {
    const demo = { kind: 'demo', label: 'Dados de exemplo' }
    const [first, second] = original.ranges
    const file = { ...original, schemaVersion: 1, source: demo }
    expect(() => importSet({ ...file, ranges: [first] }, [])).toThrow('antigos dados de exemplo')
    const kept = parseRangeSet({ ...file, ranges: [first, { ...second, source: CREATED }] })
    expect(kept.ranges).toEqual([{ ...second, source: CREATED }])
    expect(kept.source.kind).toBe('imported')
  })

  it('recusa posição que não existe no formato', () => {
    const range = { scenario: { situation: 'rfi', position: 'LJ', stack: 50 }, hands: {} }
    expect(() => parseRangeSet({ ...original, ranges: [range] })).toThrow('LJ não existe em MTT 6-Max')
    expect(parseRangeSet({ ...original, format: 'mtt-9max', ranges: [range] }).ranges).toHaveLength(1)
  })

  it('gera nomes de arquivo seguros', () => {
    expect(getFileName('Estratégia agressiva (2)')).toBe('estrategia-agressiva-2.json')
    expect(getFileName('***')).toBe('ranges.json')
  })
})
