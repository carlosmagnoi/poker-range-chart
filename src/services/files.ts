import { findRepeatedKey } from '../domain/repeatedKey'

const MAX_BYTES = 10 * 1024 * 1024

export function downloadText(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function readJsonFile(file: File): Promise<unknown> {
  if (file.size > MAX_BYTES) throw new Error('o arquivo passa de 10 MB')
  const text = (await file.text()).replace(/^\uFEFF/, '')
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('o conteúdo não é um JSON válido')
  }
  const repeated = findRepeatedKey(text)
  if (repeated !== undefined) throw new Error(`"${repeated}" aparece mais de uma vez no mesmo grupo`)
  return json
}
