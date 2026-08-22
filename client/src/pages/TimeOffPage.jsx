import { useEffect, useState } from 'react'
import Card from '../components/Card'
import Table from '../components/Table'
import Badge from '../components/Badge'
import Button from '../components/Button'
import Modal from '../components/Modal'
import { listLeaveRequests } from '../api/leave'

const columns = [
  { key: 'type', header: 'Type' },
  { key: 'startDate', header: 'Start' },
  { key: 'endDate', header: 'End' },
  { key: 'status', header: 'Status', render: (row) => <Badge status={row.status} /> },
]

export default function TimeOffPage() {
  const [rows, setRows] = useState([])
  const [modalOpen, setModalOpen] = useState(false)

  useEffect(() => {
    listLeaveRequests().then(setRows)
  }, [])

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold">Time Off</h1>
        <Button onClick={() => setModalOpen(true)}>Request Time Off</Button>
      </div>
      <Card>
        <Table columns={columns} rows={rows} emptyMessage="No time-off requests yet." />
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Time Off Request">
        {/* TODO: form fields — type, date range, remarks, attachment for sick leave */}
        <p className="text-sm text-gray-500">Request form goes here.</p>
      </Modal>
    </div>
  )
}
