import bcrypt from 'bcryptjs'
import { prisma } from '../src/lib/prisma.js'
import { generateLoginId } from '../src/lib/loginId.js'

const EARNING_COMPONENTS = [
  { name: 'Basic', type: 'PERCENT_OF_WAGE', category: 'EARNING', value: 50, sortOrder: 0 },
  { name: 'House Rent Allowance', type: 'PERCENT_OF_BASIC', category: 'EARNING', value: 50, sortOrder: 1 },
  { name: 'Standard Allowance', type: 'PERCENT_OF_BASIC', category: 'EARNING', value: 20, sortOrder: 2 },
  { name: 'Performance Bonus', type: 'PERCENT_OF_BASIC', category: 'EARNING', value: 10, sortOrder: 3 },
  { name: 'Leave Travel Allowance', type: 'PERCENT_OF_BASIC', category: 'EARNING', value: 8.33, sortOrder: 4 },
  { name: 'Fixed Allowance', type: 'REMAINDER', category: 'EARNING', value: 0, sortOrder: 5 },
  { name: 'Provident Fund (Employee)', type: 'PERCENT_OF_BASIC', category: 'PF_EMPLOYEE', value: 12, sortOrder: 6 },
  { name: 'Provident Fund (Employer)', type: 'PERCENT_OF_BASIC', category: 'PF_EMPLOYER', value: 12, sortOrder: 7 },
  { name: 'Professional Tax', type: 'FIXED', category: 'DEDUCTION', value: 200, sortOrder: 8 },
]

const EMPLOYEES = [
  { firstName: 'Priya', lastName: 'Nair', department: 'Engineering', jobTitle: 'Backend Engineer', wage: 85000 },
  { firstName: 'Rohan', lastName: 'Mehta', department: 'Engineering', jobTitle: 'Frontend Engineer', wage: 80000 },
  { firstName: 'Sara', lastName: 'Khan', department: 'Design', jobTitle: 'Product Designer', wage: 72000 },
  { firstName: 'Arjun', lastName: 'Verma', department: 'Sales', jobTitle: 'Sales Executive', wage: 60000 },
]

async function createEmployeeWithData({ firstName, lastName, department, jobTitle, wage }, dateOfJoining) {
  const loginId = await generateLoginId(prisma, { firstName, lastName, dateOfJoining })
  const passwordHash = await bcrypt.hash('Password@123', 10)

  const employee = await prisma.employee.create({
    data: {
      loginId,
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@dayflow.dev`,
      passwordHash,
      role: 'EMPLOYEE',
      firstName,
      lastName,
      department,
      jobTitle,
      dateOfJoining,
      workingDaysPerWeek: 5,
      salaryStructure: {
        create: { monthlyWage: wage, components: { create: EARNING_COMPONENTS } },
      },
      leaveAllocations: {
        create: [
          { type: 'PAID', allocatedDays: 18, validFrom: new Date('2026-01-01'), validTo: new Date('2026-12-31'), grantedBy: 'seed' },
          { type: 'SICK', allocatedDays: 10, validFrom: new Date('2026-01-01'), validTo: new Date('2026-12-31'), grantedBy: 'seed' },
        ],
      },
    },
  })

  // Last 14 calendar days of attendance, weekends off, mostly present.
  // `date` is built as a UTC-midnight-normalized Date for the @db.Date
  // column, kept entirely separate from checkIn/checkOut — mutating a
  // shared Date object across both (setHours after using it as the date
  // value) drifts the stored calendar day by one under timezones ahead of
  // UTC, and collides with the adjacent day's row.
  const statusPattern = ['PRESENT', 'PRESENT', 'PRESENT', 'ABSENT', 'PRESENT', 'HALF_DAY', 'PRESENT']
  for (let i = 13; i >= 0; i--) {
    const day = new Date()
    day.setDate(day.getDate() - i)
    const dow = day.getDay()
    if (dow === 0 || dow === 6) continue // weekend

    const y = day.getFullYear()
    const m = day.getMonth()
    const d = day.getDate()
    const dateOnly = new Date(Date.UTC(y, m, d))
    const status = statusPattern[i % statusPattern.length]

    await prisma.attendance.create({
      data: {
        employeeId: employee.id,
        date: dateOnly,
        status,
        checkIn: status === 'ABSENT' ? null : new Date(y, m, d, 9, 30),
        checkOut: status === 'ABSENT' ? null : new Date(y, m, d, 18, 30),
      },
    })
  }

  return employee
}

async function main() {
  const adminPasswordHash = await bcrypt.hash('Admin@123', 10)
  const admin = await prisma.employee.create({
    data: {
      loginId: 'DFADUS20260001',
      email: 'admin@dayflow.dev',
      passwordHash: adminPasswordHash,
      role: 'ADMIN',
      firstName: 'Admin',
      lastName: 'User',
      department: 'Management',
      jobTitle: 'HR Officer',
      dateOfJoining: new Date('2026-01-01'),
      workingDaysPerWeek: 5,
    },
  })
  console.log(`Seeded admin: ${admin.loginId} / Admin@123`)

  const employees = []
  for (const [i, e] of EMPLOYEES.entries()) {
    const joinDate = new Date('2026-01-01')
    joinDate.setMonth(joinDate.getMonth() + i)
    const employee = await createEmployeeWithData(e, joinDate)
    employees.push(employee)
    console.log(`Seeded employee: ${employee.loginId} (${employee.firstName} ${employee.lastName}) / Password@123`)
  }

  // A couple of leave requests so Time Off and the analytics feed aren't empty on first login.
  const [priya, rohan] = employees
  const pendingLeave = await prisma.leaveRequest.create({
    data: {
      employeeId: priya.id,
      type: 'SICK',
      startDate: new Date(),
      endDate: new Date(),
      remarks: 'Not feeling well.',
      status: 'PENDING',
    },
  })
  await prisma.activityLog.create({
    data: {
      type: 'LEAVE_REQUESTED',
      subjectId: priya.id,
      actorId: priya.id,
      message: 'Requested sick leave.',
    },
  })

  const approvedStart = new Date()
  approvedStart.setDate(approvedStart.getDate() - 5)
  const approvedEnd = new Date()
  approvedEnd.setDate(approvedEnd.getDate() - 4)
  await prisma.leaveRequest.create({
    data: {
      employeeId: rohan.id,
      type: 'PAID',
      startDate: approvedStart,
      endDate: approvedEnd,
      status: 'APPROVED',
      reviewedBy: admin.id,
      reviewedAt: new Date(),
    },
  })
  await prisma.activityLog.create({
    data: {
      type: 'LEAVE_APPROVED',
      subjectId: rohan.id,
      actorId: admin.id,
      message: 'Leave request approved.',
    },
  })

  console.log(`Seeded ${employees.length} employees, 1 pending + 1 approved leave request.`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
