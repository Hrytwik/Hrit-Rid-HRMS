import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { asyncHandler } from '../lib/asyncHandler.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireRole } from '../middleware/requireRole.js'
import { calculateSalary } from '../lib/payroll.js'

export const analyticsRouter = Router()
analyticsRouter.use(requireAuth)

const rangeSchema = z.object({
  employeeId: z.string().uuid().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
})

function scopedEmployeeId(req, requestedId) {
  // Admin can view anyone (or company-wide if omitted); an employee always
  // gets scoped to themselves regardless of what they pass in.
  return req.user.role === 'ADMIN' ? requestedId : req.user.id
}

// Live aggregate — counts per day/status, never cached, per idea.md.
analyticsRouter.get(
  '/attendance-trend',
  asyncHandler(async (req, res) => {
    const { employeeId, from, to } = rangeSchema.parse(req.query)
    const rows = await prisma.attendance.groupBy({
      by: ['date', 'status'],
      where: {
        employeeId: scopedEmployeeId(req, employeeId),
        ...(from || to ? { date: { ...(from && { gte: from }), ...(to && { lte: to }) } } : {}),
      },
      _count: true,
      orderBy: { date: 'asc' },
    })
    res.json(rows)
  })
)

analyticsRouter.get(
  '/leave-summary',
  asyncHandler(async (req, res) => {
    const { employeeId } = rangeSchema.parse(req.query)
    const scopedId = scopedEmployeeId(req, employeeId)

    const [allocations, approvedRequests] = await Promise.all([
      prisma.leaveAllocation.groupBy({
        by: ['type'],
        where: scopedId ? { employeeId: scopedId } : {},
        _sum: { allocatedDays: true },
      }),
      prisma.leaveRequest.findMany({
        where: { status: 'APPROVED', ...(scopedId && { employeeId: scopedId }) },
        select: { type: true, startDate: true, endDate: true },
      }),
    ])

    const spentByType = {}
    for (const r of approvedRequests) {
      const days = Math.round((r.endDate - r.startDate) / 86400000) + 1
      spentByType[r.type] = (spentByType[r.type] ?? 0) + days
    }

    res.json(
      allocations.map((a) => ({
        type: a.type,
        allocated: a._sum.allocatedDays ?? 0,
        spent: spentByType[a.type] ?? 0,
      }))
    )
  })
)

analyticsRouter.get(
  '/payroll-breakdown',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    // Sums the *computed* rupee value per category across every employee —
    // not raw component percentages, which wouldn't be a meaningful total.
    const structures = await prisma.salaryStructure.findMany({ include: { components: true } })
    const totals = {}
    for (const structure of structures) {
      const { components } = calculateSalary(structure)
      for (const c of components) {
        totals[c.category] = (totals[c.category] ?? 0) + c.computedValue
      }
    }
    res.json(Object.entries(totals).map(([category, total]) => ({ category, total })))
  })
)

analyticsRouter.get(
  '/activity',
  asyncHandler(async (req, res) => {
    const { employeeId } = rangeSchema.parse(req.query)
    const scopedId = scopedEmployeeId(req, employeeId)

    const rows = await prisma.activityLog.findMany({
      where: scopedId ? { subjectId: scopedId } : {},
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        actor: { select: { firstName: true, lastName: true } },
        subject: { select: { firstName: true, lastName: true } },
      },
    })
    res.json(rows)
  })
)
