import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Card from '../components/Card'
import Button from '../components/Button'
import StatusDot from '../components/StatusDot'
import AddEmployeeModal from '../components/AddEmployeeModal'
import { useAuth } from '../context/AuthContext'
import { listEmployees } from '../api/employees'

export default function DashboardPage() {
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [addOpen, setAddOpen] = useState(false)
  const { user } = useAuth()

  const refresh = () => listEmployees().then(setEmployees)

  useEffect(() => {
    refresh().finally(() => setLoading(false))
  }, [])

  if (loading) return <p className="text-gray-500">Loading…</p>

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold">Employees</h1>
        {user?.role === 'ADMIN' && <Button onClick={() => setAddOpen(true)}>Add Employee</Button>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {employees.map((emp) => {
          const card = (
            <Card
              className={`flex items-center gap-3 ${
                user?.role === 'ADMIN' || emp.id === user?.id ? 'hover:shadow-md transition' : ''
              }`}
            >
              <div className="relative">
                <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center text-sm font-medium text-gray-600">
                  {emp.firstName?.[0]}
                  {emp.lastName?.[0]}
                </div>
                <StatusDot
                  status={emp.todayStatus}
                  className="absolute -top-0.5 -right-0.5 ring-2 ring-white"
                />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-900">
                  {emp.firstName} {emp.lastName}
                </p>
                <p className="text-xs text-gray-500">{emp.jobTitle}</p>
              </div>
            </Card>
          )

          // Full profiles are only viewable by their owner or an admin
          // (ARCHITECTURE.md) — a colleague's card stays a display-only tile
          // instead of linking to a page that would just 403.
          const canOpen = user?.role === 'ADMIN' || emp.id === user?.id
          return canOpen ? (
            <Link key={emp.id} to={`/profile/${emp.id}`}>
              {card}
            </Link>
          ) : (
            <div key={emp.id}>{card}</div>
          )
        })}
      </div>

      <AddEmployeeModal open={addOpen} onClose={() => setAddOpen(false)} onCreated={refresh} />
    </div>
  )
}
