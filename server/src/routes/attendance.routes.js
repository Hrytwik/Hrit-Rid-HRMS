import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { asyncHandler } from '../lib/asyncHandler.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { logActivity } from '../lib/logActivity.js'

export const attendanceRouter = Router()
attendanceRouter.use(requireAuth)

// Attendance.date is a Postgres @db.Date column — Prisma always round-trips
// it as a UTC-midnight instant, so the value written here must be
// UTC-constructed. "Today" is still determined from the server's local
// calendar (the business operates in one timezone), only the Date object
// handed to Prisma needs to be UTC-anchored — a local `setHours(0,0,0,0)`
// silently persists the wrong calendar day on any server timezone ahead of
// UTC (every check-in lands on yesterday's date column).
function startOfToday() {
  const now = new Date()
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
}

attendanceRouter.post(
  '/check-in',
  asyncHandler(async (req, res) => {
    const date = startOfToday()
    const existing = await prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId: req.user.id, date } },
    })
    if (existing?.checkIn) {
      return res.status(409).json({ error: { code: 'ALREADY_CHECKED_IN', message: 'Already checked in today.' } })
    }

    const attendance = await prisma.attendance.upsert({
      where: { employeeId_date: { employeeId: req.user.id, date } },
      create: { employeeId: req.user.id, date, checkIn: new Date(), status: 'PRESENT' },
      update: { checkIn: new Date(), status: 'PRESENT' },
    })

    await logActivity({ type: 'CHECK_IN', subjectId: req.user.id, actorId: req.user.id, message: 'Checked in.' })
    res.json(attendance)
  })
)

attendanceRouter.post(
  '/check-out',
  asyncHandler(async (req, res) => {
    const date = startOfToday()
    const existing = await prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId: req.user.id, date } },
    })
    if (!existing?.checkIn) {
      return res.status(400).json({ error: { code: 'NOT_CHECKED_IN', message: 'Check in before checking out.' } })
    }

    const attendance = await prisma.attendance.update({
      where: { employeeId_date: { employeeId: req.user.id, date } },
      data: { checkOut: new Date() },
    })

    await logActivity({ type: 'CHECK_OUT', subjectId: req.user.id, actorId: req.user.id, message: 'Checked out.' })
    res.json(attendance)
  })
)

const listQuerySchema = z.object({
  employeeId: z.string().uuid().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
})

attendanceRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { employeeId, from, to } = listQuerySchema.parse(req.query)

    if (employeeId && employeeId !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'You can only view your own attendance.' } })
    }

    const where = {
      employeeId: req.user.role === 'ADMIN' ? employeeId : req.user.id,
      ...(from || to ? { date: { ...(from && { gte: from }), ...(to && { lte: to }) } } : {}),
    }

    const rows = await prisma.attendance.findMany({ where, orderBy: { date: 'desc' } })
    res.json(rows)
  })
)
