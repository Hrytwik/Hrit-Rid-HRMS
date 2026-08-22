import { ZodError } from 'zod'

// Consistent response shape per ARCHITECTURE.md: { error: { code, message, field? } }
export function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    const first = err.errors[0]
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: first?.message ?? 'Invalid input.',
        field: first?.path?.join('.'),
      },
    })
  }

  if (err.code === 'P2002') {
    // Prisma unique constraint violation
    return res.status(409).json({
      error: { code: 'CONFLICT', message: 'That value is already in use.', field: err.meta?.target?.[0] },
    })
  }

  console.error(err)
  res.status(err.status ?? 500).json({
    error: { code: err.code ?? 'INTERNAL_ERROR', message: err.message ?? 'Something went wrong.' },
  })
}
