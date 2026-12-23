import { Link, Outlet } from 'react-router-dom'
import TabBar from './TabBar'
import { DumbbellIcon, GearIcon } from './Icons'

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 bg-bordeaux-700 text-white shadow-md">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold tracking-wide">
            <DumbbellIcon className="h-6 w-6" />
            HomeGym
          </Link>
          <Link
            to="/einstellungen"
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-bordeaux-600"
            aria-label="Einstellungen"
          >
            <GearIcon className="h-6 w-6" />
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-28 pt-4">
        <Outlet />
      </main>
      <TabBar />
    </div>
  )
}
