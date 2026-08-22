import { useEffect, useState } from 'react'
import Card from '../components/Card'
import Table from '../components/Table'
import Button from '../components/Button'
import { checkIn, checkOut, listAttendance } from '../api/attendance'

const columns = [
  { key: 'date', header: 'Date' },
  { key: 'checkIn', header: 'Check In' },
  { key: 'checkOut', header: 'Check Out' },
  { key: 'status', header: 'Status' },
]

export default function AttendancePage() {
  const [rows, setRows] = useState([])

  const refresh = () => listAttendance().then(setRows)

  useEffect(() => {
    refresh()
  }, [])

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold">Attendance</h1>
        <div className="flex gap-2">
          <Button onClick={() => checkIn().then(refresh)}>Check In</Button>
          <Button variant="ghost" onClick={() => checkOut().then(refresh)}>
            Check Out
          </Button>
        </div>
      </div>
      <Card>
        <Table columns={columns} rows={rows} emptyMessage="No attendance records yet." />
      </Card>
    </div>
  )
}
