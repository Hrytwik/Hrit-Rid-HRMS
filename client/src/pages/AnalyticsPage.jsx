import { useEffect, useState } from 'react'
import Card from '../components/Card'
import { getAttendanceTrend, getLeaveSummary, getPayrollBreakdown, getActivity } from '../api/analytics'

const STATUS_COLOR = {
  PRESENT: 'bg-accent',
  HALF_DAY: 'bg-warning',
  LEAVE: 'bg-ink-soft/30',
  ABSENT: 'bg-danger',
  OFF: 'bg-cream-deep',
}

const STATUS_LABEL = {
  PRESENT: 'Present',
  HALF_DAY: 'Half day',
  LEAVE: 'On leave',
  ABSENT: 'Absent',
  OFF: 'Off',
}

function AttendanceTrendChart({ rows }) {
  if (!rows.length) return <p className="text-sm text-muted">No attendance recorded yet.</p>

  // Group the flat (date, status, count) rows into one stacked bar per date —
  // an admin viewing company-wide data gets multiple employees on the same
  // date, so each bar segment is a status's share of that day's total.
  const byDate = {}
  for (const r of rows) {
    const day = r.date.slice(0, 10)
    byDate[day] ??= {}
    byDate[day][r.status] = (byDate[day][r.status] ?? 0) + r._count
  }
  const dates = Object.keys(byDate).sort().slice(-14)
  const maxTotal = Math.max(...dates.map((d) => Object.values(byDate[d]).reduce((a, b) => a + b, 0)), 1)

  const statusesPresent = [...new Set(rows.map((r) => r.status))]

  return (
    <div>
      <div className="flex items-end justify-between gap-1.5 h-32">
        {dates.map((day) => {
          const dayCounts = byDate[day]
          const total = Object.values(dayCounts).reduce((a, b) => a + b, 0)
          return (
            <div key={day} className="flex-1 flex flex-col items-center gap-1.5">
              <div className="w-full flex flex-col-reverse rounded-md overflow-hidden" style={{ height: `${(total / maxTotal) * 100}%`, minHeight: total ? '4px' : 0 }}>
                {Object.entries(dayCounts).map(([status, count]) => (
                  <div
                    key={status}
                    className={STATUS_COLOR[status] ?? 'bg-cream-deep'}
                    style={{ height: `${(count / total) * 100}%` }}
                    title={`${STATUS_LABEL[status] ?? status}: ${count}`}
                  />
                ))}
              </div>
              <span className="text-[10px] text-muted">{day.slice(5)}</span>
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-4">
        {statusesPresent.map((s) => (
          <div key={s} className="flex items-center gap-1.5 text-xs text-muted">
            <span className={`w-2 h-2 rounded-full ${STATUS_COLOR[s] ?? 'bg-cream-deep'}`} />
            {STATUS_LABEL[s] ?? s}
          </div>
        ))}
      </div>
    </div>
  )
}

function LeaveSummaryChart({ rows }) {
  if (!rows.length) return <p className="text-sm text-muted">No leave allocations set up yet.</p>

  return (
    <div className="space-y-4">
      {rows.map((r) => {
        const pct = r.allocated > 0 ? Math.min((r.spent / r.allocated) * 100, 100) : 0
        return (
          <div key={r.type}>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-semibold text-ink">{r.type}</span>
              <span className="text-muted">
                {r.spent} / {r.allocated} days
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-cream-deep overflow-hidden">
              <div className="h-full bg-accent rounded-full" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

const CATEGORY_LABEL = {
  EARNING: 'Earnings',
  PF_EMPLOYEE: 'PF (Employee)',
  PF_EMPLOYER: 'PF (Employer)',
  DEDUCTION: 'Deductions',
}

function formatCurrency(n) {
  return `₹${Math.round(n).toLocaleString('en-IN')}`
}

function PayrollBreakdownChart({ rows }) {
  if (!rows.length) return <p className="text-sm text-muted">No salary structures set up yet.</p>

  const max = Math.max(...rows.map((r) => r.total), 1)

  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.category}>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="font-semibold text-ink">{CATEGORY_LABEL[r.category] ?? r.category}</span>
            <span className="text-muted">{formatCurrency(r.total)}</span>
          </div>
          <div className="h-2.5 rounded-full bg-cream-deep overflow-hidden">
            <div className="h-full bg-ink rounded-full" style={{ width: `${(r.total / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

const ACTIVITY_ICON = {
  CHECK_IN: '→',
  CHECK_OUT: '←',
  LEAVE_REQUESTED: '✎',
  LEAVE_APPROVED: '✓',
  LEAVE_REJECTED: '✕',
  SALARY_UPDATED: '$',
  EMPLOYEE_CREATED: '+',
  PROFILE_UPDATED: '✎',
}

function formatWhen(iso) {
  const d = new Date(iso)
  const diffMin = Math.round((Date.now() - d.getTime()) / 60000)
  if (diffMin < 1) return 'just now'
  if (diffMin < 60) return `${diffMin}m ago`
  if (diffMin < 60 * 24) return `${Math.round(diffMin / 60)}h ago`
  return d.toLocaleDateString()
}

function ActivityFeed({ rows }) {
  if (!rows.length) return <p className="text-sm text-muted">No activity yet.</p>

  return (
    <div className="space-y-3 max-h-72 overflow-y-auto">
      {rows.map((row) => (
        <div key={row.id} className="flex items-start gap-3">
          <span className="w-7 h-7 rounded-full bg-accent-soft border border-accent/40 flex items-center justify-center text-xs font-bold text-ink shrink-0">
            {ACTIVITY_ICON[row.type] ?? '•'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-ink">{row.message}</p>
            <p className="text-xs text-muted">
              {row.actor.firstName} {row.actor.lastName}
              {row.actorId !== row.subjectId && (
                <>
                  {' '}
                  → {row.subject.firstName} {row.subject.lastName}
                </>
              )}
              {' · '}
              {formatWhen(row.createdAt)}
            </p>
          </div>
        </div>
      ))}
    </div>
  )
}

export default function AnalyticsPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([getAttendanceTrend(), getLeaveSummary(), getPayrollBreakdown(), getActivity()])
      .then(([attendanceTrend, leaveSummary, payrollBreakdown, activity]) =>
        setData({ attendanceTrend, leaveSummary, payrollBreakdown, activity })
      )
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <p className="text-muted">Loading…</p>
  if (!data) return null

  return (
    <div>
      <h1 className="text-2xl font-extrabold text-ink mb-1">Analytics</h1>
      <p className="text-sm text-muted mb-6">Live, computed from the same data everyone else is using right now.</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <h2 className="text-sm font-bold text-ink mb-1">Attendance Trend</h2>
          <p className="text-xs text-muted mb-4">Last 14 days, company-wide</p>
          <AttendanceTrendChart rows={data.attendanceTrend} />
        </Card>
        <Card>
          <h2 className="text-sm font-bold text-ink mb-1">Leave Summary</h2>
          <p className="text-xs text-muted mb-4">Days spent vs. allocated, by type</p>
          <LeaveSummaryChart rows={data.leaveSummary} />
        </Card>
        <Card>
          <h2 className="text-sm font-bold text-ink mb-1">Payroll Breakdown</h2>
          <p className="text-xs text-muted mb-4">Computed monthly cost across every employee</p>
          <PayrollBreakdownChart rows={data.payrollBreakdown} />
        </Card>
        <Card>
          <h2 className="text-sm font-bold text-ink mb-1">Recent Activity</h2>
          <p className="text-xs text-muted mb-4">Live feed from the audit log</p>
          <ActivityFeed rows={data.activity} />
        </Card>
      </div>
    </div>
  )
}
