import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TimeOffPage from './TimeOffPage'
import { listLeaveRequests, createLeaveRequest, reviewLeaveRequest } from '../api/leave'
import { useAuth } from '../context/AuthContext'

vi.mock('../api/leave')
vi.mock('../context/AuthContext')

const PENDING_ROW = {
  id: 'r1',
  employeeId: 'e1',
  type: 'PAID',
  startDate: '2026-08-10T00:00:00.000Z',
  endDate: '2026-08-12T00:00:00.000Z',
  remarks: 'Family trip',
  status: 'PENDING',
  employee: { firstName: 'Priya', lastName: 'Nair' },
}

const APPROVED_ROW = {
  ...PENDING_ROW,
  id: 'r2',
  status: 'APPROVED',
  employee: { firstName: 'Rohan', lastName: 'Mehta' },
}

function mockAuth(role) {
  useAuth.mockReturnValue({ user: { id: 'e1', role } })
}

describe('TimeOffPage', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('opens the request modal and submits a correctly-typed payload', async () => {
    mockAuth('EMPLOYEE')
    listLeaveRequests.mockResolvedValue([])
    createLeaveRequest.mockResolvedValue({ ...PENDING_ROW })
    const user = userEvent.setup()

    render(<TimeOffPage />)
    await user.click(screen.getByRole('button', { name: /request time off/i }))

    await user.type(screen.getByLabelText(/start date/i), '2026-08-10')
    await user.type(screen.getByLabelText(/end date/i), '2026-08-12')
    await user.type(screen.getByLabelText(/remarks/i), 'Family trip')
    await user.click(screen.getByRole('button', { name: /^submit$/i }))

    await waitFor(() => expect(createLeaveRequest).toHaveBeenCalledTimes(1))
    expect(createLeaveRequest).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'PAID', startDate: '2026-08-10', endDate: '2026-08-12', remarks: 'Family trip' })
    )
  })

  it('blocks submission client-side when the end date is before the start date', async () => {
    mockAuth('EMPLOYEE')
    listLeaveRequests.mockResolvedValue([])
    const user = userEvent.setup()

    render(<TimeOffPage />)
    await user.click(screen.getByRole('button', { name: /request time off/i }))
    await user.type(screen.getByLabelText(/start date/i), '2026-08-12')
    await user.type(screen.getByLabelText(/end date/i), '2026-08-10')
    await user.click(screen.getByRole('button', { name: /^submit$/i }))

    expect(await screen.findByText(/end date must be on or after/i)).toBeInTheDocument()
    expect(createLeaveRequest).not.toHaveBeenCalled()
  })

  it('only shows the attachment field for SICK leave', async () => {
    mockAuth('EMPLOYEE')
    listLeaveRequests.mockResolvedValue([])
    const user = userEvent.setup()

    render(<TimeOffPage />)
    await user.click(screen.getByRole('button', { name: /request time off/i }))
    expect(screen.queryByLabelText(/attachment/i)).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText(/time off type/i), 'SICK')
    expect(screen.getByLabelText(/attachment/i)).toBeInTheDocument()
  })

  it('never fires more than one request on a rapid double-click submit', async () => {
    mockAuth('EMPLOYEE')
    listLeaveRequests.mockResolvedValue([])
    let resolveCreate
    createLeaveRequest.mockImplementation(() => new Promise((r) => { resolveCreate = r }))
    const user = userEvent.setup()

    render(<TimeOffPage />)
    await user.click(screen.getByRole('button', { name: /request time off/i }))
    await user.type(screen.getByLabelText(/start date/i), '2026-08-10')
    await user.type(screen.getByLabelText(/end date/i), '2026-08-12')

    const submitBtn = screen.getByRole('button', { name: /^submit$/i })
    submitBtn.click()
    submitBtn.click()
    resolveCreate({ ...PENDING_ROW })

    await waitFor(() => expect(createLeaveRequest).toHaveBeenCalledTimes(1))
  })

  it('shows an Employee column and Approve/Reject buttons for admins, only on PENDING rows', async () => {
    mockAuth('ADMIN')
    listLeaveRequests.mockResolvedValue([PENDING_ROW, APPROVED_ROW])

    render(<TimeOffPage />)
    await waitFor(() => expect(screen.getByText('Priya Nair')).toBeInTheDocument())

    expect(screen.getAllByRole('button', { name: /^approve$/i })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: /^reject$/i })).toHaveLength(1)
  })

  it('never shows Approve/Reject buttons or an Employee column for a non-admin', async () => {
    mockAuth('EMPLOYEE')
    listLeaveRequests.mockResolvedValue([PENDING_ROW])

    render(<TimeOffPage />)
    await waitFor(() => expect(screen.getByText('PAID')).toBeInTheDocument())

    expect(screen.queryByRole('button', { name: /^approve$/i })).not.toBeInTheDocument()
    expect(screen.queryByText('Priya Nair')).not.toBeInTheDocument()
  })

  it('approving a request opens a confirm modal and submits APPROVED with an optional comment', async () => {
    mockAuth('ADMIN')
    listLeaveRequests.mockResolvedValue([PENDING_ROW])
    reviewLeaveRequest.mockResolvedValue({ ...PENDING_ROW, status: 'APPROVED' })
    const user = userEvent.setup()

    render(<TimeOffPage />)
    await waitFor(() => expect(screen.getByText('Priya Nair')).toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: /^approve$/i }))
    await user.type(screen.getByLabelText(/comment/i), 'Enjoy!')
    await user.click(screen.getByRole('button', { name: /confirm approve/i }))

    await waitFor(() => expect(reviewLeaveRequest).toHaveBeenCalledWith('r1', { status: 'APPROVED', adminComment: 'Enjoy!' }))
  })

  it('rejecting a request submits REJECTED', async () => {
    mockAuth('ADMIN')
    listLeaveRequests.mockResolvedValue([PENDING_ROW])
    reviewLeaveRequest.mockResolvedValue({ ...PENDING_ROW, status: 'REJECTED' })
    const user = userEvent.setup()

    render(<TimeOffPage />)
    await waitFor(() => expect(screen.getByText('Priya Nair')).toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: /^reject$/i }))
    await user.click(screen.getByRole('button', { name: /confirm reject/i }))

    await waitFor(() => expect(reviewLeaveRequest).toHaveBeenCalledWith('r1', { status: 'REJECTED', adminComment: undefined }))
  })
})
