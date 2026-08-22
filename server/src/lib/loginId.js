// Login ID format: DF + first 2 letters of first name + first 2 letters of
// last name + 4-digit join year + 4-digit serial for that year.
// e.g. Hritwik Bali, joined 2026, 1st that year -> DFHRBA20260001
export async function generateLoginId(prisma, { firstName, lastName, dateOfJoining }) {
  const year = new Date(dateOfJoining).getFullYear()
  const initials = (firstName.slice(0, 2) + lastName.slice(0, 2)).toUpperCase().padEnd(4, 'X')

  const yearStart = new Date(`${year}-01-01T00:00:00.000Z`)
  const yearEnd = new Date(`${year + 1}-01-01T00:00:00.000Z`)
  const countThisYear = await prisma.employee.count({
    where: { dateOfJoining: { gte: yearStart, lt: yearEnd } },
  })

  const serial = String(countThisYear + 1).padStart(4, '0')
  return `DF${initials}${year}${serial}`
}
