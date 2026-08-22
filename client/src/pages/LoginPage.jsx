import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Button from '../components/Button'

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
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      {step === 'credentials' ? (
        <form onSubmit={handleCredentials} className="bg-white p-8 rounded-lg border border-gray-200 shadow-sm w-full max-w-sm">
          <h1 className="text-xl font-semibold mb-6 text-center">Dayflow</h1>

          <label className="block text-sm font-medium text-gray-700 mb-1">Login ID or Email</label>
          <input
            className="w-full border border-gray-300 rounded-md px-3 py-2 mb-4 text-sm"
            value={loginIdOrEmail}
            onChange={(e) => setLoginIdOrEmail(e.target.value)}
            required
          />

          <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
          <input
            type="password"
            className="w-full border border-gray-300 rounded-md px-3 py-2 mb-4 text-sm"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && <p className="text-sm text-danger mb-4">{error}</p>}

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? 'Signing in…' : 'Sign In'}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleCode} className="bg-white p-8 rounded-lg border border-gray-200 shadow-sm w-full max-w-sm">
          <h1 className="text-xl font-semibold mb-2 text-center">Two-Factor Authentication</h1>
          <p className="text-sm text-gray-500 mb-6 text-center">Enter the 6-digit code from your authenticator app.</p>

          <input
            className="w-full border border-gray-300 rounded-md px-3 py-2 mb-4 text-sm text-center tracking-widest text-lg"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            autoFocus
            required
          />

          {error && <p className="text-sm text-danger mb-4">{error}</p>}

          <Button type="submit" disabled={submitting || code.length !== 6} className="w-full">
            {submitting ? 'Verifying…' : 'Verify'}
          </Button>
          <button
            type="button"
            className="w-full text-center text-sm text-gray-500 mt-3 hover:underline"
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
  )
}
