import { describe, it, expect } from 'vitest'
import { calculatePayableDays } from './payroll.js'

// August 2026: 31 days, Sat 1st -> Mon 31st. With a 5-day work week
// (Mon-Fri), the working days are 1..29 minus weekends: 3,4,9,10,16,17,
// 23,24,30,31 are Sat/Sun -> 21 working days.
const YEAR = 2026
const MONTH = 8
const TOTAL_WORKING_DAYS = 21

function utcDate(day) {
  return new Date(Date.UTC(YEAR, MONTH - 1, day))
}

describe('calculatePayableDays', () => {
  it('returns full payable days when there are no absences or leave', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [],
      leaveRequests: [],
      year: YEAR,
      month: MONTH,
    })
    expect(result.totalWorkingDays).toBe(TOTAL_WORKING_DAYS)
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS)
  })

  it('docks a full day for an unauthorized ABSENT with no covering leave', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [{ date: utcDate(5), status: 'ABSENT' }], // Wed
      leaveRequests: [],
      year: YEAR,
      month: MONTH,
    })
    expect(result.absentDays).toBe(1)
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS - 1)
  })

  it('docks half a day for HALF_DAY attendance', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [{ date: utcDate(5), status: 'HALF_DAY' }],
      leaveRequests: [],
      year: YEAR,
      month: MONTH,
    })
    expect(result.halfDays).toBe(1)
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS - 0.5)
  })

  it('does NOT dock pay for approved PAID leave', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [],
      leaveRequests: [
        { type: 'PAID', status: 'APPROVED', startDate: utcDate(5), endDate: utcDate(5) },
      ],
      year: YEAR,
      month: MONTH,
    })
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS)
  })

  it('does NOT dock pay for approved SICK leave', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [],
      leaveRequests: [
        { type: 'SICK', status: 'APPROVED', startDate: utcDate(6), endDate: utcDate(6) },
      ],
      year: YEAR,
      month: MONTH,
    })
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS)
  })

  it('DOES dock pay for approved UNPAID leave', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [],
      leaveRequests: [
        { type: 'UNPAID', status: 'APPROVED', startDate: utcDate(5), endDate: utcDate(6) },
      ],
      year: YEAR,
      month: MONTH,
    })
    expect(result.unpaidLeaveDays).toBe(2)
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS - 2)
  })

  it('ignores PENDING leave requests entirely', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [],
      leaveRequests: [
        { type: 'UNPAID', status: 'PENDING', startDate: utcDate(5), endDate: utcDate(5) },
      ],
      year: YEAR,
      month: MONTH,
    })
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS)
  })

  it('ignores REJECTED leave requests entirely', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [],
      leaveRequests: [
        { type: 'UNPAID', status: 'REJECTED', startDate: utcDate(5), endDate: utcDate(5) },
      ],
      year: YEAR,
      month: MONTH,
    })
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS)
  })

  it('only counts working days within a leave range spanning a weekend', () => {
    // Fri Aug 7 -> Mon Aug 10: working days are 7 and 10 (8,9 are Sat/Sun)
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [],
      leaveRequests: [
        { type: 'UNPAID', status: 'APPROVED', startDate: utcDate(7), endDate: utcDate(10) },
      ],
      year: YEAR,
      month: MONTH,
    })
    expect(result.unpaidLeaveDays).toBe(2)
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS - 2)
  })

  it('clips a leave range that spans outside the target month', () => {
    // July 30 -> Aug 3: only Aug 1(Sat, not working)/2(Sun)/3(Mon, working) is in-month
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [],
      leaveRequests: [
        {
          type: 'UNPAID',
          status: 'APPROVED',
          startDate: new Date(Date.UTC(2026, 6, 30)),
          endDate: utcDate(3),
        },
      ],
      year: YEAR,
      month: MONTH,
    })
    expect(result.unpaidLeaveDays).toBe(1)
  })

  it('does not double-dock an ABSENT attendance row that falls on an approved PAID leave day', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [{ date: utcDate(5), status: 'ABSENT' }],
      leaveRequests: [
        { type: 'PAID', status: 'APPROVED', startDate: utcDate(5), endDate: utcDate(5) },
      ],
      year: YEAR,
      month: MONTH,
    })
    expect(result.absentDays).toBe(0)
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS)
  })

  it('does not double-dock an ABSENT attendance row that falls on an approved UNPAID leave day', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [{ date: utcDate(5), status: 'ABSENT' }],
      leaveRequests: [
        { type: 'UNPAID', status: 'APPROVED', startDate: utcDate(5), endDate: utcDate(5) },
      ],
      year: YEAR,
      month: MONTH,
    })
    expect(result.absentDays).toBe(0)
    expect(result.unpaidLeaveDays).toBe(1)
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS - 1) // docked once, not twice
  })

  it('reads attendance.date as a UTC-midnight instant regardless of local server timezone', () => {
    // Simulates what Prisma actually returns for a @db.Date column: UTC
    // midnight for the stored calendar day, however the machine's local
    // timezone is configured.
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [{ date: new Date('2026-08-05T00:00:00.000Z'), status: 'ABSENT' }],
      leaveRequests: [],
      year: YEAR,
      month: MONTH,
    })
    expect(result.absentDays).toBe(1)
  })

  describe('workingDaysPerWeek generalization', () => {
    // August 2026: Aug 1 is a Saturday. Saturdays: 1,8,15,22,29 (5). Sundays:
    // 2,9,16,23,30 (5). Mon/Tue/Wed/Thu/Fri each occur 4 times (3-31).
    // Cumulative from Monday: n=1(Mon)=5, +Tue=9, +Wed=13, +Thu=17, +Fri=21,
    // +Sat=26, +Sun=31.
    it.each([
      [1, 5],
      [2, 9],
      [3, 13],
      [4, 17],
      [5, 21],
      [6, 26],
      [7, 31],
      [0, 0],
    ])('workingDaysPerWeek=%i -> totalWorkingDays=%i', (wdw, expected) => {
      const result = calculatePayableDays({
        workingDaysPerWeek: wdw,
        attendanceRows: [],
        leaveRequests: [],
        year: YEAR,
        month: MONTH,
      })
      expect(result.totalWorkingDays).toBe(expected)
    })

    it('treats a nullish workingDaysPerWeek as a 5-day week (safe default)', () => {
      const result = calculatePayableDays({
        workingDaysPerWeek: undefined,
        attendanceRows: [],
        leaveRequests: [],
        year: YEAR,
        month: MONTH,
      })
      expect(result.totalWorkingDays).toBe(TOTAL_WORKING_DAYS)
    })
  })

  it('docks a day marked LEAVE in Attendance when no approved leave request backs it', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [{ date: utcDate(5), status: 'LEAVE' }],
      leaveRequests: [], // no request at all — or only PENDING/REJECTED, same effect
      year: YEAR,
      month: MONTH,
    })
    expect(result.absentDays).toBe(1)
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS - 1)
  })

  it('does not dock a day marked LEAVE in Attendance when an approved PAID leave backs it', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [{ date: utcDate(5), status: 'LEAVE' }],
      leaveRequests: [
        { type: 'PAID', status: 'APPROVED', startDate: utcDate(5), endDate: utcDate(5) },
      ],
      year: YEAR,
      month: MONTH,
    })
    expect(result.absentDays).toBe(0)
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS)
  })

  it('does not dock OFF attendance rows (non-working day, not the employee\'s fault)', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [{ date: utcDate(2), status: 'OFF' }], // Aug 2 2026 is a Sunday
      leaveRequests: [],
      year: YEAR,
      month: MONTH,
    })
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS)
  })

  it('resolves same-day overlapping approved leaves with UNPAID winning, regardless of order', () => {
    const paidThenUnpaid = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [],
      leaveRequests: [
        { type: 'PAID', status: 'APPROVED', startDate: utcDate(5), endDate: utcDate(5) },
        { type: 'UNPAID', status: 'APPROVED', startDate: utcDate(5), endDate: utcDate(5) },
      ],
      year: YEAR,
      month: MONTH,
    })
    const unpaidThenPaid = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [],
      leaveRequests: [
        { type: 'UNPAID', status: 'APPROVED', startDate: utcDate(5), endDate: utcDate(5) },
        { type: 'PAID', status: 'APPROVED', startDate: utcDate(5), endDate: utcDate(5) },
      ],
      year: YEAR,
      month: MONTH,
    })
    expect(paidThenUnpaid.payableDays).toBe(TOTAL_WORKING_DAYS - 1)
    expect(unpaidThenPaid.payableDays).toBe(TOTAL_WORKING_DAYS - 1)
  })

  it('ignores a malformed leave request where endDate is before startDate, without crashing', () => {
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [],
      leaveRequests: [
        { type: 'UNPAID', status: 'APPROVED', startDate: utcDate(10), endDate: utcDate(5) },
      ],
      year: YEAR,
      month: MONTH,
    })
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS)
  })

  it('ignores an attendance row that belongs to a different month (defensive, e.g. an upstream query bug)', () => {
    const julyRow = { date: new Date(Date.UTC(2026, 6, 31)), status: 'ABSENT' } // July 31, not August
    const result = calculatePayableDays({
      workingDaysPerWeek: 5,
      attendanceRows: [julyRow],
      leaveRequests: [],
      year: YEAR,
      month: MONTH,
    })
    expect(result.absentDays).toBe(0)
    expect(result.payableDays).toBe(TOTAL_WORKING_DAYS)
  })
})
