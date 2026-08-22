// Express 4 doesn't catch rejected promises from async route handlers —
// wrap every handler with this so errors reach errorHandler.js.
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
