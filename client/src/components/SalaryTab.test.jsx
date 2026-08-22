import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SalaryTab from './SalaryTab'
import { getSalary, updateSalary } from '../api/salary'
import { useAuth } from '../context/AuthContext'

vi.mock('../api/salary')
vi.mock('../context/AuthContext')

// Mirrors the real GET /api/salary/:id response shape (payroll.js's
// calculateSalary + calculatePayableDays). `components[].value` is a string
// here on purpose — Prisma Decimal fields serialize to strings over JSON,
// so the component must handle that, not assume it's already a number.
const SAMPLE_SALARY = {
  wage: 50000,
  basic: 25000,
  totalEarnings: 50000,
  pfEmployee: 3000,
  pfEmployer: 3000,
  deductions: 200,
  netPay: 46800,
  components: [
    { id: 'c1', name: 'Basic', type: 'PERCENT_OF_WAGE', category: 'EARNING', value: '50.00', computedValue: 25000, sortOrder: 0 },
    { id: 'c2', name: 'House Rent Allowance', type: 'PERCENT_OF_BASIC', category: 'EARNING', value: '50.00', computedValue: 12500, sortOrder: 1 },
  ],
  payableDays: { totalWorkingDays: 21, payableDays: 20, absentDays: 1, halfDays: 0, unpaidLeaveDays: 0 },
}

function mockAuth(role) {
  useAuth.mockReturnValue({ user: { id: 'u1', role } })
}

describe('SalaryTab', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('shows a loading state, then the fetched salary breakdown', async () => {
    mockAuth('EMPLOYEE')
    getSalary.mockResolvedValue(SAMPLE_SALARY)

    render(<SalaryTab employeeId="e1" />)
    expect(screen.getByText(/loading/i)).toBeInTheDocument()

    await waitFor(() => expect(screen.getByText(/₹50,000\.00/)).toBeInTheDocument())
    expect(screen.getByText(/₹46,800\.00/)).toBeInTheDocument() // net pay
    expect(screen.getByText('House Rent Allowance')).toBeInTheDocument()
    expect(screen.getByText(/₹12,500\.00/)).toBeInTheDocument() // HRA computed amount
    expect(screen.getByText((_, node) => node?.textContent === '20 / 21')).toBeInTheDocument() // payable days
  })

  it('does not show an Edit control for a non-admin viewer', async () => {
    mockAuth('EMPLOYEE')
    getSalary.mockResolvedValue(SAMPLE_SALARY)

    render(<SalaryTab employeeId="e1" />)
    await waitFor(() => expect(screen.queryByText(/loading/i)).not.toBeInTheDocument())

    expect(screen.queryByRole('button', { name: /edit/i })).not.toBeInTheDocument()
  })

  it('shows an Edit control for an admin, opening the editable form', async () => {
    mockAuth('ADMIN')
    getSalary.mockResolvedValue(SAMPLE_SALARY)
    const user = userEvent.setup()

    render(<SalaryTab employeeId="e1" />)
    await waitFor(() => expect(screen.queryByText(/loading/i)).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: /edit salary structure/i }))

    // Pre-filled from the fetched data, and the Decimal-as-string "50.00"
    // must show as a plain editable number, not literally "50.00" mangled.
    expect(screen.getByDisplayValue('50000')).toBeInTheDocument() // monthly wage
    expect(screen.getByDisplayValue('Basic')).toBeInTheDocument()
    expect(screen.getByDisplayValue('House Rent Allowance')).toBeInTheDocument()
  })

  it('shows a setup prompt (not a crash) when the employee has no salary structure yet, for an admin', async () => {
    mockAuth('ADMIN')
    getSalary.mockRejectedValue({ response: { status: 404 } })

    render(<SalaryTab employeeId="e1" />)
    await waitFor(() => expect(screen.getByText(/no salary structure set up/i)).toBeInTheDocument())
    expect(screen.getByRole('button', { name: /set up salary/i })).toBeInTheDocument()
  })

  it('shows a neutral message (no setup affordance) for a non-admin with no salary structure yet', async () => {
    mockAuth('EMPLOYEE')
    getSalary.mockRejectedValue({ response: { status: 404 } })

    render(<SalaryTab employeeId="e1" />)
    await waitFor(() => expect(screen.getByText(/haven.t been set up/i)).toBeInTheDocument())
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('blocks submission client-side when monthly wage is not positive', async () => {
    mockAuth('ADMIN')
    getSalary.mockResolvedValue(SAMPLE_SALARY)
    const user = userEvent.setup()

    render(<SalaryTab employeeId="e1" />)
    await waitFor(() => expect(screen.queryByText(/loading/i)).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: /edit salary structure/i }))

    const wageInput = screen.getByDisplayValue('50000')
    await user.clear(wageInput)
    await user.type(wageInput, '0')
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    expect(await screen.findByText(/greater than zero/i)).toBeInTheDocument()
    expect(updateSalary).not.toHaveBeenCalled()
  })

  it('blocks submission client-side when a component value is negative', async () => {
    mockAuth('ADMIN')
    getSalary.mockResolvedValue(SAMPLE_SALARY)
    const user = userEvent.setup()

    render(<SalaryTab employeeId="e1" />)
    await waitFor(() => expect(screen.queryByText(/loading/i)).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: /edit salary structure/i }))

    // Both sample components have value "50.00" -> normalized to "50", so
    // this must disambiguate rather than assume a single match.
    const basicValueInput = screen.getAllByDisplayValue('50')[0]
    await user.clear(basicValueInput)
    await user.type(basicValueInput, '-50')
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    expect(await screen.findByText(/cannot be negative/i)).toBeInTheDocument()
    expect(updateSalary).not.toHaveBeenCalled()
  })

  it('submits a correctly-typed numeric payload on save, converting the Decimal-string values back to numbers', async () => {
    mockAuth('ADMIN')
    getSalary.mockResolvedValue(SAMPLE_SALARY)
    updateSalary.mockResolvedValue({ ...SAMPLE_SALARY, wage: 55000 })
    const user = userEvent.setup()

    render(<SalaryTab employeeId="e1" />)
    await waitFor(() => expect(screen.queryByText(/loading/i)).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: /edit salary structure/i }))

    const wageInput = screen.getByDisplayValue('50000')
    await user.clear(wageInput)
    await user.type(wageInput, '55000')
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => expect(updateSalary).toHaveBeenCalledTimes(1))
    const [calledEmployeeId, payload] = updateSalary.mock.calls[0]
    expect(calledEmployeeId).toBe('e1')
    expect(payload.monthlyWage).toBe(55000)
    expect(typeof payload.monthlyWage).toBe('number')
    expect(payload.components).toHaveLength(2)
    for (const c of payload.components) {
      expect(typeof c.value).toBe('number')
    }
    expect(payload.components[0]).toMatchObject({ name: 'Basic', type: 'PERCENT_OF_WAGE', category: 'EARNING', value: 50 })
  })

  it('never fires more than one save on a rapid double-click, even before the first request resolves', async () => {
    mockAuth('ADMIN')
    getSalary.mockResolvedValue(SAMPLE_SALARY)
    let resolveUpdate
    updateSalary.mockImplementation(() => new Promise((resolve) => { resolveUpdate = resolve }))
    const user = userEvent.setup()

    render(<SalaryTab employeeId="e1" />)
    await waitFor(() => expect(screen.queryByText(/loading/i)).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: /edit salary structure/i }))

    const saveBtn = screen.getByRole('button', { name: /^save$/i })
    // Two synchronous clicks, deliberately not awaiting React's render cycle
    // in between — this is what a real fast double-click looks like from
    // the DOM's perspective. `disabled={saving}` alone can't catch this
    // because state updates aren't synchronous.
    saveBtn.click()
    saveBtn.click()

    resolveUpdate(SAMPLE_SALARY)
    await waitFor(() => expect(updateSalary).toHaveBeenCalledTimes(1))
  })

  it('blocks submission client-side when every component row has been removed', async () => {
    mockAuth('ADMIN')
    getSalary.mockResolvedValue(SAMPLE_SALARY)
    const user = userEvent.setup()

    render(<SalaryTab employeeId="e1" />)
    await waitFor(() => expect(screen.queryByText(/loading/i)).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: /edit salary structure/i }))

    while (screen.queryAllByRole('button', { name: /^Remove component/i }).length > 0) {
      await user.click(screen.getAllByRole('button', { name: /^Remove component/i })[0])
    }
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    expect(await screen.findByText(/at least one salary component/i)).toBeInTheDocument()
    expect(updateSalary).not.toHaveBeenCalled()
  })

  it('shows the server-provided error message when saving fails', async () => {
    mockAuth('ADMIN')
    getSalary.mockResolvedValue(SAMPLE_SALARY)
    updateSalary.mockRejectedValue({ response: { data: { error: { message: 'Components must sum correctly.' } } } })
    const user = userEvent.setup()

    render(<SalaryTab employeeId="e1" />)
    await waitFor(() => expect(screen.queryByText(/loading/i)).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: /edit salary structure/i }))
    await user.click(screen.getByRole('button', { name: /^save$/i }))

    expect(await screen.findByText('Components must sum correctly.')).toBeInTheDocument()
  })
})
