import { useState } from 'react'
import { useParams } from 'react-router-dom'
import Card from '../components/Card'
import { useAuth } from '../context/AuthContext'

const TABS = ['Personal', 'Private Info', 'Salary Info']

export default function ProfilePage() {
  const { id } = useParams()
  const { user } = useAuth()
  const [tab, setTab] = useState(TABS[0])
  const isSelf = id === 'me' || id === user?.id
  const canSeeSalary = isSelf || user?.role === 'ADMIN'

  return (
    <div>
      <h1 className="text-lg font-semibold mb-4">Profile</h1>
      <div className="flex gap-2 mb-4 border-b border-gray-200">
        {TABS.filter((t) => t !== 'Salary Info' || canSeeSalary).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px ${
              tab === t ? 'border-primary text-primary' : 'border-transparent text-gray-500'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <Card>
        {/* TODO: wire to GET /api/employees/:id + GET /api/salary/:id once Track A/B build the endpoints */}
        <p className="text-sm text-gray-500">{tab} fields for employee {id} go here.</p>
      </Card>
    </div>
  )
}
