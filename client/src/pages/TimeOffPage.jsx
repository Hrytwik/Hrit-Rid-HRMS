import { useCallback, useEffect, useRef, useState } from 'react'
import Card from '../components/Card'
import Table from '../components/Table'
import Badge from '../components/Badge'
import Button from '../components/Button'
import Modal from '../components/Modal'
import { useAuth } from '../context/AuthContext'
import {
  listLeaveRequests,
  createLeaveRequest,
  reviewLeaveRequest,
  listLeaveAllocations,
  createLeaveAllocation,
} from '../api/leave'
import { listEmployees } from '../api/employees'

const LEAVE_TYPES = [
  { value: 'PAID', label: 'Paid Time Off' },
  { value: 'SICK', label: 'Sick Leave' },
  { value: 'UNPAID', label: 'Unpaid Leave' },
]

const TABS = ['Time Off', 'Allocation']

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString(undefined, { timeZone: 'UTC' })
}

function employeeName(row) {
  if (!row.employee) return '—'
  return `${row.employee.firstName} ${row.employee.lastName}`
}

export default function TimeOffPage() {
  const [tab, setTab] = useState(TABS[0])

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold">Time Off</h1>
      </div>
      <div className="flex gap-2 mb-4 border-b border-gray-200">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px ${
              tab === t ? 'border-primary text-primary' : 'border-transparent text-gray-500'
            }`}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === 'Time Off' ? <TimeOffTab /> : <AllocationTab />}
    </div>
  )
}

function TimeOffTab() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'ADMIN'
  const [rows, setRows] = useState([])
  const [requestModalOpen, setRequestModalOpen] = useState(false)
  const [reviewTarget, setReviewTarget] = useState(null) // { request, action: 'APPROVED' | 'REJECTED' }

  const refresh = useCallback(() => {
    listLeaveRequests().then(setRows)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const columns = [
    ...(isAdmin ? [{ key: 'employee', header: 'Employee', render: employeeName }] : []),
    { key: 'type', header: 'Type' },
    { key: 'startDate', header: 'Start', render: (row) => formatDate(row.startDate) },
    { key: 'endDate', header: 'End', render: (row) => formatDate(row.endDate) },
    { key: 'remarks', header: 'Remarks', render: (row) => row.remarks || '—' },
    { key: 'status', header: 'Status', render: (row) => <Badge status={row.status} /> },
    ...(isAdmin
      ? [
          {
            key: 'actions',
            header: '',
            render: (row) =>
              row.status === 'PENDING' ? (
                <div className="flex gap-2">
                  <Button variant="ghost" onClick={() => setReviewTarget({ request: row, action: 'APPROVED' })}>
                    Approve
                  </Button>
                  <Button variant="danger" onClick={() => setReviewTarget({ request: row, action: 'REJECTED' })}>
                    Reject
                  </Button>
                </div>
              ) : null,
          },
        ]
      : []),
  ]

  return (
    <div>
      <div className="flex justify-end mb-4">
        <Button onClick={() => setRequestModalOpen(true)}>Request Time Off</Button>
      </div>
      <Card>
        <Table columns={columns} rows={rows} emptyMessage="No time-off requests yet." />
      </Card>

      <RequestModal
        open={requestModalOpen}
        onClose={() => setRequestModalOpen(false)}
        onCreated={() => {
          setRequestModalOpen(false)
          refresh()
        }}
      />

      <ReviewModal
        target={reviewTarget}
        onClose={() => setReviewTarget(null)}
        onReviewed={() => {
          setReviewTarget(null)
          refresh()
        }}
      />
    </div>
  )
}

function RequestModal({ open, onClose, onCreated }) {
  const [type, setType] = useState('PAID')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [remarks, setRemarks] = useState('')
  const [attachmentUrl, setAttachmentUrl] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submittingRef = useRef(false)

  const reset = () => {
    setType('PAID')
    setStartDate('')
    setEndDate('')
    setRemarks('')
    setAttachmentUrl('')
    setError('')
  }

  const handleClose = () => {
    reset()
    onClose()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submittingRef.current) return
    setError('')

    if (!startDate || !endDate) {
      setError('Start and end dates are required.')
      return
    }
    // Mirrors the server's own rule (leave.routes.js) — real-time feedback
    // instead of a round-trip just to learn the same thing.
    if (endDate < startDate) {
      setError('End date must be on or after the start date.')
      return
    }

    submittingRef.current = true
    setSaving(true)
    try {
      await createLeaveRequest({
        type,
        startDate,
        endDate,
        remarks: remarks.trim() || undefined,
        attachmentUrl: attachmentUrl.trim() || undefined,
      })
      reset()
      onCreated()
    } catch (err) {
      setError(err.response?.data?.error?.message ?? 'Could not submit the request.')
    } finally {
      submittingRef.current = false
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title="Time Off Request">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="leave-type" className="block text-xs text-gray-500 mb-1">
            Time Off Type
          </label>
          <select
            id="leave-type"
            className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {LEAVE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="leave-start" className="block text-xs text-gray-500 mb-1">
              Start Date
            </label>
            <input
              id="leave-start"
              type="date"
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="leave-end" className="block text-xs text-gray-500 mb-1">
              End Date
            </label>
            <input
              id="leave-end"
              type="date"
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>
        <div>
          <label htmlFor="leave-remarks" className="block text-xs text-gray-500 mb-1">
            Remarks
          </label>
          <textarea
            id="leave-remarks"
            className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
        </div>
        {type === 'SICK' && (
          <div>
            <label htmlFor="leave-attachment" className="block text-xs text-gray-500 mb-1">
              Attachment (sick leave certificate)
            </label>
            <input
              id="leave-attachment"
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              placeholder="https://..."
              value={attachmentUrl}
              onChange={(e) => setAttachmentUrl(e.target.value)}
            />
          </div>
        )}

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex gap-2">
          <Button type="submit" disabled={saving}>
            {saving ? 'Submitting…' : 'Submit'}
          </Button>
          <Button type="button" variant="ghost" onClick={handleClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function ReviewModal({ target, onClose, onReviewed }) {
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submittingRef = useRef(false)

  // Reset whenever a *different* review action starts (new target object),
  // so a stale comment/error from the previous approve/reject can't leak in.
  useEffect(() => {
    setComment('')
    setError('')
  }, [target])

  if (!target) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submittingRef.current) return
    setError('')

    submittingRef.current = true
    setSaving(true)
    try {
      await reviewLeaveRequest(target.request.id, {
        status: target.action,
        adminComment: comment.trim() || undefined,
      })
      onReviewed()
    } catch (err) {
      setError(err.response?.data?.error?.message ?? 'Could not save the review.')
    } finally {
      submittingRef.current = false
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={target.action === 'APPROVED' ? 'Approve Request' : 'Reject Request'}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <p className="text-sm text-gray-600">
          {employeeName(target.request)} — {target.request.type}, {formatDate(target.request.startDate)} to{' '}
          {formatDate(target.request.endDate)}
        </p>
        <div>
          <label htmlFor="review-comment" className="block text-xs text-gray-500 mb-1">
            Comment (optional)
          </label>
          <textarea
            id="review-comment"
            className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex gap-2">
          <Button type="submit" variant={target.action === 'REJECTED' ? 'danger' : 'primary'} disabled={saving}>
            {saving ? 'Saving…' : target.action === 'APPROVED' ? 'Confirm Approve' : 'Confirm Reject'}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// Grants (admin-issued balances, e.g. "18 days paid leave for 2026") are a
// distinct concept from requests (an employee spending days against a
// balance) — separate tab, separate table, separate form, matching the
// product's own Time Off / Allocation split.
function AllocationTab() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'ADMIN'
  const [rows, setRows] = useState([])
  const [grantModalOpen, setGrantModalOpen] = useState(false)

  const refresh = useCallback(() => {
    listLeaveAllocations().then(setRows)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const columns = [
    ...(isAdmin ? [{ key: 'employee', header: 'Employee', render: employeeName }] : []),
    { key: 'type', header: 'Type' },
    { key: 'allocatedDays', header: 'Allocated Days' },
    { key: 'validFrom', header: 'Valid From', render: (row) => formatDate(row.validFrom) },
    { key: 'validTo', header: 'Valid To', render: (row) => formatDate(row.validTo) },
  ]

  return (
    <div>
      {isAdmin && (
        <div className="flex justify-end mb-4">
          <Button onClick={() => setGrantModalOpen(true)}>Grant Allocation</Button>
        </div>
      )}
      <Card>
        <Table columns={columns} rows={rows} emptyMessage="No allocations yet." />
      </Card>

      {isAdmin && (
        <GrantAllocationModal
          open={grantModalOpen}
          onClose={() => setGrantModalOpen(false)}
          onGranted={() => {
            setGrantModalOpen(false)
            refresh()
          }}
        />
      )}
    </div>
  )
}

function GrantAllocationModal({ open, onClose, onGranted }) {
  const [employees, setEmployees] = useState([])
  const [employeeId, setEmployeeId] = useState('')
  const [type, setType] = useState('PAID')
  const [allocatedDays, setAllocatedDays] = useState('')
  const [validFrom, setValidFrom] = useState('')
  const [validTo, setValidTo] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submittingRef = useRef(false)

  useEffect(() => {
    if (open) listEmployees().then(setEmployees)
  }, [open])

  const reset = () => {
    setEmployeeId('')
    setType('PAID')
    setAllocatedDays('')
    setValidFrom('')
    setValidTo('')
    setError('')
  }

  const handleClose = () => {
    reset()
    onClose()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submittingRef.current) return
    setError('')

    if (!employeeId) {
      setError('Select an employee.')
      return
    }
    const days = Number(allocatedDays)
    if (!allocatedDays || !(days > 0)) {
      setError('Allocated days must be greater than zero.')
      return
    }
    if (!validFrom || !validTo) {
      setError('Valid-from and valid-to dates are required.')
      return
    }
    // Mirrors the server's own rule (leave.routes.js).
    if (validTo < validFrom) {
      setError('Valid-to date must be on or after the valid-from date.')
      return
    }

    submittingRef.current = true
    setSaving(true)
    try {
      await createLeaveAllocation({ employeeId, type, allocatedDays: days, validFrom, validTo })
      reset()
      onGranted()
    } catch (err) {
      setError(err.response?.data?.error?.message ?? 'Could not grant the allocation.')
    } finally {
      submittingRef.current = false
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title="Grant Allocation">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="alloc-employee" className="block text-xs text-gray-500 mb-1">
            Employee
          </label>
          <select
            id="alloc-employee"
            className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
          >
            <option value="">Select an employee…</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.firstName} {e.lastName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="alloc-type" className="block text-xs text-gray-500 mb-1">
            Time Off Type
          </label>
          <select
            id="alloc-type"
            className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {LEAVE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="alloc-days" className="block text-xs text-gray-500 mb-1">
            Allocated Days
          </label>
          <input
            id="alloc-days"
            type="number"
            step="1"
            min="0"
            className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
            value={allocatedDays}
            onChange={(e) => setAllocatedDays(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="alloc-from" className="block text-xs text-gray-500 mb-1">
              Valid From
            </label>
            <input
              id="alloc-from"
              type="date"
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={validFrom}
              onChange={(e) => setValidFrom(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="alloc-to" className="block text-xs text-gray-500 mb-1">
              Valid To
            </label>
            <input
              id="alloc-to"
              type="date"
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={validTo}
              onChange={(e) => setValidTo(e.target.value)}
            />
          </div>
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex gap-2">
          <Button type="submit" disabled={saving}>
            {saving ? 'Submitting…' : 'Submit'}
          </Button>
          <Button type="button" variant="ghost" onClick={handleClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  )
}
