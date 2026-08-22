import jwt from 'jsonwebtoken'

export function requireAuth(req, res, next) {
  const token = req.cookies?.token
  if (!token) {
    return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } })
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET)
    next()
  } catch {
    return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Session expired, please log in again.' } })
  }
}
