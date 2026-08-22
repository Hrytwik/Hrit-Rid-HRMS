// Pure functions, no DB access — unit-testable per ARCHITECTURE.md.

// Computed in the order documented in ARCHITECTURE.md:
// 1. PERCENT_OF_WAGE components (Basic) off the raw wage
// 2. PERCENT_OF_BASIC components (HRA, allowances, PF) off Basic
// 3. FIXED components as-is
// 4. REMAINDER (Fixed Allowance) = wage - sum of other EARNING components
export function calculateSalary(salaryStructure) {
  const wage = Number(salaryStructure.monthlyWage)
  const components = salaryStructure.components
  const computed = new Map()
  let basic = 0

  for (const c of components) {
    if (c.type === 'PERCENT_OF_WAGE') {
      const value = wage * (Number(c.value) / 100)
      computed.set(c.id, value)
      if (c.name === 'Basic') basic = value
    }
  }

  for (const c of components) {
    if (c.type === 'PERCENT_OF_BASIC') {
      computed.set(c.id, basic * (Number(c.value) / 100))
    } else if (c.type === 'FIXED') {
      computed.set(c.id, Number(c.value))
    }
  }

  const earningsSoFar = components
    .filter((c) => c.category === 'EARNING' && c.type !== 'REMAINDER')
    .reduce((sum, c) => sum + (computed.get(c.id) ?? 0), 0)

  for (const c of components) {
    if (c.type === 'REMAINDER') {
      computed.set(c.id, wage - earningsSoFar)
    }
  }

  const sumBy = (category) =>
    components
      .filter((c) => c.category === category)
      .reduce((sum, c) => sum + (computed.get(c.id) ?? 0), 0)

  const totalEarnings = sumBy('EARNING')
  const pfEmployee = sumBy('PF_EMPLOYEE')
  const pfEmployer = sumBy('PF_EMPLOYER')
  const deductions = sumBy('DEDUCTION')
  const netPay = wage - pfEmployee - deductions

  return {
    wage,
    basic,
    components: components.map((c) => ({ ...c, computedValue: computed.get(c.id) ?? 0 })),
    totalEarnings,
    pfEmployee,
    pfEmployer,
    deductions,
    netPay,
  }
}

// Postgres DATE/TIMESTAMPTZ columns round-trip through Prisma as UTC-anchored
// instants (e.g. a @db.Date "2026-08-05" always comes back as
// 2026-08-05T00:00:00.000Z). Reading the calendar day back with local-timezone
// getters (.getDate()) is only correct by accident when the server happens to
// run in a timezone at or ahead of UTC — use the UTC getters explicitly so
// this is correct regardless of deployment timezone. Callers building
// month-boundary Date objects to query the DB must use Date.UTC(...) for the
// same reason (see salary.routes.js).
function isInMonth(date, year, month) {
  return date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month
}

// Week order starting Monday, as JS Date#getDay() values (0=Sun..6=Sat). The
// first `workingDaysPerWeek` entries of this list are the working days —
// e.g. 5 -> Mon-Fri, 6 -> Mon-Sat, 7 -> every day, 4 -> Mon-Thu, 0 -> none.
// This is a genuine business assumption (a 4-day week could just as validly
// mean Tue-Fri) but it's the only one consistent with the pre-existing
// 5->Mon-Fri and 6->Mon-Sat behavior this generalizes.
const WEEK_ORDER_FROM_MONDAY = [1, 2, 3, 4, 5, 6, 0]

export function isWorkingDow(dow, workingDaysPerWeek) {
  const n = Math.min(7, Math.max(0, Math.trunc(workingDaysPerWeek ?? 5)))
  return WEEK_ORDER_FROM_MONDAY.slice(0, n).includes(dow)
}

// Map of day-of-month -> LeaveType, built from approved leave requests that
// overlap the given month, clipped to that month's boundaries up front (not
// filtered after the fact) so a leave record spanning years of iteration
// can't turn this into an unbounded scan. If more than one approved leave
// somehow covers the same day, UNPAID wins — a day is only ever treated as
// paid if every approved leave covering it agrees.
function buildLeaveDayMap(approvedLeaves, year, month) {
  const map = new Map()
  const monthStart = Date.UTC(year, month - 1, 1)
  const monthEnd = Date.UTC(year, month, 1) // exclusive
  const oneDay = 24 * 60 * 60 * 1000

  for (const leave of approvedLeaves) {
    const startTime = Date.UTC(
      leave.startDate.getUTCFullYear(),
      leave.startDate.getUTCMonth(),
      leave.startDate.getUTCDate()
    )
    const endTime = Date.UTC(
      leave.endDate.getUTCFullYear(),
      leave.endDate.getUTCMonth(),
      leave.endDate.getUTCDate()
    )
    if (endTime < startTime || endTime < monthStart || startTime >= monthEnd) continue // no overlap, or malformed range

    const clippedStart = Math.max(startTime, monthStart)
    const clippedEnd = Math.min(endTime, monthEnd - oneDay)

    for (let t = clippedStart; t <= clippedEnd; t += oneDay) {
      const day = new Date(t).getUTCDate()
      if (map.get(day) !== 'UNPAID') map.set(day, leave.type)
    }
  }

  return map
}

// Total working days in a month given a weekly working-day count, and how
// many of those are actually payable once attendance and approved leave are
// accounted for.
//
// Payability rules, in priority order:
// 1. A day covered by an APPROVED leave request is resolved by that leave's
//    type alone — PAID/SICK never dock pay, UNPAID always does. Any
//    Attendance row for that same day is ignored, so a stray ABSENT/HALF_DAY/
//    LEAVE row (e.g. no check-in expected while on approved leave) never
//    double-docks a day the leave already accounts for.
// 2. Otherwise: ABSENT docks a full day, HALF_DAY docks half a day. A LEAVE
//    row NOT backed by an approved leave request (no request at all, or only
//    a PENDING/REJECTED one) is treated the same as ABSENT — attendance
//    optimistically labeling a day "on leave" doesn't by itself justify pay;
//    only admin approval does, same rule as everywhere else in this system.
// PENDING/REJECTED leave requests are ignored entirely — only a confirmed,
// approved leave changes payability.
export function calculatePayableDays({
  workingDaysPerWeek,
  attendanceRows = [],
  leaveRequests = [],
  year,
  month,
}) {
  const daysInMonth = new Date(year, month, 0).getDate()
  const approvedLeaves = leaveRequests.filter((l) => l.status === 'APPROVED')
  const leaveDayMap = buildLeaveDayMap(approvedLeaves, year, month)

  let totalWorkingDays = 0
  let unpaidLeaveDays = 0
  const workingDays = new Set()

  for (let day = 1; day <= daysInMonth; day++) {
    const dow = new Date(year, month - 1, day).getDay() // 0=Sun..6=Sat
    if (!isWorkingDow(dow, workingDaysPerWeek)) continue

    totalWorkingDays++
    workingDays.add(day)
    if (leaveDayMap.get(day) === 'UNPAID') unpaidLeaveDays++
  }

  let absentDays = 0
  let halfDays = 0
  for (const a of attendanceRows) {
    if (!isInMonth(a.date, year, month)) continue // defensive: never trust a row outside the target month
    const day = a.date.getUTCDate()
    if (!workingDays.has(day)) continue // defensive: never dock a non-working day
    if (leaveDayMap.has(day)) continue // an approved leave already resolved this day

    if (a.status === 'ABSENT' || a.status === 'LEAVE') absentDays++
    else if (a.status === 'HALF_DAY') halfDays++
  }

  const payableDays = totalWorkingDays - unpaidLeaveDays - absentDays - halfDays * 0.5

  return { totalWorkingDays, payableDays, absentDays, halfDays, unpaidLeaveDays }
}
