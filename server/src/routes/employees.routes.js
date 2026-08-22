import { Router } from 'express'
import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { asyncHandler } from '../lib/asyncHandler.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireRole } from '../middleware/requireRole.js'
import { generateLoginId } from '../lib/loginId.js'
import { logActivity } from '../lib/logActivity.js'
import { isWorkingDow } from '../lib/payroll.js'

export const employeesRouter = Router()
employeesRouter.use(requireAuth)

// Same UTC-construction requirement as attendance.routes.js's startOfToday()
// — Attendance.date is @db.Date, so the query boundary must be UTC-anchored
// or this silently reads the wrong day's row on any server timezone ahead of
// UTC (dashboard would show yesterday's status as "today").
function todayRange() {
  const now = new Date()
  const start = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
  const end = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 1))
  return { start, end }
}

// List view for the dashboard cards — everyone can see the directory,
// with today's attendance status per employee for the StatusDot.
employeesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { start, end } = todayRange()
    const employees = await prisma.employee.findMany({
      orderBy: { firstName: 'asc' },
      include: {
        attendances: { where: { date: { gte: start, lt: end } }, take: 1 },
        manager: { select: { firstName: true, lastName: true } },
      },
    })

    // A missing row for today isn't necessarily an absence — on a
    // non-working day (per that employee's own schedule) it just means
    // nobody expected them to check in, which is what OFF is for.
    const todayDow = new Date().getDay()

    // Directory-level fields only — work contact info, like a company
    // phonebook. Anything private (personal email, address, DOB, salary)
    // stays behind GET /:id's self-or-admin check.
    res.json(
      employees.map((e) => ({
        id: e.id,
        firstName: e.firstName,
        lastName: e.lastName,
        jobTitle: e.jobTitle,
        department: e.department,
        officeLocation: e.officeLocation,
        email: e.email,
        phone: e.phone,
        profilePictureUrl: e.profilePictureUrl,
        managerName: e.manager ? `${e.manager.firstName} ${e.manager.lastName}` : null,
        todayStatus:
          e.attendances[0]?.status ?? (isWorkingDow(todayDow, e.workingDaysPerWeek) ? 'ABSENT' : 'OFF'),
      }))
    )
  })
)

employeesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const isSelf = req.params.id === req.user.id
    if (!isSelf && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'You can only view your own full profile.' } })
    }

    const employee = await prisma.employee.findUnique({
      where: { id: req.params.id },
      omit: { passwordHash: true, twoFactorSecret: true },
    })
    if (!employee) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Employee not found.' } })
    res.json(employee)
  })
)

const createEmployeeSchema = z.object({
  firstName: z.string().min(1, 'First name is required.'),
  lastName: z.string().min(1, 'Last name is required.'),
  email: z.string().email('Enter a valid email address.'),
  dateOfJoining: z.coerce.date(),
  jobTitle: z.string().optional(),
  department: z.string().optional(),
  workingDaysPerWeek: z.number().int().min(1).max(7).optional(),
})

employeesRouter.post(
  '/',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = createEmployeeSchema.parse(req.body)
    const loginId = await generateLoginId(prisma, data)
    const tempPassword = crypto.randomBytes(6).toString('base64url')
    const passwordHash = await bcrypt.hash(tempPassword, 10)

    const employee = await prisma.employee.create({
      data: { ...data, loginId, passwordHash },
    })

    await logActivity({
      type: 'EMPLOYEE_CREATED',
      subjectId: employee.id,
      actorId: req.user.id,
      message: `${employee.firstName} ${employee.lastName} was added to the directory.`,
    })

    // Shown once — admin relays this to the employee, per ARCHITECTURE.md.
    res.status(201).json({ employee: { ...employee, passwordHash: undefined, twoFactorSecret: undefined }, loginId, tempPassword })
  })
)

const selfEditSchema = z.object({
  phone: z.string().optional(),
  address: z.string().optional(),
  // An untouched field arrives from the form as '', not undefined —
  // .url() alone rejects that as invalid, so it has to be an accepted
  // "not set" value too, then normalized to null for storage.
  profilePictureUrl: z.union([z.string().url(), z.literal('')]).optional(),
})

employeesRouter.patch(
  '/me',
  asyncHandler(async (req, res) => {
    const data = selfEditSchema.parse(req.body)
    if (data.profilePictureUrl === '') data.profilePictureUrl = null
    const employee = await prisma.employee.update({ where: { id: req.user.id }, data })
    await logActivity({
      type: 'PROFILE_UPDATED',
      subjectId: employee.id,
      actorId: req.user.id,
      message: 'Updated their profile.',
    })
    res.json({ ...employee, passwordHash: undefined, twoFactorSecret: undefined })
  })
)

const adminEditSchema = createEmployeeSchema.partial().extend({
  managerId: z.string().uuid().nullable().optional(),
  officeLocation: z.string().optional(),
  about: z.string().optional(),
  whatILoveAboutJob: z.string().optional(),
  interestsAndHobbies: z.string().optional(),
})

employeesRouter.patch(
  '/:id',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = adminEditSchema.parse(req.body)
    const employee = await prisma.employee.update({ where: { id: req.params.id }, data })
    await logActivity({
      type: 'PROFILE_UPDATED',
      subjectId: employee.id,
      actorId: req.user.id,
      message: `${req.user.id === employee.id ? 'Updated their' : "An admin updated the employee's"} profile.`,
    })
    res.json({ ...employee, passwordHash: undefined, twoFactorSecret: undefined })
  })
)
