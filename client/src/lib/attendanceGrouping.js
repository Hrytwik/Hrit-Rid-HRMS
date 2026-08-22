// Attendance.date arrives from the API as a UTC-midnight ISO string (a
// Postgres @db.Date column serialized over JSON) — grouping must read it
// with UTC getters, the same discipline the server-side payroll code uses
// for this exact field, or week boundaries silently shift depending on the
// viewer's local timezone.

function mondayOfWeek(date) {
  const dow = date.getUTCDay() // 0=Sun..6=Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + diffToMonday))
}

const STATUS_KEYS = {
  PRESENT: 'presentDays',
  ABSENT: 'absentDays',
  HALF_DAY: 'halfDays',
  LEAVE: 'leaveDays',
  OFF: 'offDays',
}

export function groupByWeek(rows) {
  const weeks = new Map()

  for (const row of rows) {
    const monday = mondayOfWeek(new Date(row.date))
    const key = monday.toISOString().slice(0, 10)

    if (!weeks.has(key)) {
      weeks.set(key, {
        weekStart: monday,
        weekEnd: new Date(monday.getTime() + 6 * 24 * 60 * 60 * 1000),
        presentDays: 0,
        absentDays: 0,
        halfDays: 0,
        leaveDays: 0,
        offDays: 0,
        totalHours: 0,
      })
    }

    const week = weeks.get(key)
    const statusKey = STATUS_KEYS[row.status]
    if (statusKey) week[statusKey] += 1

    if (row.checkIn && row.checkOut) {
      const hours = (new Date(row.checkOut) - new Date(row.checkIn)) / (1000 * 60 * 60)
      if (hours > 0) week.totalHours += hours
    }
  }

  return [...weeks.values()].sort((a, b) => b.weekStart - a.weekStart)
}
