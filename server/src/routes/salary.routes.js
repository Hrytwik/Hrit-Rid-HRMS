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

    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1)
    const attendanceRows = await prisma.attendance.findMany({
      where: { employeeId: req.params.employeeId, date: { gte: monthStart, lt: monthEnd } },
    })

    const calculated = calculateSalary(structure)
    const payable = calculatePayableDays({
      workingDaysPerWeek: employee.workingDaysPerWeek,
      attendanceRows,
      year: now.getFullYear(),
      month: now.getMonth() + 1,
    })

    res.json({ ...calculated, payableDays: payable })
  })
)

const componentSchema = z.object({
  name: z.string().min(1),
  type: z.enum(['FIXED', 'PERCENT_OF_WAGE', 'PERCENT_OF_BASIC', 'REMAINDER']),
  category: z.enum(['EARNING', 'PF_EMPLOYEE', 'PF_EMPLOYER', 'DEDUCTION']),
  value: z.number(),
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
