import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'

const navLinkClass = ({ isActive }) =>
  `px-3 py-2 rounded-md text-sm font-medium ${
    isActive ? 'bg-primary/10 text-primary' : 'text-gray-600 hover:bg-gray-100'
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
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-gray-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <span className="font-semibold text-gray-900">Dayflow</span>
            <nav className="flex gap-1">
              <NavLink to="/" end className={navLinkClass}>Employees</NavLink>
              <NavLink to="/attendance" className={navLinkClass}>Attendance</NavLink>
              <NavLink to="/time-off" className={navLinkClass}>Time Off</NavLink>
              {user?.role === 'ADMIN' && (
                <NavLink to="/analytics" className={navLinkClass}>Analytics</NavLink>
              )}
            </nav>
          </div>

          <div className="relative">
            <button
              onClick={() => setMenuOpen((v) => !v)}
              className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-sm font-medium text-gray-600"
            >
              {user?.firstName?.[0] ?? '?'}
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-2 w-40 bg-white border border-gray-200 rounded-md shadow-lg py-1 text-sm">
                <NavLink
                  to="/profile/me"
                  className="block px-3 py-2 hover:bg-gray-50"
                  onClick={() => setMenuOpen(false)}
                >
                  My Profile
                </NavLink>
                <button
                  onClick={handleLogout}
                  className="w-full text-left px-3 py-2 hover:bg-gray-50 text-danger"
                >
                  Log Out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
