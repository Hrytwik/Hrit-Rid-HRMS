// Attendance status dot on employee cards — green present, red absent, yellow leave.
const colors = {
  PRESENT: 'bg-success',
  ABSENT: 'bg-danger',
  HALF_DAY: 'bg-warning',
  LEAVE: 'bg-warning',
  OFF: 'bg-neutral',
}

export default function StatusDot({ status, className = '' }) {
  return (
    <span
      className={`inline-block w-2.5 h-2.5 rounded-full ${colors[status] ?? 'bg-neutral'} ${className}`}
      title={status}
    />
  )
}
