import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { openZip } from '../../services/zip'
import { asFiles, buildHrcExport } from '../../test/hrcExport'
import { testSolution } from '../../test/fixtures'
import { getDataStatus } from '../dataStatus'
import { scenarioKey } from '../scenario'
import { buildSolverSet, describeSizes } from './buildSolverSet'
import { convertTree } from './convertTree'
import { describeStructure, readHrcExport } from './hrcReader'

const convert = async (files = buildHrcExport(), evPerBigBlind?: number) => {
  const { tree } = await readHrcExport(asFiles(files))
  return convertTree(tree, { evPerBigBlind })
}

/** Altera um arquivo da exportação. */
const change = (name: string, edit: (json: Record<string, never>) => void) => {
  const files = buildHrcExport()
  const json = JSON.parse(files.get(name)!)
  edit(json)
  return files.set(name, JSON.stringify(json))
}

describe('conversão da árvore', () => {
  it('encontra as 80 decisões de uma mesa de 9 lugares, cada uma no seu cenário', async () => {
    const { ranges, problems, skipped } = await convert()
    const count = (...ids: string[]) => ranges.filter(({ scenario }) => ids.includes(scenario.situation)).length
    expect(problems).toEqual([])
    expect(count('rfi')).toBe(8)
    expect(count('facing-raise', 'blind-defense', 'facing-3bet', 'sb-vs-bb')).toBe(72)
    expect(new Set(ranges.map(({ scenario }) => scenarioKey(scenario))).size).toBe(80)
    expect(skipped.afterCall).toBeGreaterThan(0)
    expect(skipped.afterAllIn).toBeGreaterThan(0)
  })

  it('dá a cada ação o nome certo, com tamanho em BB', async () => {
    const { ranges } = await convert()
    const find = (key: string) => ranges.find(({ scenario }) => scenarioKey(scenario) === key)!
    expect(find('rfi/UTG/20bb')).toMatchObject({ hands: { AA: { fold: 25, limp: 25, raise: 25, allin: 25 } }, sizes: { raise: 2, allin: 19 } })
    expect(find('blind-defense/BB/20bb/vs-UTG+2').hands.AA).toEqual({ fold: 25, call: 25, '3bet': 25, allin: 25 })
    expect(find('facing-3bet/CO/20bb/vs-BTN').hands.AA).toMatchObject({ call: 33.333333 })
    expect(find('sb-vs-bb/SB/20bb/vs-BB')).toBeDefined()
    expect(describeSizes({ ranges })).toBe('Open 2 BB; 3-Bet 6 BB')
  })

  it('separa as mãos que não chegam à decisão e guarda o peso das outras', async () => {
    const { ranges } = await convert()
    const range = ranges.find(({ scenario }) => scenario.situation === 'facing-3bet')!
    expect(range.unreached).toHaveLength(78)
    expect(range.hands.AKo).toBeUndefined()
    expect(range.reach?.AA).toBe(0.5)
  })

  it('só traz o EV quando a unidade é conhecida', async () => {
    expect((await convert()).ranges[0].ev).toBeUndefined()
    expect((await convert(undefined, 100)).ranges[0].ev?.AA).toEqual({ fold: 0, limp: 1, raise: 2, allin: 3 })
  })

  it('não escolhe entre dois tamanhos: avisa e deixa de fora', async () => {
    const { ranges, problems } = await convert(buildHrcExport({ opens: [2, 3] }))
    expect(ranges).toEqual([])
    expect(problems[0]).toContain('UTG, 20 BB: a solução tem mais de um tamanho')
  })

  it('recusa frequências que não somam 100%, sem corrigir', async () => {
    const files = change('nodes/0.json', (json) => {
      ;(json.hands as Record<string, { played: number[] }>).AA.played = [0.5, 0.2, 0.2, 0]
    })
    const { problems } = await convert(files)
    expect(problems).toEqual(['UTG, 20 BB: as frequências de AA somam 90%'])
  })

  it('monta um conjunto que passa por todas as verificações, sem o selo de verificado', async () => {
    const conversion = await convert()
    const set = buildSolverSet('Teste', conversion, { ...testSolution, checked: false })
    expect(set.ranges).toHaveLength(80)
    expect(getDataStatus(set.ranges[0], set.source)).toBe('approximate')
    expect(() => buildSolverSet('Teste', conversion, { ...testSolution, game: 'cash' })).toThrow('cash game')
  })
})

describe('leitura do HRC', () => {
  it('interrompe diante de qualquer estrutura diferente', async () => {
    type Node = Record<string, never>
    const cases: [string, (json: Node) => void, string][] = [
      ['nodes/0.json', (json) => delete (json.hands as Record<string, unknown>).AA, 'tem 168 mãos'],
      ['nodes/0.json', (json) => ((json.actions as { type: string }[])[0].type = 'Z'), 'ação desconhecida (Z)'],
      ['nodes/0.json', (json) => ((json.hands as Record<string, { played: number[] }>).KK.played = [1]), 'um por ação'],
      ['nodes/0.json', (json) => ((json.hands as Record<string, { played: number[] }>).KK.played = [25, 25, 25, 25]), 'de 0 a 1'],
      ['settings.json', (json) => delete json.handdata, 'handdata: esperado um objeto'],
    ]
    for (const [name, edit, message] of cases) await expect(convert(change(name, edit)), message).rejects.toThrow(message)
  })

  it('recusa stacks diferentes, mesas sem suporte e exportação parcial', async () => {
    const uneven = change('settings.json', (json) => {
      ;(json.handdata as { stacks: number[] }).stacks[0] = 5000
    })
    await expect(convert(uneven)).rejects.toThrow('stacks diferentes')
    await expect(convert(buildHrcExport({ players: 7 }))).rejects.toThrow('7 jogadores')
    const partial = buildHrcExport()
    partial.delete('nodes/0.json')
    await expect(convert(partial)).rejects.toThrow('nodes/0.json: não está no arquivo')
  })

  it('descreve a estrutura sem revelar valores', async () => {
    const text = await describeStructure(asFiles(new Map([['settings.json', '{"segredo":{"stack":12345}}']])))
    expect(text).toContain('"stack": "number"')
    expect(text).not.toContain('12345')
  })
})

describe('leitura de zip', () => {
  /** Zip de um arquivo, montado à mão. */
  const zip = (name: string, text: string, method: 0 | 8) => {
    const raw = Buffer.from(text)
    const data = method === 8 ? deflateRawSync(raw) : raw
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(method, 8)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt16LE(name.length, 26)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(method, 10)
    entry.writeUInt32LE(data.length, 20)
    entry.writeUInt16LE(name.length, 28)
    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50, 0)
    end.writeUInt16LE(1, 10)
    end.writeUInt32LE(30 + name.length + data.length, 16)
    return new Uint8Array(Buffer.concat([local, Buffer.from(name), data, entry, Buffer.from(name), end])).buffer
  }

  it('lê arquivos compactados e sem compactação', async () => {
    for (const method of [0, 8] as const) {
      const { names, readText } = openZip(zip('a/b.json', '{"é":1}', method))
      expect(names).toEqual(['a/b.json'])
      expect(await readText('a/b.json')).toBe('{"é":1}')
    }
  })

  it('recusa o que não é zip', () => {
    expect(() => openZip(new TextEncoder().encode('oi'.repeat(50)).buffer)).toThrow('não é um .zip válido')
    expect(() => openZip(new ArrayBuffer(3))).toThrow('não é um .zip válido')
  })
})
