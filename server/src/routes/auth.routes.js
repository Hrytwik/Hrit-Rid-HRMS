import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { asyncHandler } from '../lib/asyncHandler.js'
import { requireAuth } from '../middleware/requireAuth.js'
import { generateSecret, verifyCode, generateQrCode } from '../lib/twoFactor.js'

export const authRouter = Router()

const loginSchema = z.object({
  loginIdOrEmail: z.string().min(1, 'Enter your Login ID or email.'),
  password: z.string().min(1, 'Enter your password.'),
})

const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 8 * 60 * 60 * 1000, // 8h
}

const PENDING_2FA_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 5 * 60 * 1000, // 5min — just long enough to type a 6-digit code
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
    twoFactorEnabled: employee.twoFactorEnabled,
  }
}

function issueSession(res, employee) {
  const token = jwt.sign({ id: employee.id, role: employee.role }, process.env.JWT_SECRET, { expiresIn: '8h' })
  res.cookie('token', token, SESSION_COOKIE_OPTIONS)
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

    if (employee.twoFactorEnabled) {
      const pendingToken = jwt.sign({ id: employee.id, purpose: '2fa-pending' }, process.env.JWT_SECRET, { expiresIn: '5m' })
      res.cookie('twofa_pending', pendingToken, PENDING_2FA_COOKIE_OPTIONS)
      return res.json({ requires2FA: true })
    }

    issueSession(res, employee)
    res.json({ user: toPublicUser(employee) })
  })
)

const verify2FASchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app.'),
})

authRouter.post(
  '/2fa/verify',
  asyncHandler(async (req, res) => {
    const { code } = verify2FASchema.parse(req.body)
    const pendingToken = req.cookies?.twofa_pending

    if (!pendingToken) {
      return res.status(401).json({ error: { code: 'NO_PENDING_LOGIN', message: 'Log in again to continue.' } })
    }

    let payload
    try {
      payload = jwt.verify(pendingToken, process.env.JWT_SECRET)
    } catch {
      return res.status(401).json({ error: { code: 'EXPIRED', message: 'That code expired — log in again.' } })
    }
    if (payload.purpose !== '2fa-pending') {
      return res.status(401).json({ error: { code: 'INVALID', message: 'Log in again to continue.' } })
    }

    const employee = await prisma.employee.findUnique({ where: { id: payload.id } })
    if (!employee?.twoFactorEnabled || !verifyCode(employee.twoFactorSecret, code)) {
      return res.status(401).json({ error: { code: 'INVALID_CODE', message: 'Incorrect code. Check your authenticator app and try again.' } })
    }

    res.clearCookie('twofa_pending', PENDING_2FA_COOKIE_OPTIONS)
    issueSession(res, employee)
    res.json({ user: toPublicUser(employee) })
  })
)

authRouter.post('/logout', (req, res) => {
  res.clearCookie('token', SESSION_COOKIE_OPTIONS)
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

// --- 2FA setup/enable/disable, for an already-authenticated user managing
// their own account (Security section of their profile). ---

authRouter.post(
  '/2fa/setup',
  requireAuth,
  asyncHandler(async (req, res) => {
    const employee = await prisma.employee.findUnique({ where: { id: req.user.id } })
    if (employee.twoFactorEnabled) {
      return res.status(409).json({ error: { code: 'ALREADY_ENABLED', message: 'Two-factor authentication is already on.' } })
    }

    const secret = generateSecret()
    await prisma.employee.update({ where: { id: req.user.id }, data: { twoFactorSecret: secret } })
    const qrCodeDataUrl = await generateQrCode(secret, employee.email)
    res.json({ qrCodeDataUrl, secret })
  })
)

const enable2FASchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app.'),
})

authRouter.post(
  '/2fa/enable',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { code } = enable2FASchema.parse(req.body)
    const employee = await prisma.employee.findUnique({ where: { id: req.user.id } })

    if (!employee.twoFactorSecret) {
      return res.status(400).json({ error: { code: 'NOT_STARTED', message: 'Start setup first to get a QR code.' } })
    }
    if (!verifyCode(employee.twoFactorSecret, code)) {
      return res.status(400).json({ error: { code: 'INVALID_CODE', message: 'Incorrect code. Check your authenticator app and try again.', field: 'code' } })
    }

    await prisma.employee.update({ where: { id: req.user.id }, data: { twoFactorEnabled: true } })
    res.json({ twoFactorEnabled: true })
  })
)

authRouter.post(
  '/2fa/disable',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { code } = enable2FASchema.parse(req.body)
    const employee = await prisma.employee.findUnique({ where: { id: req.user.id } })

    if (!employee.twoFactorEnabled || !verifyCode(employee.twoFactorSecret, code)) {
      return res.status(400).json({ error: { code: 'INVALID_CODE', message: 'Incorrect code.', field: 'code' } })
    }

    await prisma.employee.update({ where: { id: req.user.id }, data: { twoFactorEnabled: false, twoFactorSecret: null } })
    res.json({ twoFactorEnabled: false })
  })
)
