import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GTO_SPEC } from '../config/gto'
import { MATRIX } from './hands'
import { parseIndex, parseOfficialFile } from './officialSet'
import { findRepeatedKey } from './repeatedKey'
import { scenarioKey } from './scenario'

const FOLDER = new URL('../../public/gto/', import.meta.url)
const read = (file: string) => readFileSync(new URL(file, FOLDER), 'utf8')

describe('soluções publicadas em public/gto', () => {
  const entries = parseIndex(JSON.parse(read('index.json')))

  it('o índice lista exatamente os arquivos da pasta', () => {
    const files = readdirSync(FOLDER).filter((file) => file !== 'index.json')
    expect(entries.map(({ file }) => file).sort()).toEqual(files.sort())
  })

  it('cada arquivo é íntegro, verificável e não repete cenário', () => {
    const keys = entries.flatMap(({ file, version, sha256 }) => {
      const text = read(file)
      expect(createHash('sha256').update(text).digest('hex'), `${file}: atualize versão e SHA-256 no índice`).toBe(sha256)
      expect(findRepeatedKey(text)).toBeUndefined()
      return parseOfficialFile(JSON.parse(text), version).map(({ scenario }) => scenarioKey(scenario))
    })
    expect(new Set(keys).size).toBe(keys.length)
  })
})

// Valores artificiais, só para testar a validação. Não representam estratégia.
const solution = {
  source: 'Teste',
  solver: 'Teste',
  method: 'Teste',
  game: 'mtt',
  players: 9,
  stacks: [20],
  ante: { type: 'big-blind', amount: 1 },
  open: 2.2,
  raiseSizes: 'Teste',
  model: 'chip-ev',
  accuracy: 'Teste',
  exact: true,
  solvedAt: '2026-01-31',
  license: 'Teste',
  original: { file: 'teste.zip', sha256: 'a'.repeat(64) },
  checked: true,
}
const hands = Object.fromEntries(MATRIX.map(({ id }) => [id, { raise: 33.33, fold: 66.67 }]))
const build = (change: object = {}, range: object = {}, set: object = {}) => ({
  schemaVersion: 2,
  id: 'teste',
  name: 'Teste',
  format: 'mtt-9max',
  source: { kind: 'solver', label: 'Teste', solution: { ...solution, ...change } },
  ranges: [{ scenario: { situation: 'rfi', position: 'UTG+2', stack: 20 }, hands, sizes: { raise: GTO_SPEC.open }, ...range }],
  ...set,
})
const parse = (json: object) => parseOfficialFile(json, '1')

describe('exigências do conjunto oficial', () => {
  it('aceita a ficha completa, preserva as frequências e registra a versão', () => {
    const [range] = parse(build())
    expect(range.hands.AA).toEqual({ raise: 33.33, fold: 66.67 })
    expect(range.source).toMatchObject({ solution: { version: '1' } })
  })

  it.each([
    ['sem método', build({ method: undefined }), 'faltam método'],
    ['sem precisão', build({ accuracy: undefined }), 'faltam método'],
    ['sem arquivo original', build({ original: undefined }), 'faltam método'],
    ['não conferida', build({ checked: false }), 'faltam método'],
    ['arredondada', build({ exact: false }), 'faltam método'],
    ['ICM', build({ model: 'icm' }), 'Chip EV'],
    ['outro ante', build({ ante: { type: 'per-player', amount: 1 } }), 'ante'],
    ['outro raise na ficha', build({ open: 2.5 }), 'raise inicial'],
    ['outro raise', build({}, { sizes: { raise: 2 } }), '2.2 BB'],
    ['sem tamanho de raise', build({}, { sizes: undefined }), '2.2 BB'],
    ['outro stack', build({ stacks: [40] }), 'Stack corresponde'],
    ['8 jogadores', build({ players: 8 }), 'Mesa corresponde'],
    ['cash game', build({ game: 'cash' }), 'Modalidade corresponde'],
    ['mão faltando', build({}, { hands: { AA: { raise: 100 } } }), 'faltam 168'],
    ['origem de exemplo', build({}, {}, { source: { kind: 'demo', label: 'Teste' } }), 'não é um solver'],
    ['sem ficha', build({}, {}, { source: { kind: 'solver', label: 'Teste' } }), 'solution'],
  ])('recusa solução: %s', (_, json, message) => expect(() => parse(json)).toThrow(message))

  it('recusa índice malformado e percebe mão repetida no arquivo', () => {
    expect(() => parseIndex({ schemaVersion: 1, files: [{ file: '../x.json', version: '1', sha256: '' }] })).toThrow('nome')
    expect(() => parseIndex({})).toThrow('inválido')
    expect(findRepeatedKey('{"hands":{"AA":{"raise":100},"KK":{"raise":1},"AA":{"fold":100}}}')).toBe('AA')
    expect(findRepeatedKey('{"a":{"raise":1},"b":{"raise":1}}')).toBeUndefined()
  })
})
