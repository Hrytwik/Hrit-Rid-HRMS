import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'
import { authRouter } from './routes/auth.routes.js'
import { employeesRouter } from './routes/employees.routes.js'
import { attendanceRouter } from './routes/attendance.routes.js'
import { leaveRouter } from './routes/leave.routes.js'
import { salaryRouter } from './routes/salary.routes.js'
import { analyticsRouter } from './routes/analytics.routes.js'
import { errorHandler } from './middleware/errorHandler.js'

export const app = express()

app.use(cors({ origin: process.env.CLIENT_ORIGIN, credentials: true }))
app.use(cookieParser())
app.use(express.json())

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 })
app.use('/api/auth/login', loginLimiter)

app.use('/api/auth', authRouter)
app.use('/api/employees', employeesRouter)
app.use('/api/attendance', attendanceRouter)
app.use('/api/leave', leaveRouter)
app.use('/api/salary', salaryRouter)
app.use('/api/analytics', analyticsRouter)

app.use((req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } })
})

app.use(errorHandler)
