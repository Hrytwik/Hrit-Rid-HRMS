import { createContext, useContext, useEffect, useState } from 'react'
import { getMe, login as loginRequest, logout as logoutRequest, verify2FA as verify2FARequest } from '../api/auth'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getMe()
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  // Returns { requires2FA: true } instead of logging in when the account has
  // 2FA on — the caller (LoginPage) then shows the code step and calls
  // verifyTwoFactor to finish.
  const login = async (loginIdOrEmail, password) => {
    const data = await loginRequest(loginIdOrEmail, password)
    if (data.requires2FA) return { requires2FA: true }
    setUser(data.user)
    return { requires2FA: false }
  }

  const verifyTwoFactor = async (code) => {
    const { user } = await verify2FARequest(code)
    setUser(user)
  }

  const logout = async () => {
    await logoutRequest()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, verifyTwoFactor, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
