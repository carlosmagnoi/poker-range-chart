import { buildOfficialSet, parseIndex, parseOfficialFile } from '../domain/officialSet'
import { findRepeatedKey } from '../domain/repeatedKey'
import { scenarioKey } from '../domain/scenario'
import type { Range, RangeSet } from '../types/strategy'

const FOLDER = `${import.meta.env.BASE_URL}gto/`
const TIMEOUT = 5000

let officialSet = buildOfficialSet([])
let failed = false

export const getOfficialSet = (): RangeSet => officialSet
/** Alguma solução publicada não pôde ser lida nesta visita? */
export const hasOfficialFailure = (): boolean => failed

async function readJson(file: string): Promise<unknown> {
  const response = await fetch(FOLDER + file, { signal: AbortSignal.timeout(TIMEOUT) })
  if (!response.ok) throw new Error(`resposta ${response.status}`)
  const text = await response.text()
  const json: unknown = JSON.parse(text)
  const repeated = findRepeatedKey(text)
  if (repeated) throw new Error(`"${repeated}" aparece duas vezes`)
  return json
}

/**
 * Carrega as soluções antes da primeira tela. Um arquivo com problema fica de fora
 * inteiro, e o app abre mesmo que nenhum possa ser lido.
 */
export async function loadOfficialSet(): Promise<void> {
  try {
    const entries = parseIndex(await readJson('index.json'))
    const loaded = await Promise.allSettled(
      entries.map(async ({ file, version }) => parseOfficialFile(await readJson(file), version)),
    )
    const ranges = new Map<string, Range>()
    loaded.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        for (const range of result.value) ranges.set(scenarioKey(range.scenario), range)
        return
      }
      failed = true
      console.warn(`Solução ${entries[index].file} ignorada:`, result.reason)
    })
    officialSet = buildOfficialSet([...ranges.values()])
  } catch (error) {
    failed = true
    console.warn('Soluções não carregadas:', error)
  }
}
