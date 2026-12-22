import { useSyncExternalStore } from 'react'
import { isRouteId, type RouteId } from '../config/navigation'

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

function getRoute(): RouteId {
  const id = window.location.hash.replace(/^#\/?/, '')
  return isRouteId(id) ? id : 'dashboard'
}

/** Rotas por hash: funcionam em qualquer hospedagem e offline, sem dependências. */
export const useHashRoute = (): RouteId => useSyncExternalStore(subscribe, getRoute)
