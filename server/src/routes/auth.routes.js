import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { asyncHandler } from '../lib/asyncHandler.js'
import { requireAuth } from '../middleware/requireAuth.js'

export const authRouter = Router()

const loginSchema = z.object({
  loginIdOrEmail: z.string().min(1, 'Enter your Login ID or email.'),
  password: z.string().min(1, 'Enter your password.'),
})

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 8 * 60 * 60 * 1000, // 8h
}

function toPublicUser(employee) {
  return {
    id: employee.id,
    loginId: employee.loginId,
    email: employee.email,
    firstName: employee.firstName,
    lastName: employee.lastName,
    role: employee.role,
    jobTitle: employee.jobTitle,
    profilePictureUrl: employee.profilePictureUrl,
  }
}

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { loginIdOrEmail, password } = loginSchema.parse(req.body)

    const employee = await prisma.employee.findFirst({
      where: { OR: [{ loginId: loginIdOrEmail }, { email: loginIdOrEmail }] },
    })

    const valid = employee && (await bcrypt.compare(password, employee.passwordHash))
    if (!valid) {
      return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Incorrect Login ID/email or password.' } })
    }

    const token = jwt.sign({ id: employee.id, role: employee.role }, process.env.JWT_SECRET, { expiresIn: '8h' })
    res.cookie('token', token, COOKIE_OPTIONS)
    res.json({ user: toPublicUser(employee) })
  })
)

authRouter.post('/logout', (req, res) => {
  res.clearCookie('token', COOKIE_OPTIONS)
  res.json({ ok: true })
})

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const employee = await prisma.employee.findUnique({ where: { id: req.user.id } })
    if (!employee) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } })
    res.json({ user: toPublicUser(employee) })
  })
)
