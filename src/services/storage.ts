const PREFIX = 'poker-range-chart:v1:'

/** Lê um valor salvo. Devolve o padrão se não existir, estiver corrompido ou for inválido. */
export function readStored<T>(key: string, fallback: T, isValid: (value: unknown) => value is T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (raw === null) return fallback
    const value: unknown = JSON.parse(raw)
    return isValid(value) ? value : fallback
  } catch {
    return fallback
  }
}

/** Devolve false quando o navegador bloqueia a gravação ou o espaço acaba. */
export function writeStored(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function removeStored(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key)
  } catch {
    // Sem acesso ao armazenamento, não há o que remover.
  }
}

/** Chaves salvas que começam com o prefixo dado. */
export function listStoredKeys(prefix: string): string[] {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX + prefix))
      .map((key) => key.slice(PREFIX.length))
  } catch {
    return []
  }
}

/** Apaga só o que é deste app: o endereço pode ser compartilhado com outros. */
export const clearStored = (): void => listStoredKeys('').forEach(removeStored)
