import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Button from '../components/Button'

const inputClass =
  'w-full border border-border bg-cream/60 rounded-full px-5 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent'

export default function LoginPage() {
  const [loginIdOrEmail, setLoginIdOrEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState('credentials') // 'credentials' | 'code'
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const { login, verifyTwoFactor } = useAuth()
  const navigate = useNavigate()

  const handleCredentials = async (e) => {
    e.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      const result = await login(loginIdOrEmail, password)
      if (result.requires2FA) {
        setStep('code')
      } else {
        navigate('/')
      }
    } catch (err) {
      setError(err.response?.data?.error?.message ?? 'Login failed. Check your credentials.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCode = async (e) => {
    e.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      await verifyTwoFactor(code)
      navigate('/')
    } catch (err) {
      setError(err.response?.data?.error?.message ?? 'Incorrect code.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 bg-surface rounded-[2rem] border border-border shadow-xl overflow-hidden">
        <div className="p-10 sm:p-14 flex flex-col justify-center">
          {step === 'credentials' ? (
            <form onSubmit={handleCredentials} className="max-w-sm w-full mx-auto">
              <h1 className="text-3xl font-extrabold text-ink mb-2">Welcome back!</h1>
              <p className="text-sm text-muted mb-8">Sign in to your Dayflow workspace to continue.</p>

              <div className="space-y-3 mb-2">
                <input
                  className={inputClass}
                  placeholder="Login ID or Email"
                  value={loginIdOrEmail}
                  onChange={(e) => setLoginIdOrEmail(e.target.value)}
                  required
                />
                <input
                  type="password"
                  className={inputClass}
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              {error && <p className="text-sm text-danger mt-3">{error}</p>}

              <Button type="submit" disabled={submitting} className="w-full mt-6 !py-3">
                {submitting ? 'Signing in…' : 'Sign In'}
              </Button>

              <p className="text-xs text-muted text-center mt-6">
                Accounts are created by your HR admin — no self-signup.
              </p>
            </form>
          ) : (
            <form onSubmit={handleCode} className="max-w-sm w-full mx-auto">
              <h1 className="text-3xl font-extrabold text-ink mb-2">Verify it's you</h1>
              <p className="text-sm text-muted mb-8">Enter the 6-digit code from your authenticator app.</p>

              <input
                className={`${inputClass} text-center text-lg tracking-[0.4em] font-semibold`}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoFocus
                required
              />

              {error && <p className="text-sm text-danger mt-3">{error}</p>}

              <Button type="submit" disabled={submitting || code.length !== 6} className="w-full mt-6 !py-3">
                {submitting ? 'Verifying…' : 'Verify'}
              </Button>
              <button
                type="button"
                className="w-full text-center text-sm text-muted mt-4 hover:text-ink transition"
                onClick={() => {
                  setStep('credentials')
                  setCode('')
                  setError('')
                }}
              >
                Back to login
              </button>
            </form>
          )}
        </div>

        <div className="hidden lg:flex relative bg-accent-soft items-center justify-center p-10">
          <div className="text-center max-w-xs">
            <div className="w-16 h-16 rounded-3xl bg-primary text-cream flex items-center justify-center text-2xl font-extrabold mx-auto mb-6 shadow-lg">
              D
            </div>
            <h2 className="text-2xl font-extrabold text-ink mb-2">Every workday, perfectly aligned.</h2>
            <p className="text-sm text-ink-soft">
              Attendance, time off, payroll, and your whole team — one place, one login.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
