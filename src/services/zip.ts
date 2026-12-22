const END = 0x06054b50
const ENTRY = 0x02014b50
const LOCAL = 0x04034b50

export interface Zip {
  names: string[]
  /** Descompacta um arquivo só quando ele é pedido: uma árvore de solver tem milhares. */
  readText: (name: string) => Promise<string>
}

/** Leitor mínimo de .zip, com o descompactador que já existe no navegador. */
export function openZip(buffer: ArrayBuffer): Zip {
  const view = new DataView(buffer)
  const decoder = new TextDecoder()
  const invalid = () => new Error('o arquivo não é um .zip válido')

  let end = buffer.byteLength - 22
  const limit = Math.max(0, end - 0xffff)
  while (end >= limit && view.getUint32(end, true) !== END) end--
  if (end < limit) throw invalid()

  const total = view.getUint16(end + 10, true)
  let offset = view.getUint32(end + 16, true)
  if (total === 0xffff || offset === 0xffffffff) throw new Error('.zip grande demais: exporte menos situações')

  const entries = new Map<string, { method: number; size: number; start: number }>()
  for (let i = 0; i < total; i++) {
    if (offset + 46 > buffer.byteLength || view.getUint32(offset, true) !== ENTRY) throw invalid()
    if (view.getUint16(offset + 8, true) & 1) throw new Error('o .zip está protegido por senha')
    const nameLength = view.getUint16(offset + 28, true)
    const name = decoder.decode(new Uint8Array(buffer, offset + 46, nameLength)).replaceAll('\\', '/')
    if (!name.endsWith('/')) {
      entries.set(name, {
        method: view.getUint16(offset + 10, true),
        size: view.getUint32(offset + 20, true),
        start: view.getUint32(offset + 42, true),
      })
    }
    offset += 46 + nameLength + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true)
  }

  return {
    names: [...entries.keys()],
    readText: async (name) => {
      const entry = entries.get(name)
      if (!entry) throw new Error(`falta ${name} no .zip`)
      const { method, size, start } = entry
      if (start + 30 > buffer.byteLength || view.getUint32(start, true) !== LOCAL) throw invalid()
      const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true)
      if (from + size > buffer.byteLength) throw invalid()
      const data = new Uint8Array(buffer, from, size)
      if (method === 0) return decoder.decode(data)
      if (method !== 8) throw new Error(`compactação não suportada em ${name}`)
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
      return new Response(stream).text()
    },
  }
}
