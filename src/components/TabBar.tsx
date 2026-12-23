import { NavLink } from 'react-router-dom'
import { ChartIcon, DumbbellIcon, HomeIcon, ListIcon, PlanIcon } from './Icons'

const tabs = [
  { to: '/', label: 'Start', Icon: HomeIcon, end: true },
  { to: '/training', label: 'Training', Icon: DumbbellIcon, end: false },
  { to: '/plaene', label: 'Pläne', Icon: PlanIcon, end: false },
  { to: '/uebungen', label: 'Übungen', Icon: ListIcon, end: false },
  { to: '/statistik', label: 'Statistik', Icon: ChartIcon, end: false }
]

export default function TabBar() {
  return (
    <nav
      className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-sand-200 bg-white/95 backdrop-blur"
      aria-label="Hauptnavigation"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {tabs.map(({ to, label, Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
                  isActive ? 'text-bordeaux-700' : 'text-sand-500 hover:text-bordeaux-600'
                }`
              }
            >
              <Icon className="h-6 w-6" />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
