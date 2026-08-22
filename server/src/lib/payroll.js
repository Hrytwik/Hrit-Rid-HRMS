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

// Total working days in a month given a weekly working-day count. Assumes
// Mon-Fri are the working days when workingDaysPerWeek is 5 (the common
// case) and Mon-Sat when 6; falls back to a 7-day proportion otherwise.
// TODO(Track B): cross-reference LeaveRequest.type to only dock UNPAID leave
// days from payable days — this scaffold only docks ABSENT/HALF_DAY from
// Attendance directly.
export function calculatePayableDays({ workingDaysPerWeek, attendanceRows, year, month }) {
  const daysInMonth = new Date(year, month, 0).getDate()
  let totalWorkingDays = 0

  for (let day = 1; day <= daysInMonth; day++) {
    const dow = new Date(year, month - 1, day).getDay() // 0=Sun..6=Sat
    const isWorkingDay =
      workingDaysPerWeek >= 6 ? dow !== 0 : workingDaysPerWeek === 5 ? dow >= 1 && dow <= 5 : true
    if (isWorkingDay) totalWorkingDays++
  }

  const absentDays = attendanceRows.filter((a) => a.status === 'ABSENT').length
  const halfDays = attendanceRows.filter((a) => a.status === 'HALF_DAY').length

  const payableDays = totalWorkingDays - absentDays - halfDays * 0.5

  return { totalWorkingDays, payableDays, absentDays, halfDays }
}
