import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AttendancePage from './AttendancePage'
import { listAttendance } from '../api/attendance'
import { useAuth } from '../context/AuthContext'

vi.mock('../api/attendance')
vi.mock('../context/AuthContext')

const ROWS = [
  { date: '2026-08-03T00:00:00.000Z', checkIn: '2026-08-03T09:00:00.000Z', checkOut: '2026-08-03T17:00:00.000Z', status: 'PRESENT' },
  { date: '2026-08-04T00:00:00.000Z', checkIn: null, checkOut: null, status: 'ABSENT' },
]

describe('AttendancePage', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("requests only the viewer's own attendance, even for an admin", async () => {
    useAuth.mockReturnValue({ user: { id: 'admin-1', role: 'ADMIN' } })
    listAttendance.mockResolvedValue(ROWS)

    render(<AttendancePage />)

    await waitFor(() => expect(listAttendance).toHaveBeenCalledWith({ employeeId: 'admin-1' }))
  })

  it('switches to a weekly aggregated view showing status tallies and total hours', async () => {
    useAuth.mockReturnValue({ user: { id: 'e1', role: 'EMPLOYEE' } })
    listAttendance.mockResolvedValue(ROWS)
    const user = userEvent.setup()

    render(<AttendancePage />)
    await waitFor(() => expect(screen.getAllByText('PRESENT')).toHaveLength(1))

    await user.click(screen.getByRole('button', { name: /weekly/i }))

    expect(screen.getByText('8.0')).toBeInTheDocument() // total hours for the one worked day
    // one present, one absent, both same week -> tallies of 1 each
    const row = screen.getByText('8.0').closest('tr')
    expect(row).toHaveTextContent('1') // present count appears somewhere in the row
  })
})
