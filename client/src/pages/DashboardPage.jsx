import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Card from '../components/Card'
import StatusDot from '../components/StatusDot'
import { listEmployees } from '../api/employees'

export default function DashboardPage() {
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    listEmployees()
      .then(setEmployees)
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <p className="text-gray-500">Loading…</p>

  return (
    <div>
      <h1 className="text-lg font-semibold mb-4">Employees</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {employees.map((emp) => (
          <Link key={emp.id} to={`/profile/${emp.id}`}>
            <Card className="flex items-center gap-3 hover:shadow-md transition">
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
          </Link>
        ))}
      </div>
    </div>
  )
}
