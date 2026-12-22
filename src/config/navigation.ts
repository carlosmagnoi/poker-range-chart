import {
  ChartColumn,
  Grid3x3,
  LayoutDashboard,
  LibraryBig,
  type LucideIcon,
  PencilRuler,
  Settings2,
} from 'lucide-react'

export type RouteId = 'dashboard' | 'range-chart' | 'range-editor' | 'biblioteca' | 'estatisticas' | 'configuracoes'

export interface RouteConfig {
  id: RouteId
  label: string
  shortLabel: string
  icon: LucideIcon
}

export const ROUTES: readonly RouteConfig[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'range-chart', label: 'Range Chart', shortLabel: 'Chart', icon: Grid3x3 },
  { id: 'range-editor', label: 'Range Editor', shortLabel: 'Editor', icon: PencilRuler },
  { id: 'biblioteca', label: 'Biblioteca de Ranges', shortLabel: 'Biblioteca', icon: LibraryBig },
  { id: 'estatisticas', label: 'Estatísticas', shortLabel: 'Estatísticas', icon: ChartColumn },
  { id: 'configuracoes', label: 'Configurações', shortLabel: 'Ajustes', icon: Settings2 },
]

export const isRouteId = (value: string): value is RouteId => ROUTES.some((route) => route.id === value)

export const routeHref = (id: RouteId) => `#/${id}`
