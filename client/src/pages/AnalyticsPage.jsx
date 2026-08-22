import { useEffect, useState } from 'react'
import Card from '../components/Card'
import { getAttendanceTrend, getLeaveSummary, getPayrollBreakdown, getActivity } from '../api/analytics'

export default function AnalyticsPage() {
  const [data, setData] = useState(null)

  useEffect(() => {
    Promise.all([getAttendanceTrend(), getLeaveSummary(), getPayrollBreakdown(), getActivity()]).then(
      ([attendanceTrend, leaveSummary, payrollBreakdown, activity]) =>
        setData({ attendanceTrend, leaveSummary, payrollBreakdown, activity })
    )
  }, [])

  return (
    <div>
      <h1 className="text-lg font-semibold mb-4">Analytics</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <h2 className="text-sm font-semibold mb-2">Attendance Trend</h2>
          {/* TODO: chart, backed by GET /api/analytics/attendance-trend */}
        </Card>
        <Card>
          <h2 className="text-sm font-semibold mb-2">Leave Summary</h2>
          {/* TODO: backed by GET /api/analytics/leave-summary */}
        </Card>
        <Card>
          <h2 className="text-sm font-semibold mb-2">Payroll Breakdown</h2>
          {/* TODO: backed by GET /api/analytics/payroll-breakdown */}
        </Card>
        <Card>
          <h2 className="text-sm font-semibold mb-2">Recent Activity</h2>
          {/* TODO: backed by GET /api/analytics/activity */}
        </Card>
      </div>
    </div>
  )
}
