import { describe, expect, it } from 'vitest'
import { getOfficialSet } from '../services/rangeRepository'
import { solverSet, testSet } from '../test/fixtures'
import type { Range, Solution } from '../types/strategy'
import { checkRange, getDataStatus } from './dataStatus'
import { applyStrategy } from './editing'
import { parseRangeSet } from './rangeSchema'
import { findRepeatedKey } from './repeatedKey'

const parse = (solution?: Partial<Solution>, range?: Partial<Range>) =>
  parseRangeSet(JSON.parse(JSON.stringify(solverSet(solution, range))))
const statusOf = (solution?: Partial<Solution>) => {
  const { ranges, source } = parse(solution)
  return getDataStatus(ranges[0], source)
}

describe('confiança dos dados', () => {
  it('só é verificado com original conferido, precisão e frequências exatas', () => {
    expect(statusOf()).toBe('verified')
    expect(statusOf({ checked: false })).toBe('approximate')
    expect(statusOf({ exact: false })).toBe('approximate')
    expect(statusOf({ accuracy: undefined })).toBe('approximate')
    expect(statusOf({ original: undefined })).toBe('approximate')
  })

  it('distingue pessoal e indisponível', () => {
    expect(getDataStatus(testSet.ranges[0], testSet.source)).toBe('personal')
    expect(getDataStatus(undefined, testSet.source)).toBe('unavailable')
    expect(getDataStatus({ ...testSet.ranges[0], hands: {} }, testSet.source)).toBe('unavailable')
  })

  it('perde o selo ao ser editado, e a origem fica anotada', () => {
    const { ranges, source } = parse()
    const edited = applyStrategy({ hands: ranges[0].hands, source }, ['AA'], { fold: 100 })
    expect(edited.source.kind).toBe('manual')
    expect(edited.source.note).toContain('Solver de teste em 20 BB')
  })
})

describe('validação de soluções', () => {
  const { hands } = solverSet().ranges[0]
  const withoutAces = { ...hands }
  delete withoutAces.AA

  it('exige as 169 mãos, cada uma uma única vez', () => {
    expect(() => parse({}, { hands: withoutAces })).toThrow('faltam 1')
    expect(() => parse({}, { unreached: ['AA'] })).toThrow('1 em duplicidade')
    expect(parse({}, { hands: withoutAces, unreached: ['AA'] }).ranges[0].unreached).toEqual(['AA'])
  })

  it('exige que profundidade, mesa e modalidade correspondam', () => {
    expect(() => parse({ stack: 30 })).toThrow('solução em 30 BB, range em 20 BB')
    expect(() => parse({ players: 6 })).toThrow('solução para 6 jogadores')
    expect(() => parse({ game: 'cash' })).toThrow('solução de cash game')
  })

  it('exige a procedência completa', () => {
    for (const field of ['source', 'solver', 'game', 'players', 'stack', 'ante', 'raiseSizes', 'model', 'solvedAt', 'license', 'exact']) {
      expect(() => parse({ [field]: undefined }), field).toThrow(field)
    }
  })

  it('mantém EV e tamanhos, e recusa ações impossíveis', () => {
    const [range] = parse({}, { ev: { AA: { raise: 4.2, fold: 0 } }, sizes: { raise: 2 } }).ranges
    expect(range).toMatchObject({ ev: { AA: { raise: 4.2 } }, sizes: { raise: 2 } })
    expect(() => parse({}, { ev: { AA: { call: 1 } } })).toThrow('ação inválida (call)')
  })

  it('confere as combinações por grupo', () => {
    const { ranges, source } = parse()
    const details = checkRange(ranges[0], source, 'mtt-9max').map(({ detail }) => detail)
    expect(details).toEqual(expect.arrayContaining(['78 de 78', '312 de 312', '936 de 936']))
  })

  it('encontra mãos repetidas, que o JSON esconderia', () => {
    expect(findRepeatedKey('{"a":{"AA":1,"KK":"AA:{"},"b":{"AA":1}}')).toBeUndefined()
    expect(findRepeatedKey('{"a":{"AA":{"fold":1},"KK":{"fold":1},"AA":{"fold":2}}}')).toBe('AA')
  })
})

describe('conjunto oficial', () => {
  it('só contém 9-Max, Chip EV e verificado', () => {
    const { format, ranges, source } = getOfficialSet()
    expect(format).toBe('mtt-9max')
    for (const range of ranges) {
      const origin = range.source ?? source
      expect(getDataStatus(range, origin)).toBe('verified')
      expect(origin.kind === 'solver' && origin.solution.model).toBe('chip-ev')
    }
  })
})
