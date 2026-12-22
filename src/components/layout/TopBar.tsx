import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { routeHref } from '../../config/navigation'
import { useActiveRange } from '../../hooks/useActiveRange'
import { ScenarioSummary } from './ScenarioSummary'

interface Props {
  collapsed: boolean
  onToggle: () => void
}

export function TopBar({ collapsed, onToggle }: Props) {
  const { set, scenario } = useActiveRange()
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose
  const label = collapsed ? 'Expandir menu' : 'Recolher menu'

  return (
    <header className="topbar">
      <button type="button" className="icon-button nav-toggle" onClick={onToggle} aria-label={label} title={label}>
        <Icon size={18} aria-hidden="true" />
      </button>
      <a className="brand" href={routeHref('dashboard')}>
        <img src="/favicon.svg" alt="" width="26" height="26" />
        <span>Poker Range Chart</span>
      </a>
      <a className="set-name" href={routeHref('biblioteca')} title={`${set.name}: abrir a biblioteca`}>
        {set.name}
      </a>
      <ScenarioSummary scenario={scenario} />
    </header>
  )
}
