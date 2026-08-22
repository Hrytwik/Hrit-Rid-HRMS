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

// `reportsTo` is a key into this same list (or 'admin') — resolved to a real
// managerId only after the referenced person exists, so leads are created
// in a first pass and everyone else in a second. Phone/office vary
// deliberately so the directory cards (and "Reports To" column) aren't
// empty across the board in a demo.
const LEADS = [
  {
    key: 'karthik',
    firstName: 'Karthik',
    lastName: 'Rao',
    department: 'Engineering',
    jobTitle: 'Engineering Manager',
    wage: 110000,
    phone: '+91 98450 11223',
    officeLocation: 'Bangalore HQ',
    reportsTo: 'admin',
  },
]

const EMPLOYEES = [
  {
    key: 'priya',
    firstName: 'Priya',
    lastName: 'Nair',
    department: 'Engineering',
    jobTitle: 'Backend Engineer',
    wage: 85000,
    phone: '+91 98765 43210',
    officeLocation: 'Bangalore HQ',
    reportsTo: 'karthik',
  },
  {
    key: 'rohan',
    firstName: 'Rohan',
    lastName: 'Mehta',
    department: 'Engineering',
    jobTitle: 'Frontend Engineer',
    wage: 80000,
    phone: '+91 90000 12345',
    officeLocation: 'Remote',
    reportsTo: 'karthik',
  },
  {
    key: 'meera',
    firstName: 'Meera',
    lastName: 'Iyer',
    department: 'Engineering',
    jobTitle: 'QA Engineer',
    wage: 78000,
    phone: '+91 99887 65432',
    officeLocation: 'Bangalore HQ',
    reportsTo: 'karthik',
  },
  {
    key: 'sara',
    firstName: 'Sara',
    lastName: 'Khan',
    department: 'Design',
    jobTitle: 'Product Designer',
    wage: 72000,
    phone: '+91 91234 56789',
    officeLocation: 'Mumbai Office',
    reportsTo: 'admin',
  },
  {
    key: 'arjun',
    firstName: 'Arjun',
    lastName: 'Verma',
    department: 'Sales',
    jobTitle: 'Sales Executive',
    wage: 60000,
    phone: '+91 90909 08080',
    officeLocation: 'Mumbai Office',
    reportsTo: 'admin',
  },
  {
    key: 'ananya',
    firstName: 'Ananya',
    lastName: 'Desai',
    department: 'Marketing',
    jobTitle: 'Marketing Specialist',
    wage: 65000,
    phone: '+91 93333 22221',
    officeLocation: 'Remote',
    reportsTo: 'admin',
  },
]

// Status pattern is phase-shifted per employee (via `personIndex`) so the
// same calendar day shows a genuine mix across the team instead of every
// employee sharing an identical attendance history — a flat "everyone was
// half-day on the same Tuesday" pattern reads as a company holiday, not
// individual variation, and leaves the dashboard's Team Status widget
// showing only ever 100% one status or another.
async function seedAttendance(employeeId, personIndex) {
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
    const status = statusPattern[(i + personIndex) % statusPattern.length]

    await prisma.attendance.create({
      data: {
        employeeId,
        date: dateOnly,
        status,
        checkIn: status === 'ABSENT' ? null : new Date(y, m, d, 9, 30),
        checkOut: status === 'ABSENT' ? null : new Date(y, m, d, 18, 30),
      },
    })
  }
}

async function createEmployee(spec, dateOfJoining, managerId) {
  const loginId = await generateLoginId(prisma, { ...spec, dateOfJoining })
  const passwordHash = await bcrypt.hash('Password@123', 10)

  return prisma.employee.create({
    data: {
      loginId,
      email: `${spec.firstName.toLowerCase()}.${spec.lastName.toLowerCase()}@dayflow.dev`,
      passwordHash,
      role: 'EMPLOYEE',
      firstName: spec.firstName,
      lastName: spec.lastName,
      department: spec.department,
      jobTitle: spec.jobTitle,
      phone: spec.phone,
      officeLocation: spec.officeLocation,
      dateOfJoining,
      workingDaysPerWeek: 5,
      managerId: managerId ?? null,
      salaryStructure: {
        create: { monthlyWage: spec.wage, components: { create: EARNING_COMPONENTS } },
      },
      leaveAllocations: {
        create: [
          { type: 'PAID', allocatedDays: 18, validFrom: new Date('2026-01-01'), validTo: new Date('2026-12-31'), grantedBy: 'seed' },
          { type: 'SICK', allocatedDays: 10, validFrom: new Date('2026-01-01'), validTo: new Date('2026-12-31'), grantedBy: 'seed' },
          { type: 'UNPAID', allocatedDays: 5, validFrom: new Date('2026-01-01'), validTo: new Date('2026-12-31'), grantedBy: 'seed' },
        ],
      },
    },
  })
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
      phone: '+91 90001 23456',
      officeLocation: 'Bangalore HQ',
      dateOfJoining: new Date('2026-01-01'),
      workingDaysPerWeek: 5,
    },
  })
  console.log(`Seeded admin: ${admin.loginId} / Admin@123`)

  const byKey = { admin }
  let personIndex = 0

  // Leads first — later hires' reportsTo can reference them.
  for (const spec of LEADS) {
    const joinDate = new Date('2026-01-01')
    const employee = await createEmployee(spec, joinDate, byKey[spec.reportsTo].id)
    byKey[spec.key] = employee
    await seedAttendance(employee.id, personIndex++)
    console.log(`Seeded lead: ${employee.loginId} (${employee.firstName} ${employee.lastName}) / Password@123`)
  }

  const employees = []
  for (const [i, spec] of EMPLOYEES.entries()) {
    const joinDate = new Date('2026-01-01')
    joinDate.setMonth(joinDate.getMonth() + i + 1)
    const employee = await createEmployee(spec, joinDate, byKey[spec.reportsTo].id)
    byKey[spec.key] = employee
    employees.push(employee)
    await seedAttendance(employee.id, personIndex++)
    console.log(`Seeded employee: ${employee.loginId} (${employee.firstName} ${employee.lastName}) / Password@123`)
  }

  // A handful of leave requests spanning every type/status combination, so
  // Time Off, Analytics, and the activity feed all have real variety on
  // first login — including one APPROVED unpaid request, the one case that
  // actually docks pay in the leave-aware payroll calculation.
  const pendingLeave = await prisma.leaveRequest.create({
    data: {
      employeeId: byKey.priya.id,
      type: 'SICK',
      startDate: new Date(),
      endDate: new Date(),
      remarks: 'Not feeling well.',
      status: 'PENDING',
    },
  })
  await prisma.activityLog.create({
    data: { type: 'LEAVE_REQUESTED', subjectId: byKey.priya.id, actorId: byKey.priya.id, message: 'Requested sick leave.' },
  })

  const paidStart = new Date()
  paidStart.setDate(paidStart.getDate() - 5)
  const paidEnd = new Date()
  paidEnd.setDate(paidEnd.getDate() - 4)
  await prisma.leaveRequest.create({
    data: {
      employeeId: byKey.rohan.id,
      type: 'PAID',
      startDate: paidStart,
      endDate: paidEnd,
      status: 'APPROVED',
      reviewedBy: admin.id,
      reviewedAt: new Date(),
    },
  })
  await prisma.activityLog.create({
    data: { type: 'LEAVE_APPROVED', subjectId: byKey.rohan.id, actorId: admin.id, message: 'Leave request approved.' },
  })

  const unpaidStart = new Date()
  unpaidStart.setDate(unpaidStart.getDate() - 3)
  await prisma.leaveRequest.create({
    data: {
      employeeId: byKey.arjun.id,
      type: 'UNPAID',
      startDate: unpaidStart,
      endDate: unpaidStart,
      remarks: 'Personal errand.',
      status: 'APPROVED',
      reviewedBy: admin.id,
      reviewedAt: new Date(),
    },
  })
  await prisma.activityLog.create({
    data: { type: 'LEAVE_APPROVED', subjectId: byKey.arjun.id, actorId: admin.id, message: 'Leave request approved.' },
  })

  const rejectedStart = new Date()
  rejectedStart.setDate(rejectedStart.getDate() - 10)
  await prisma.leaveRequest.create({
    data: {
      employeeId: byKey.ananya.id,
      type: 'SICK',
      startDate: rejectedStart,
      endDate: rejectedStart,
      remarks: 'Feeling under the weather.',
      status: 'REJECTED',
      adminComment: 'No sick note on file — please resubmit with documentation.',
      reviewedBy: admin.id,
      reviewedAt: new Date(),
    },
  })
  await prisma.activityLog.create({
    data: { type: 'LEAVE_REJECTED', subjectId: byKey.ananya.id, actorId: admin.id, message: 'Leave request rejected.' },
  })

  console.log(`Seeded ${1 + LEADS.length + employees.length} people (1 admin, ${LEADS.length} lead, ${employees.length} employees), 4 leave requests across PAID/SICK/UNPAID and PENDING/APPROVED/REJECTED.`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
