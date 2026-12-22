import { useState } from 'react'
import { readStored, writeStored } from '../services/storage'

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean'

/** Preferência liga/desliga lembrada entre visitas. */
export function useStoredFlag(key: string, fallback: boolean) {
  const [value, setValue] = useState(() => readStored(key, fallback, isBoolean))
  const toggle = () => {
    writeStored(key, !value)
    setValue(!value)
  }
  return [value, toggle] as const
}
