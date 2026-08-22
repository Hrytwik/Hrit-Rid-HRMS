import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { asyncHandler } from '../lib/asyncHandler.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { requireRole } from '../middleware/requireRole.js'
import { logActivity } from '../lib/logActivity.js'

export const leaveRouter = Router()
leaveRouter.use(requireAuth)

const listQuerySchema = z.object({
  employeeId: z.string().uuid().optional(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
})

leaveRouter.get(
  '/requests',
  asyncHandler(async (req, res) => {
    const { employeeId, status } = listQuerySchema.parse(req.query)
    if (employeeId && employeeId !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'You can only view your own time-off requests.' } })
    }

    const where = {
      employeeId: req.user.role === 'ADMIN' ? employeeId : req.user.id,
      ...(status && { status }),
    }
    const rows = await prisma.leaveRequest.findMany({ where, orderBy: { createdAt: 'desc' } })
    res.json(rows)
  })
)

const createRequestSchema = z.object({
  type: z.enum(['PAID', 'SICK', 'UNPAID']),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  remarks: z.string().optional(),
  attachmentUrl: z.string().url().optional(),
})

leaveRouter.post(
  '/requests',
  asyncHandler(async (req, res) => {
    const data = createRequestSchema.parse(req.body)
    if (data.endDate < data.startDate) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'End date must be on or after the start date.', field: 'endDate' } })
    }

    const request = await prisma.leaveRequest.create({ data: { ...data, employeeId: req.user.id } })
    await logActivity({
      type: 'LEAVE_REQUESTED',
      subjectId: req.user.id,
      actorId: req.user.id,
      message: `Requested ${data.type.toLowerCase()} leave.`,
    })
    res.status(201).json(request)
  })
)

const reviewSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  adminComment: z.string().optional(),
})

leaveRouter.patch(
  '/requests/:id',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = reviewSchema.parse(req.body)
    const request = await prisma.leaveRequest.update({
      where: { id: req.params.id },
      data: { ...data, reviewedBy: req.user.id, reviewedAt: new Date() },
    })

    await logActivity({
      type: data.status === 'APPROVED' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
      subjectId: request.employeeId,
      actorId: req.user.id,
      message: `Leave request ${data.status.toLowerCase()}.`,
    })
    res.json(request)
  })
)

leaveRouter.get(
  '/allocations',
  asyncHandler(async (req, res) => {
    const { employeeId } = listQuerySchema.parse(req.query)
    if (employeeId && employeeId !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'You can only view your own leave allocations.' } })
    }
    const where = { employeeId: req.user.role === 'ADMIN' ? employeeId : req.user.id }
    const rows = await prisma.leaveAllocation.findMany({ where, orderBy: { validFrom: 'desc' } })
    res.json(rows)
  })
)

const createAllocationSchema = z.object({
  employeeId: z.string().uuid(),
  type: z.enum(['PAID', 'SICK', 'UNPAID']),
  allocatedDays: z.number().positive(),
  validFrom: z.coerce.date(),
  validTo: z.coerce.date(),
})

leaveRouter.post(
  '/allocations',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const data = createAllocationSchema.parse(req.body)
    const allocation = await prisma.leaveAllocation.create({ data: { ...data, grantedBy: req.user.id } })
    res.status(201).json(allocation)
  })
)
