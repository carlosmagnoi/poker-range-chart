import { routeHref, ROUTES, type RouteId } from '../../config/navigation'

export function SideNav({ current }: { current: RouteId }) {
  return (
    <nav className="sidenav" aria-label="Principal">
      {ROUTES.map(({ id, label, shortLabel, icon: Icon }) => (
        <a
          key={id}
          href={routeHref(id)}
          title={label}
          aria-label={label}
          aria-current={id === current ? 'page' : undefined}
        >
          <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
          <span className="label-full">{label}</span>
          <span className="label-short">{shortLabel}</span>
        </a>
      ))}
    </nav>
  )
}
