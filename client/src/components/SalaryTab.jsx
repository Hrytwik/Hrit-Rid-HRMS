import { useEffect, useRef, useState } from 'react'
import Card from './Card'
import Button from './Button'
import Table from './Table'
import { useAuth } from '../context/AuthContext'
import { getSalary, updateSalary } from '../api/salary'

const COMPONENT_TYPES = [
  { value: 'PERCENT_OF_WAGE', label: '% of Wage' },
  { value: 'PERCENT_OF_BASIC', label: '% of Basic' },
  { value: 'FIXED', label: 'Fixed Amount' },
  { value: 'REMAINDER', label: 'Remainder (Wage − other earnings)' },
]

const COMPONENT_CATEGORIES = [
  { value: 'EARNING', label: 'Earning' },
  { value: 'PF_EMPLOYEE', label: 'Provident Fund (Employee)' },
  { value: 'PF_EMPLOYER', label: 'Provident Fund (Employer)' },
  { value: 'DEDUCTION', label: 'Deduction' },
]

const TYPE_LABELS = Object.fromEntries(COMPONENT_TYPES.map((t) => [t.value, t.label]))
const CATEGORY_LABELS = Object.fromEntries(COMPONENT_CATEGORIES.map((c) => [c.value, c.label]))

function currency(n) {
  return `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function emptyComponentRow() {
  return { name: '', type: 'PERCENT_OF_BASIC', category: 'EARNING', value: '' }
}

export default function SalaryTab({ employeeId }) {
  const { user } = useAuth()
  const isAdmin = user?.role === 'ADMIN'

  const [salary, setSalary] = useState(null)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    if (!employeeId) return
    setLoading(true)
    setLoadError('')
    setNotFound(false)
    getSalary(employeeId)
      .then(setSalary)
      .catch((err) => {
        if (err.response?.status === 404) setNotFound(true)
        else setLoadError('Could not load salary details.')
      })
      .finally(() => setLoading(false))
  }, [employeeId])

  if (loading) return <p className="text-gray-500">Loading…</p>
  if (loadError) return <p className="text-sm text-danger">{loadError}</p>

  if (notFound) {
    if (editing) {
      return (
        <SalaryForm
          employeeId={employeeId}
          initial={null}
          onSaved={(data) => {
            setSalary(data)
            setNotFound(false)
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      )
    }
    if (!isAdmin) {
      return <p className="text-sm text-gray-500">Salary details haven't been set up yet.</p>
    }
    return (
      <Card>
        <p className="text-sm text-gray-500 mb-3">No salary structure set up for this employee yet.</p>
        <Button onClick={() => setEditing(true)}>Set Up Salary</Button>
      </Card>
    )
  }

  if (editing) {
    return (
      <SalaryForm
        employeeId={employeeId}
        initial={salary}
        onSaved={(data) => {
          setSalary(data)
          setEditing(false)
        }}
        onCancel={() => setEditing(false)}
      />
    )
  }

  return <SalaryView salary={salary} isAdmin={isAdmin} onEdit={() => setEditing(true)} />
}

function SalaryView({ salary, isAdmin, onEdit }) {
  const { payableDays } = salary

  return (
    <div className="space-y-4">
      <Card className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <p className="text-xs text-gray-500">Monthly Wage</p>
          <p className="text-lg font-semibold">{currency(salary.wage)}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Net Pay</p>
          <p className="text-lg font-semibold">{currency(salary.netPay)}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Payable Days</p>
          <p className="text-lg font-semibold">
            {payableDays.payableDays} / {payableDays.totalWorkingDays}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Employer PF (company cost)</p>
          <p className="text-lg font-semibold">{currency(salary.pfEmployer)}</p>
        </div>
      </Card>

      <Card>
        <h3 className="text-sm font-semibold mb-3">Salary Components</h3>
        <Table
          columns={[
            { key: 'name', header: 'Component' },
            { key: 'category', header: 'Category', render: (c) => CATEGORY_LABELS[c.category] ?? c.category },
            { key: 'type', header: 'Type', render: (c) => TYPE_LABELS[c.type] ?? c.type },
            { key: 'computedValue', header: 'Amount', render: (c) => currency(c.computedValue) },
          ]}
          rows={salary.components}
        />
      </Card>

      {isAdmin && (
        <Button variant="ghost" onClick={onEdit}>
          Edit Salary Structure
        </Button>
      )}
    </div>
  )
}

function SalaryForm({ employeeId, initial, onSaved, onCancel }) {
  const [monthlyWage, setMonthlyWage] = useState(initial ? String(initial.wage) : '')
  const [rows, setRows] = useState(
    initial?.components?.length
      ? initial.components
          .slice()
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
          .map((c) => ({
            name: c.name,
            type: c.type,
            category: c.category,
            // c.value is a Prisma Decimal, serialized as a string over JSON
            // — normalize to a plain number-as-string for the input.
            value: String(Number(c.value)),
          }))
      : [emptyComponentRow()]
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // `saving` (state) drives the disabled UI, but state updates aren't
  // synchronous — two clicks dispatched before React re-renders both still
  // see saving=false and both proceed (confirmed empirically: a rapid
  // double-click fires updateSalary twice). A ref mutates immediately, so
  // it's the one thing that can actually close that window.
  const submittingRef = useRef(false)

  const updateRow = (i, patch) => setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)))
  const addRow = () => setRows((rs) => [...rs, emptyComponentRow()])
  const removeRow = (i) => setRows((rs) => rs.filter((_, idx) => idx !== i))

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submittingRef.current) return
    setError('')

    const wageNumber = Number(monthlyWage)
    if (!monthlyWage || !(wageNumber > 0)) {
      setError('Monthly wage must be greater than zero.')
      return
    }
    if (rows.length === 0) {
      setError('At least one salary component is required.')
      return
    }
    for (const r of rows) {
      if (!r.name.trim()) {
        setError('Every component needs a name.')
        return
      }
      // REMAINDER's stored value is never used for computation (it's always
      // derived as wage minus the other earnings), so an empty value there
      // is fine and defaults to 0 — every other type requires a real number.
      if (r.type !== 'REMAINDER' && r.value.trim() === '') {
        setError(`"${r.name}" needs a value.`)
        return
      }
      if (Number.isNaN(Number(r.value))) {
        setError(`"${r.name}" needs a numeric value.`)
        return
      }
      if (Number(r.value) < 0) {
        setError(`"${r.name}" cannot be negative.`)
        return
      }
    }

    submittingRef.current = true
    setSaving(true)
    try {
      const payload = {
        monthlyWage: wageNumber,
        components: rows.map((r, i) => ({
          name: r.name.trim(),
          type: r.type,
          category: r.category,
          value: Number(r.value || 0),
          sortOrder: i,
        })),
      }
      const data = await updateSalary(employeeId, payload)
      onSaved(data)
    } catch (err) {
      setError(err.response?.data?.error?.message ?? 'Could not save the salary structure.')
    } finally {
      submittingRef.current = false
      setSaving(false)
    }
  }

  return (
    <Card>
      {/* noValidate: `min="0"` below is a soft UX hint (keeps the spinner
          arrows from decrementing past 0), not the enforcement — native
          HTML5 constraint validation silently blocks the submit event
          before onSubmit ever runs, bypassing our own styled error message.
          The checks in handleSubmit (backed by the server's own validation)
          are the real, consistent source of truth. */}
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Monthly Wage</label>
          <input
            type="number"
            step="0.01"
            min="0"
            className="w-48 border border-gray-300 rounded-md px-3 py-1.5 text-sm"
            value={monthlyWage}
            onChange={(e) => setMonthlyWage(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          {rows.map((row, i) => (
            <div key={i} className="grid grid-cols-12 gap-2 items-center">
              <input
                className="col-span-4 border border-gray-300 rounded-md px-2 py-1 text-sm"
                placeholder="Component name"
                value={row.name}
                onChange={(e) => updateRow(i, { name: e.target.value })}
              />
              <select
                className="col-span-3 border border-gray-300 rounded-md px-2 py-1 text-sm"
                value={row.type}
                onChange={(e) => updateRow(i, { type: e.target.value })}
              >
                {COMPONENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <select
                className="col-span-3 border border-gray-300 rounded-md px-2 py-1 text-sm"
                value={row.category}
                onChange={(e) => updateRow(i, { category: e.target.value })}
              >
                {COMPONENT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.01"
                min="0"
                className="col-span-1 border border-gray-300 rounded-md px-2 py-1 text-sm"
                placeholder={row.type === 'FIXED' || row.type === 'REMAINDER' ? '₹' : '%'}
                value={row.value}
                onChange={(e) => updateRow(i, { value: e.target.value })}
                disabled={row.type === 'REMAINDER'}
              />
              <button
                type="button"
                className="col-span-1 text-xs text-danger"
                onClick={() => removeRow(i)}
                aria-label={`Remove component ${i + 1}${row.name ? `: ${row.name}` : ''}`}
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <Button type="button" variant="ghost" onClick={addRow}>
          + Add Component
        </Button>

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex gap-2">
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  )
}
