/**
 * Primeira chave repetida dentro de um mesmo objeto de um JSON válido.
 * JSON.parse ficaria com a última em silêncio, escondendo uma mão duplicada.
 */
export function findRepeatedKey(text: string): string | undefined {
  const levels: Set<string>[] = []
  for (const [token, key] of text.matchAll(/("(?:[^"\\]|\\.)*")\s*:|"(?:[^"\\]|\\.)*"|[{}]/g)) {
    if (token === '{') levels.push(new Set())
    else if (token === '}') levels.pop()
    else if (key) {
      const name = JSON.parse(key) as string
      const keys = levels[levels.length - 1]
      if (keys.has(name)) return name
      keys.add(name)
    }
  }
  return undefined
}
