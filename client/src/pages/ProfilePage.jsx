import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import Card from '../components/Card'
import Button from '../components/Button'
import SalaryTab from '../components/SalaryTab'
import { useAuth } from '../context/AuthContext'
import { getEmployee, updateMe, updateEmployee } from '../api/employees'
import { setup2FA, enable2FA, disable2FA } from '../api/auth'

const TABS = ['Personal', 'Private Info', 'Salary Info']

function Field({ label, value }) {
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-sm text-gray-900">{value || '—'}</p>
    </div>
  )
}

function formatDate(value) {
  if (!value) return null
  return new Date(value).toLocaleDateString()
}

export default function ProfilePage() {
  const { id } = useParams()
  const { user } = useAuth()
  const [tab, setTab] = useState(TABS[0])
  const [employee, setEmployee] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const isSelf = id === 'me' || id === user?.id
  const targetId = id === 'me' ? user?.id : id
  const canSeeSalary = isSelf || user?.role === 'ADMIN'

  useEffect(() => {
    if (!targetId) return
    setLoading(true)
    getEmployee(targetId)
      .then(setEmployee)
      .catch(() => setError('Could not load this profile.'))
      .finally(() => setLoading(false))
  }, [targetId])

  if (loading) return <p className="text-gray-500">Loading…</p>
  if (error) return <p className="text-sm text-danger">{error}</p>
  if (!employee) return null

  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <div className="w-12 h-12 rounded-full bg-gray-200 flex items-center justify-center text-base font-medium text-gray-600">
          {employee.firstName?.[0]}
          {employee.lastName?.[0]}
        </div>
        <div>
          <h1 className="text-lg font-semibold">
            {employee.firstName} {employee.lastName}
          </h1>
          <p className="text-sm text-gray-500">{employee.jobTitle}</p>
        </div>
      </div>

      <div className="flex gap-2 mb-4 border-b border-gray-200">
        {TABS.filter((t) => t !== 'Salary Info' || canSeeSalary).map((t) => (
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

      {tab === 'Personal' && (
        <PersonalTab
          employee={employee}
          targetId={targetId}
          canEdit={user?.role === 'ADMIN'}
          onSaved={setEmployee}
        />
      )}

      {tab === 'Private Info' && (
        <>
          <PrivateInfoTab employee={employee} isSelf={isSelf} onSaved={setEmployee} />
          {isSelf && <TwoFactorSection employee={employee} onSaved={setEmployee} />}
        </>
      )}

      {/* key={targetId}: forces a full remount when switching between
          employees so SalaryTab's internal state (in particular `editing`)
          can't survive across employees — without this, an admin mid-edit
          on one employee's salary who navigates to another's profile would
          briefly render the edit form for the new employee pre-filled with
          the previous employee's stale data, since React Router doesn't
          remount on a route param change alone. */}
      {tab === 'Salary Info' && <SalaryTab key={targetId} employeeId={targetId} />}
    </div>
  )
}

function PersonalTab({ employee, targetId, canEdit, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(() => ({
    firstName: employee.firstName ?? '',
    lastName: employee.lastName ?? '',
    email: employee.email ?? '',
    jobTitle: employee.jobTitle ?? '',
    department: employee.department ?? '',
    officeLocation: employee.officeLocation ?? '',
    dateOfJoining: employee.dateOfJoining ? employee.dateOfJoining.slice(0, 10) : '',
    workingDaysPerWeek: employee.workingDaysPerWeek ?? 5,
    about: employee.about ?? '',
    whatILoveAboutJob: employee.whatILoveAboutJob ?? '',
    interestsAndHobbies: employee.interestsAndHobbies ?? '',
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSave = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      const updated = await updateEmployee(targetId, {
        ...form,
        workingDaysPerWeek: Number(form.workingDaysPerWeek),
      })
      onSaved((prev) => ({ ...prev, ...updated }))
      setEditing(false)
    } catch (err) {
      setError(err.response?.data?.error?.message ?? 'Could not save changes.')
    } finally {
      setSaving(false)
    }
  }

  if (editing) {
    return (
      <Card>
        <form onSubmit={handleSave} className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-gray-500 mb-1">First Name</label>
            <input
              required
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Last Name</label>
            <input
              required
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs text-gray-500 mb-1">Email</label>
            <input
              required
              type="email"
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Job Title</label>
            <input
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.jobTitle}
              onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Department</label>
            <input
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Office Location</label>
            <input
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.officeLocation}
              onChange={(e) => setForm({ ...form, officeLocation: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Date of Joining</label>
            <input
              required
              type="date"
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.dateOfJoining}
              onChange={(e) => setForm({ ...form, dateOfJoining: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Working Days / Week</label>
            <input
              type="number"
              min={1}
              max={7}
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.workingDaysPerWeek}
              onChange={(e) => setForm({ ...form, workingDaysPerWeek: e.target.value })}
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs text-gray-500 mb-1">About</label>
            <textarea
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.about}
              onChange={(e) => setForm({ ...form, about: e.target.value })}
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs text-gray-500 mb-1">What I Love About My Job</label>
            <textarea
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.whatILoveAboutJob}
              onChange={(e) => setForm({ ...form, whatILoveAboutJob: e.target.value })}
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs text-gray-500 mb-1">Interests & Hobbies</label>
            <textarea
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.interestsAndHobbies}
              onChange={(e) => setForm({ ...form, interestsAndHobbies: e.target.value })}
            />
          </div>

          {error && <p className="col-span-2 text-sm text-danger">{error}</p>}

          <div className="col-span-2 flex gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    )
  }

  return (
    <Card className="grid grid-cols-2 gap-4">
      <Field label="Job Title" value={employee.jobTitle} />
      <Field label="Department" value={employee.department} />
      <Field label="Office Location" value={employee.officeLocation} />
      <Field label="Date of Joining" value={formatDate(employee.dateOfJoining)} />
      <div className="col-span-2">
        <Field label="About" value={employee.about} />
      </div>
      <div className="col-span-2">
        <Field label="What I Love About My Job" value={employee.whatILoveAboutJob} />
      </div>
      <div className="col-span-2">
        <Field label="Interests & Hobbies" value={employee.interestsAndHobbies} />
      </div>

      {canEdit && (
        <div className="col-span-2">
          <Button variant="ghost" onClick={() => setEditing(true)}>
            Edit
          </Button>
        </div>
      )}
    </Card>
  )
}

function PrivateInfoTab({ employee, isSelf, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({
    phone: employee.phone ?? '',
    address: employee.address ?? '',
    profilePictureUrl: employee.profilePictureUrl ?? '',
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSave = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      const updated = await updateMe(form)
      onSaved((prev) => ({ ...prev, ...updated }))
      setEditing(false)
    } catch (err) {
      setError(err.response?.data?.error?.message ?? 'Could not save your changes.')
    } finally {
      setSaving(false)
    }
  }

  if (editing) {
    return (
      <Card>
        <form onSubmit={handleSave} className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Phone</label>
            <input
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Profile Picture URL</label>
            <input
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.profilePictureUrl}
              onChange={(e) => setForm({ ...form, profilePictureUrl: e.target.value })}
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs text-gray-500 mb-1">Address</label>
            <input
              className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>

          {error && <p className="col-span-2 text-sm text-danger">{error}</p>}

          <div className="col-span-2 flex gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    )
  }

  return (
    <Card className="grid grid-cols-2 gap-4">
      <Field label="Date of Birth" value={formatDate(employee.dob)} />
      <Field label="Gender" value={employee.gender} />
      <Field label="Nationality" value={employee.nationality} />
      <Field label="Marital Status" value={employee.maritalStatus} />
      <Field label="Phone" value={employee.phone} />
      <Field label="Personal Email" value={employee.personalEmail} />
      <div className="col-span-2">
        <Field label="Address" value={employee.address} />
      </div>

      {isSelf && (
        <div className="col-span-2">
          <Button variant="ghost" onClick={() => setEditing(true)}>
            Edit
          </Button>
        </div>
      )}
    </Card>
  )
}

function TwoFactorSection({ employee, onSaved }) {
  const [status, setStatus] = useState(employee.twoFactorEnabled ? 'enabled' : 'idle')
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const startSetup = async () => {
    setError('')
    setBusy(true)
    try {
      const data = await setup2FA()
      setQrCodeDataUrl(data.qrCodeDataUrl)
      setStatus('settingUp')
    } catch (err) {
      setError(err.response?.data?.error?.message ?? 'Could not start setup.')
    } finally {
      setBusy(false)
    }
  }

  const confirmEnable = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await enable2FA(code)
      onSaved((prev) => ({ ...prev, twoFactorEnabled: true }))
      setStatus('enabled')
      setCode('')
      setQrCodeDataUrl(null)
    } catch (err) {
      setError(err.response?.data?.error?.message ?? 'Incorrect code.')
    } finally {
      setBusy(false)
    }
  }

  const confirmDisable = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await disable2FA(code)
      onSaved((prev) => ({ ...prev, twoFactorEnabled: false }))
      setStatus('idle')
      setCode('')
    } catch (err) {
      setError(err.response?.data?.error?.message ?? 'Incorrect code.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="mt-4">
      <h2 className="text-sm font-semibold mb-3">Two-Factor Authentication</h2>

      {status === 'enabled' && (
        <form onSubmit={confirmDisable} className="flex items-center gap-3">
          <p className="text-sm text-success">Enabled</p>
          <input
            className="border border-gray-300 rounded-md px-2 py-1 text-sm w-28"
            placeholder="6-digit code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <Button type="submit" variant="danger" disabled={busy || code.length !== 6}>
            Disable
          </Button>
        </form>
      )}

      {status === 'idle' && (
        <div>
          <p className="text-sm text-gray-500 mb-3">
            Not enabled. Add an extra step at login using an authenticator app (Google
            Authenticator, Authy, etc).
          </p>
          <Button variant="ghost" onClick={startSetup} disabled={busy}>
            Enable 2FA
          </Button>
        </div>
      )}

      {status === 'settingUp' && (
        <form onSubmit={confirmEnable}>
          <p className="text-sm text-gray-500 mb-3">
            Scan this with your authenticator app, then enter the code it shows.
          </p>
          {qrCodeDataUrl && <img src={qrCodeDataUrl} alt="2FA QR code" className="w-40 h-40 mb-3" />}
          <input
            className="border border-gray-300 rounded-md px-3 py-1.5 text-sm w-32 mb-3 block"
            placeholder="6-digit code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            autoFocus
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || code.length !== 6}>
              Confirm
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setStatus('idle')
                setQrCodeDataUrl(null)
                setCode('')
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {error && <p className="text-sm text-danger mt-3">{error}</p>}
    </Card>
  )
}
