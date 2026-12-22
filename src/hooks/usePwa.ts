import { useSyncExternalStore } from 'react'
import { getPwaState, subscribePwa } from '../services/pwa'

export const usePwa = () => useSyncExternalStore(subscribePwa, getPwaState)
