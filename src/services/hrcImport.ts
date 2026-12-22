import { convertTree } from '../domain/solver/convertTree'
import { describeStructure, HrcFormatError, type HrcExport, readHrcExport } from '../domain/solver/hrcReader'
import { openZip, type Zip } from './zip'

const MAX_BYTES = 500 * 1024 * 1024

export interface OpenedExport extends HrcExport {
  fileName: string
  sha256: string
}

/** Falha de leitura, com a estrutura do arquivo quando ela é diferente da esperada. */
export class HrcImportError extends Error {
  readonly structure?: string
  constructor(message: string, structure?: string) {
    super(message)
    this.structure = structure
  }
}

const toHex = (hash: ArrayBuffer) => [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('')

async function explain(error: unknown, zip?: Zip): Promise<HrcImportError> {
  const message = error instanceof Error ? error.message : String(error)
  return new HrcImportError(message, zip && error instanceof HrcFormatError ? await describeStructure(zip) : undefined)
}

export async function openHrcExport(file: File): Promise<{ opened: OpenedExport; convert: typeof convertTree }> {
  let zip: Zip | undefined
  try {
    if (file.size > MAX_BYTES) throw new Error('o arquivo passa de 500 MB. Exporte menos situações')
    const buffer = await file.arrayBuffer()
    const opened = openZip(buffer)
    zip = opened
    const data = await readHrcExport(opened)
    const sha256 = toHex(await crypto.subtle.digest('SHA-256', buffer))
    return {
      opened: { ...data, fileName: file.name, sha256 },
      convert: async (...args) => {
        try {
          return await convertTree(...args)
        } catch (error) {
          throw await explain(error, opened)
        }
      },
    }
  } catch (error) {
    throw await explain(error, zip)
  }
}
