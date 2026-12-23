import type { ReactNode } from 'react'
import type { RouteId } from '../../config/navigation'
import { useStoredFlag } from '../../hooks/useStoredFlag'
import { MissingSetNotice } from './MissingSetNotice'
import { SideNav } from './SideNav'
import { TopBar } from './TopBar'
import { UpdateNotice } from './UpdateNotice'

export function AppShell({ route, children }: { route: RouteId; children: ReactNode }) {
  const [collapsed, toggle] = useStoredFlag('nav-collapsed', false)
  return (
    <div className="shell" data-collapsed={collapsed}>
      <TopBar collapsed={collapsed} onToggle={toggle} />
      <SideNav current={route} />
      <main className="content">{children}</main>
      <MissingSetNotice />
      <UpdateNotice />
    </div>
  )
}
