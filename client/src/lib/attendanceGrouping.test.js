import { describe, it, expect } from 'vitest'
import { groupByWeek } from './attendanceGrouping'

// Attendance.date is a Postgres @db.Date column, serialized over JSON as a
// UTC-midnight ISO string (e.g. "2026-08-22T00:00:00.000Z") — same
// UTC-anchoring the server-side payroll code already has to account for.
// Aug 2026: 1st is a Saturday, so 2nd=Sun, 3rd=Mon, 9th=Sun, 10th=Mon.
function row(dateStr, overrides = {}) {
  return {
    date: `${dateStr}T00:00:00.000Z`,
    checkIn: null,
    checkOut: null,
    status: 'PRESENT',
    ...overrides,
  }
}

describe('groupByWeek', () => {
  it('returns an empty array for no rows', () => {
    expect(groupByWeek([])).toEqual([])
  })

  it('groups rows within the same Mon-Sun week together', () => {
    const rows = [row('2026-08-03', { status: 'PRESENT' }), row('2026-08-07', { status: 'ABSENT' })]
    const weeks = groupByWeek(rows)
    expect(weeks).toHaveLength(1)
    expect(weeks[0].presentDays).toBe(1)
    expect(weeks[0].absentDays).toBe(1)
  })

  it('splits rows across the Sunday->Monday week boundary correctly', () => {
    // Aug 2 is a Sunday (end of the week starting Jul 27), Aug 3 is the
    // Monday starting the next week — these must land in different groups.
    const rows = [row('2026-08-02'), row('2026-08-03')]
    const weeks = groupByWeek(rows)
    expect(weeks).toHaveLength(2)
  })

  it("computes each week's Monday as the week start, regardless of which day of the week the data falls on", () => {
    const weeks = groupByWeek([row('2026-08-06')]) // Thursday
    expect(weeks[0].weekStart.toISOString().slice(0, 10)).toBe('2026-08-03') // Monday
  })

  it('tallies every attendance status independently', () => {
    const rows = [
      row('2026-08-03', { status: 'PRESENT' }),
      row('2026-08-04', { status: 'PRESENT' }),
      row('2026-08-05', { status: 'ABSENT' }),
      row('2026-08-06', { status: 'HALF_DAY' }),
      row('2026-08-07', { status: 'LEAVE' }),
    ]
    const weeks = groupByWeek(rows)
    expect(weeks[0]).toMatchObject({ presentDays: 2, absentDays: 1, halfDays: 1, leaveDays: 1, offDays: 0 })
  })

  it('sums work hours only for rows with both a check-in and check-out', () => {
    const rows = [
      row('2026-08-03', { checkIn: '2026-08-03T09:00:00.000Z', checkOut: '2026-08-03T17:00:00.000Z' }), // 8h
      row('2026-08-04', { checkIn: '2026-08-04T09:00:00.000Z', checkOut: null }), // still checked in, no hours yet
      row('2026-08-05', { checkIn: null, checkOut: null }),
    ]
    const weeks = groupByWeek(rows)
    expect(weeks[0].totalHours).toBe(8)
  })

  it('never lets a bad checkOut-before-checkIn row produce negative total hours', () => {
    const rows = [row('2026-08-03', { checkIn: '2026-08-03T17:00:00.000Z', checkOut: '2026-08-03T09:00:00.000Z' })]
    const weeks = groupByWeek(rows)
    expect(weeks[0].totalHours).toBe(0)
  })

  it('sorts weeks most-recent-first, matching the daily view ordering', () => {
    const rows = [row('2026-08-03'), row('2026-08-17'), row('2026-08-10')]
    const weeks = groupByWeek(rows)
    const starts = weeks.map((w) => w.weekStart.toISOString().slice(0, 10))
    expect(starts).toEqual(['2026-08-17', '2026-08-10', '2026-08-03'])
  })
})
