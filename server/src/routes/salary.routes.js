import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { asyncHandler } from '../lib/asyncHandler.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireRole } from '../middleware/requireRole.js'
import { logActivity } from '../lib/logActivity.js'
import { calculateSalary, calculatePayableDays } from '../lib/payroll.js'

export const salaryRouter = Router()
salaryRouter.use(requireAuth)

salaryRouter.get(
  '/:employeeId',
  asyncHandler(async (req, res) => {
    const isSelf = req.params.employeeId === req.user.id
    if (!isSelf && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'You can only view your own salary details.' } })
    }

    const [structure, employee] = await Promise.all([
      prisma.salaryStructure.findUnique({
        where: { employeeId: req.params.employeeId },
        include: { components: { orderBy: { sortOrder: 'asc' } } },
      }),
      prisma.employee.findUnique({ where: { id: req.params.employeeId } }),
    ])

    if (!structure || !employee) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'No salary structure set up for this employee yet.' } })
    }

    // "This month" is determined from the server's local calendar (the
    // business operates in one timezone), but the boundary Date objects used
    // to query the DB must be UTC-constructed: Attendance.date is a @db.Date
    // column that Prisma always round-trips as a UTC-midnight instant, so a
    // local-time `new Date(y, m, 1)` here would silently shift by a day on
    // any server timezone ahead of UTC (see payroll.js's isInMonth comment).
    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth() + 1
    const monthStart = new Date(Date.UTC(year, month - 1, 1))
    const monthEnd = new Date(Date.UTC(year, month, 1))
    const [attendanceRows, leaveRequests] = await Promise.all([
      prisma.attendance.findMany({
        where: { employeeId: req.params.employeeId, date: { gte: monthStart, lt: monthEnd } },
      }),
      prisma.leaveRequest.findMany({
        where: {
          employeeId: req.params.employeeId,
          status: 'APPROVED',
          startDate: { lt: monthEnd },
          endDate: { gte: monthStart },
        },
      }),
    ])

    const calculated = calculateSalary(structure)
    const payable = calculatePayableDays({
      workingDaysPerWeek: employee.workingDaysPerWeek,
      attendanceRows,
      leaveRequests,
      year,
      month,
    })

    res.json({ ...calculated, payableDays: payable })
  })
)

const componentSchema = z.object({
  name: z.string().min(1),
  type: z.enum(['FIXED', 'PERCENT_OF_WAGE', 'PERCENT_OF_BASIC', 'REMAINDER']),
  category: z.enum(['EARNING', 'PF_EMPLOYEE', 'PF_EMPLOYER', 'DEDUCTION']),
  value: z.number().nonnegative('Value cannot be negative.'),
  sortOrder: z.number().int().optional(),
})

const updateSalarySchema = z.object({
  monthlyWage: z.number().positive('Monthly wage must be greater than zero.'),
  components: z.array(componentSchema).min(1, 'At least one salary component is required.'),
})

salaryRouter.patch(
  '/:employeeId',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = updateSalarySchema.parse(req.body)

    // Every individual value being non-negative doesn't guarantee the
    // *derived* REMAINDER amount is — an oversized FIXED/PERCENT component
    // alone can push it negative (e.g. a ₹100,000 fixed allowance on a
    // ₹50,000 wage). Reuse the real calculator itself as a dry run rather
    // than re-deriving this rule separately and risking drift from the
    // actual math.
    const preview = calculateSalary({
      monthlyWage: data.monthlyWage,
      components: data.components.map((c, i) => ({ ...c, id: `preview-${i}` })),
    })
    const negativeRemainder = preview.components.find((c) => c.type === 'REMAINDER' && c.computedValue < 0)
    if (negativeRemainder) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: `These components add up to more than the monthly wage — "${negativeRemainder.name}" would be ₹${negativeRemainder.computedValue.toFixed(2)}.`,
          field: 'components',
        },
      })
    }

    const structure = await prisma.salaryStructure.upsert({
      where: { employeeId: req.params.employeeId },
      create: {
        employeeId: req.params.employeeId,
        monthlyWage: data.monthlyWage,
        components: { create: data.components },
      },
      update: {
        monthlyWage: data.monthlyWage,
        components: { deleteMany: {}, create: data.components },
      },
      include: { components: true },
    })

    await logActivity({
      type: 'SALARY_UPDATED',
      subjectId: req.params.employeeId,
      actorId: req.user.id,
      message: 'Salary structure updated.',
    })

    res.json(calculateSalary(structure))
  })
)
