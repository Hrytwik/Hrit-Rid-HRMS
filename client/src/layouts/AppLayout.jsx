import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'

const ICONS = {
  employees: (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" stroke="currentColor" className="w-5 h-5">
      <path d="M17 20a5 5 0 0 0-10 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  attendance: (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" stroke="currentColor" className="w-5 h-5">
      <path d="M12 7v5l3 3M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  timeOff: (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" stroke="currentColor" className="w-5 h-5">
      <path
        d="M8 3v3m8-3v3M4.5 9.5h15M6 6h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
  analytics: (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" stroke="currentColor" className="w-5 h-5">
      <path d="M5 20V10M12 20V4M19 20v-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
}

const navItemClass = ({ isActive }) =>
  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
    isActive ? 'bg-primary text-cream' : 'text-ink-soft hover:bg-cream-deep hover:text-ink'
  }`

export default function AppLayout() {
  const { user, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen flex bg-surface">
      <aside className="w-64 shrink-0 border-r border-border p-5 flex flex-col gap-6">
        <div className="flex items-center gap-2.5 px-2">
          <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center font-extrabold text-ink">
            D
          </div>
          <span className="font-extrabold text-lg text-ink tracking-tight">Dayflow</span>
        </div>

        <nav className="flex flex-col gap-1">
          <NavLink to="/" end className={navItemClass}>
            {ICONS.employees}
            Employees
          </NavLink>
          <NavLink to="/attendance" className={navItemClass}>
            {ICONS.attendance}
            Attendance
          </NavLink>
          <NavLink to="/time-off" className={navItemClass}>
            {ICONS.timeOff}
            Time Off
          </NavLink>
          {user?.role === 'ADMIN' && (
            <NavLink to="/analytics" className={navItemClass}>
              {ICONS.analytics}
              Analytics
            </NavLink>
          )}
        </nav>

        <div className="mt-auto relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-cream-deep transition text-left"
          >
            <div className="w-9 h-9 rounded-full bg-accent-soft flex items-center justify-center text-sm font-bold text-ink border border-accent/40 shrink-0">
              {user?.firstName?.[0] ?? '?'}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink truncate">{user?.firstName}</p>
              <p className="text-xs text-muted truncate">{user?.role === 'ADMIN' ? 'Admin' : user?.jobTitle}</p>
            </div>
          </button>
          {menuOpen && (
            <div className="absolute left-0 bottom-full mb-2 w-full bg-surface border border-border rounded-2xl shadow-lg py-1.5 text-sm overflow-hidden">
              <NavLink
                to="/profile/me"
                className="block px-4 py-2.5 hover:bg-cream-deep font-medium text-ink"
                onClick={() => setMenuOpen(false)}
              >
                My Profile
              </NavLink>
              <button onClick={handleLogout} className="w-full text-left px-4 py-2.5 hover:bg-cream-deep font-medium text-danger">
                Log Out
              </button>
            </div>
          )}
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-8">
        <Outlet />
      </main>
    </div>
  )
}
