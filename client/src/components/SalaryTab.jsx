// Owned by Hritwik (Attendance, Leave & Payroll track) — see workflow.md.
// Stub only, so ProfilePage's import doesn't break the build while this
// is being built. Renders GET /api/salary/:employeeId (calculated salary +
// payable days) and, for admins, the edit form for PATCH /api/salary/:employeeId.
export default function SalaryTab({ employeeId }) {
  return <p className="text-sm text-gray-500">Salary details for {employeeId} go here.</p>
}
