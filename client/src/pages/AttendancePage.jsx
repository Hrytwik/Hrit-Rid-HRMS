import { useCallback, useEffect, useMemo, useState } from 'react'
import Card from '../components/Card'
import Table from '../components/Table'
import Button from '../components/Button'
import { useAuth } from '../context/AuthContext'
import { checkIn, checkOut, listAttendance } from '../api/attendance'
import { groupByWeek } from '../lib/attendanceGrouping'

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString(undefined, { timeZone: 'UTC' })
}

function formatTime(value) {
  if (!value) return '—'
  return new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function formatWeekRange(week) {
  const opts = { month: 'short', day: 'numeric', timeZone: 'UTC' }
  return `${week.weekStart.toLocaleDateString(undefined, opts)} – ${week.weekEnd.toLocaleDateString(undefined, opts)}`
}

const dailyColumns = [
  { key: 'date', header: 'Date', render: (row) => formatDate(row.date) },
  { key: 'checkIn', header: 'Check In', render: (row) => formatTime(row.checkIn) },
  { key: 'checkOut', header: 'Check Out', render: (row) => formatTime(row.checkOut) },
  { key: 'status', header: 'Status' },
]

const weeklyColumns = [
  { key: 'week', header: 'Week', render: formatWeekRange },
  { key: 'presentDays', header: 'Present' },
  { key: 'absentDays', header: 'Absent' },
  { key: 'halfDays', header: 'Half Day' },
  { key: 'leaveDays', header: 'Leave' },
  { key: 'totalHours', header: 'Total Hours', render: (row) => row.totalHours.toFixed(1) },
]

export default function AttendancePage() {
  const { user } = useAuth()
  const [rows, setRows] = useState([])
  const [view, setView] = useState('daily')

  // This is a personal check-in/history page — always the viewer's own
  // records, regardless of role. Without an explicit employeeId, the
  // backend's "admin sees all employees" rule kicks in even here (confirmed
  // live: an admin visiting this page got 41 rows across 4 different
  // employees blended into one unlabeled table), which would also make the
  // weekly aggregation below meaningless — it'd sum multiple people's hours
  // into one number per week.
  const refresh = useCallback(() => {
    if (user?.id) listAttendance({ employeeId: user.id }).then(setRows)
  }, [user])

  useEffect(() => {
    refresh()
  }, [refresh])

  const weeks = useMemo(() => groupByWeek(rows), [rows])

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold">Attendance</h1>
        <div className="flex gap-2">
          <Button onClick={() => checkIn().then(refresh)}>Check In</Button>
          <Button variant="ghost" onClick={() => checkOut().then(refresh)}>
            Check Out
          </Button>
        </div>
      </div>

      <div className="flex gap-2 mb-4 border-b border-gray-200">
        {['daily', 'weekly'].map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px capitalize ${
              view === v ? 'border-primary text-primary' : 'border-transparent text-gray-500'
            }`}
          >
            {v}
          </button>
        ))}
      </div>

      <Card>
        {view === 'daily' ? (
          <Table columns={dailyColumns} rows={rows} emptyMessage="No attendance records yet." />
        ) : (
          <Table
            columns={weeklyColumns}
            rows={weeks.map((w) => ({ ...w, id: w.weekStart.toISOString() }))}
            emptyMessage="No attendance records yet."
          />
        )}
      </Card>
    </div>
  )
}
