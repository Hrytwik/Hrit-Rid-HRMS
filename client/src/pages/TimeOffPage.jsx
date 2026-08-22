import { useCallback, useEffect, useRef, useState } from 'react'
import Card from '../components/Card'
import Table from '../components/Table'
import Badge from '../components/Badge'
import Button from '../components/Button'
import Modal from '../components/Modal'
import { useAuth } from '../context/AuthContext'
import { listLeaveRequests, createLeaveRequest, reviewLeaveRequest } from '../api/leave'

const LEAVE_TYPES = [
  { value: 'PAID', label: 'Paid Time Off' },
  { value: 'SICK', label: 'Sick Leave' },
  { value: 'UNPAID', label: 'Unpaid Leave' },
]

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString(undefined, { timeZone: 'UTC' })
}

function employeeName(row) {
  if (!row.employee) return '—'
  return `${row.employee.firstName} ${row.employee.lastName}`
}

export default function TimeOffPage() {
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
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold">Time Off</h1>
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
