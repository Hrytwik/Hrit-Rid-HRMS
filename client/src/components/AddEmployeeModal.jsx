import { useState } from 'react'
import Modal from './Modal'
import Button from './Button'
import { createEmployee } from '../api/employees'

const initialForm = {
  firstName: '',
  lastName: '',
  email: '',
  dateOfJoining: '',
  jobTitle: '',
  department: '',
  workingDaysPerWeek: 5,
}

const inputClass =
  'w-full border border-border bg-cream/60 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent'
const labelClass = 'block text-xs font-semibold text-ink-soft mb-1.5'

export default function AddEmployeeModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState(initialForm)
  const [created, setCreated] = useState(null) // { loginId, tempPassword }
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleClose = () => {
    setForm(initialForm)
    setCreated(null)
    setError('')
    onClose()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (saving) return
    setError('')
    setSaving(true)
    try {
      const result = await createEmployee({ ...form, workingDaysPerWeek: Number(form.workingDaysPerWeek) })
      setCreated({ loginId: result.loginId, tempPassword: result.tempPassword })
      onCreated()
    } catch (err) {
      setError(err.response?.data?.error?.message ?? 'Could not create employee.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title={created ? 'Employee Created' : 'Add Employee'}>
      {created ? (
        <div>
          <p className="text-sm text-ink-soft mb-3">
            Share these with the new employee — the password is shown only once.
          </p>
          <div className="bg-cream-deep border border-border rounded-2xl p-4 mb-4 text-sm space-y-1.5">
            <p>
              <span className="text-muted">Login ID:</span>{' '}
              <span className="font-mono font-semibold text-ink">{created.loginId}</span>
            </p>
            <p>
              <span className="text-muted">Temporary Password:</span>{' '}
              <span className="font-mono font-semibold text-ink">{created.tempPassword}</span>
            </p>
          </div>
          <Button onClick={handleClose}>Done</Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>First Name</label>
            <input
              required
              className={inputClass}
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass}>Last Name</label>
            <input
              required
              className={inputClass}
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            />
          </div>
          <div className="col-span-2">
            <label className={labelClass}>Email</label>
            <input
              required
              type="email"
              className={inputClass}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass}>Date of Joining</label>
            <input
              required
              type="date"
              className={inputClass}
              value={form.dateOfJoining}
              onChange={(e) => setForm({ ...form, dateOfJoining: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass}>Working Days / Week</label>
            <input
              type="number"
              min={1}
              max={7}
              className={inputClass}
              value={form.workingDaysPerWeek}
              onChange={(e) => setForm({ ...form, workingDaysPerWeek: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass}>Job Title</label>
            <input
              className={inputClass}
              value={form.jobTitle}
              onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
            />
          </div>
          <div>
            <label className={labelClass}>Department</label>
            <input
              className={inputClass}
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
            />
          </div>

          {error && <p className="col-span-2 text-sm text-danger">{error}</p>}

          <div className="col-span-2 flex gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'Creating…' : 'Create'}
            </Button>
            <Button type="button" variant="ghost" onClick={handleClose}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
