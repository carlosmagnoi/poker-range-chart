import { type ComponentType, useEffect } from 'react'
import { AppShell } from './components/layout/AppShell'
import { type RouteId, ROUTES } from './config/navigation'
import { useHashRoute } from './hooks/useHashRoute'
import { RangesProvider } from './state/RangesContext'
import { ScenarioProvider } from './state/ScenarioContext'
import { DashboardPage } from './pages/DashboardPage'
import { LibraryPage } from './pages/LibraryPage'
import { RangeChartPage } from './pages/RangeChartPage'
import { RangeEditorPage } from './pages/RangeEditorPage'
import { SettingsPage } from './pages/SettingsPage'
import { StatsPage } from './pages/StatsPage'

const PAGES: Record<RouteId, ComponentType> = {
  dashboard: DashboardPage,
  'range-chart': RangeChartPage,
  'range-editor': RangeEditorPage,
  biblioteca: LibraryPage,
  estatisticas: StatsPage,
  configuracoes: SettingsPage,
}

export function App() {
  const id = useHashRoute()
  const route = ROUTES.find((item) => item.id === id) ?? ROUTES[0]

  useEffect(() => {
    document.title = `${route.label} | Poker Range Chart`
  }, [route])

  const Page = PAGES[route.id]
  return (
    <RangesProvider>
      <ScenarioProvider>
        <AppShell route={route.id}>
          <Page />
        </AppShell>
      </ScenarioProvider>
    </RangesProvider>
  )
}
