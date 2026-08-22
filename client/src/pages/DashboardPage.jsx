import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Card from '../components/Card'
import Button from '../components/Button'
import StatusDot from '../components/StatusDot'
import AddEmployeeModal from '../components/AddEmployeeModal'
import { useAuth } from '../context/AuthContext'
import { listEmployees } from '../api/employees'
import { listAttendance } from '../api/attendance'

const STAT_ICONS = {
  people: (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" stroke="currentColor" className="w-5 h-5">
      <path d="M17 20a5 5 0 0 0-10 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" stroke="currentColor" className="w-5 h-5">
      <path d="M9 12.5 11.5 15 16 9M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  away: (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" stroke="currentColor" className="w-5 h-5">
      <path d="M12 8v4l2.5 2.5M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
}

function StatCard({ icon, value, label }) {
  return (
    <div className="rounded-2xl px-5 py-4 flex items-center gap-3 bg-cream-deep text-ink">
      <span className="text-accent">{STAT_ICONS[icon]}</span>
      <div>
        <p className="text-xl font-extrabold leading-none">{value}</p>
        <p className="text-xs mt-1 text-muted">{label}</p>
      </div>
    </div>
  )
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function WeekBars({ attendance }) {
  const days = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const iso = d.toISOString().slice(0, 10)
    const row = attendance.find((a) => a.date.slice(0, 10) === iso)
    days.push({ label: DAY_LABELS[(d.getDay() + 6) % 7], status: row?.status })
  }

  const heightFor = (status) => {
    if (status === 'PRESENT') return 'h-16 bg-accent'
    if (status === 'HALF_DAY') return 'h-9 bg-warning'
    if (status === 'LEAVE') return 'h-6 bg-ink-soft/30'
    return 'h-3 bg-cream-deep'
  }

  return (
    <div className="flex items-end justify-between gap-2 h-16 mt-4">
      {days.map((d, i) => (
        <div key={i} className="flex flex-col items-center gap-2 flex-1">
          <div className={`w-full rounded-md ${heightFor(d.status)}`} />
          <span className="text-[11px] text-muted">{d.label}</span>
        </div>
      ))}
    </div>
  )
}

function TeamStatusBar({ employees }) {
  const counts = employees.reduce((acc, e) => {
    acc[e.todayStatus] = (acc[e.todayStatus] ?? 0) + 1
    return acc
  }, {})
  const total = employees.length || 1
  const segments = [
    { key: 'PRESENT', color: 'bg-success', label: 'Present' },
    { key: 'HALF_DAY', color: 'bg-warning', label: 'Half day' },
    { key: 'LEAVE', color: 'bg-primary/40', label: 'On leave' },
    { key: 'ABSENT', color: 'bg-danger', label: 'Absent' },
    { key: 'OFF', color: 'bg-neutral', label: 'Off' },
  ]

  return (
    <div>
      <div className="flex w-full h-3 rounded-full overflow-hidden bg-cream-deep">
        {segments.map(
          (s) =>
            counts[s.key] > 0 && (
              <div key={s.key} className={s.color} style={{ width: `${(counts[s.key] / total) * 100}%` }} />
            )
        )}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3">
        {segments.map((s) => (
          <div key={s.key} className="flex items-center gap-1.5 text-xs text-muted">
            <span className={`w-2 h-2 rounded-full ${s.color}`} />
            {s.label} · {counts[s.key] ?? 0}
          </div>
        ))}
      </div>
    </div>
  )
}

function DirectoryCard({ emp, canOpen }) {
  return (
    <Card className={`p-5 ${canOpen ? 'hover:shadow-md hover:-translate-y-0.5 transition' : ''}`}>
      <div className="flex items-center gap-3 mb-4">
        <div className="relative shrink-0">
          <div className="w-12 h-12 rounded-2xl bg-accent-soft flex items-center justify-center text-sm font-bold text-ink border border-accent/40">
            {emp.firstName?.[0]}
            {emp.lastName?.[0]}
          </div>
          <StatusDot status={emp.todayStatus} className="absolute -top-1 -right-1 ring-2 ring-surface" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink truncate">
            {emp.firstName} {emp.lastName}
          </p>
          <p className="text-xs text-muted truncate">
            {emp.jobTitle}
            {emp.officeLocation ? ` · ${emp.officeLocation}` : ''}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 pt-3 border-t border-border">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold text-muted uppercase tracking-wide">Reports To</p>
          <p className="text-xs text-ink truncate">{emp.managerName ?? '—'}</p>
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold text-muted uppercase tracking-wide">Team</p>
          <p className="text-xs text-ink truncate">{emp.department ?? '—'}</p>
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold text-muted uppercase tracking-wide">Phone</p>
          <p className="text-xs text-ink truncate">{emp.phone ?? '—'}</p>
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold text-muted uppercase tracking-wide">Mail</p>
          <p className="text-xs text-ink truncate">{emp.email}</p>
        </div>
      </div>
    </Card>
  )
}

export default function DashboardPage() {
  const [employees, setEmployees] = useState([])
  const [myAttendance, setMyAttendance] = useState([])
  const [loading, setLoading] = useState(true)
  const [addOpen, setAddOpen] = useState(false)
  const { user } = useAuth()

  const refresh = () => listEmployees().then(setEmployees)

  useEffect(() => {
    Promise.all([refresh(), listAttendance({ employeeId: user?.id }).then(setMyAttendance)]).finally(() =>
      setLoading(false)
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (loading) return <p className="text-muted">Loading…</p>

  const presentToday = employees.filter((e) => e.todayStatus === 'PRESENT').length
  const offToday = employees.filter((e) => e.todayStatus === 'OFF').length
  const awayToday = employees.length - presentToday - offToday
  const me = employees.find((e) => e.id === user?.id)

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Welcome back, {user?.firstName}</h1>
          <p className="text-sm text-muted mt-1">Here's what's happening across the team today.</p>
        </div>
        {user?.role === 'ADMIN' && <Button onClick={() => setAddOpen(true)}>+ Add Employee</Button>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        <StatCard icon="people" value={employees.length} label="Total Employees" />
        <StatCard icon="check" value={presentToday} label="Present Today" />
        <StatCard icon="away" value={awayToday} label="Absent Today" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-8">
        <Card className="lg:col-span-1 flex flex-col justify-between">
          <div>
            <div className="w-14 h-14 rounded-2xl bg-accent-soft border border-accent/40 flex items-center justify-center text-base font-extrabold text-ink mb-4">
              {me?.firstName?.[0]}
              {me?.lastName?.[0]}
            </div>
            <p className="text-lg font-bold text-ink">
              {me?.firstName} {me?.lastName}
            </p>
            <p className="text-sm text-ink-soft">{me?.jobTitle}</p>
          </div>
          <div className="flex items-center gap-2 mt-6">
            <StatusDot status={me?.todayStatus} />
            <span className="text-xs text-ink-soft">
              You're {me?.todayStatus?.toLowerCase().replace('_', ' ') ?? 'unmarked'} today
            </span>
          </div>
        </Card>

        <Card className="lg:col-span-1">
          <h2 className="text-sm font-bold text-ink mb-1">Your Week</h2>
          <p className="text-xs text-muted">Attendance, last 7 days</p>
          <WeekBars attendance={myAttendance} />
        </Card>

        <Card className="lg:col-span-1">
          <h2 className="text-sm font-bold text-ink mb-1">Team Status</h2>
          <p className="text-xs text-muted mb-4">Today, across everyone</p>
          <TeamStatusBar employees={employees} />
        </Card>
      </div>

      <h2 className="text-sm font-bold text-ink mb-3">Directory</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {employees.map((emp) => {
          const canOpen = user?.role === 'ADMIN' || emp.id === user?.id
          // Full profiles are only viewable by their owner or an admin
          // (ARCHITECTURE.md) — a colleague's card stays a display-only tile
          // instead of linking to a page that would just 403.
          return canOpen ? (
            <Link key={emp.id} to={`/profile/${emp.id}`}>
              <DirectoryCard emp={emp} canOpen />
            </Link>
          ) : (
            <div key={emp.id}>
              <DirectoryCard emp={emp} canOpen={false} />
            </div>
          )
        })}
      </div>

      <AddEmployeeModal open={addOpen} onClose={() => setAddOpen(false)} onCreated={refresh} />
    </div>
  )
}
