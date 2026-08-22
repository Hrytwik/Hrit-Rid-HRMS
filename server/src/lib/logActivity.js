import { prisma } from './prisma.js'

// Append-only event log. Both tracks call this inline from their own
// mutations — see ARCHITECTURE.md. Never throws into the caller's request:
// a logging failure shouldn't fail the actual mutation.
export async function logActivity({ type, subjectId, actorId, message, metadata }) {
  try {
    await prisma.activityLog.create({
      data: { type, subjectId, actorId, message, metadata },
    })
  } catch (err) {
    console.error('logActivity failed', err)
  }
}
