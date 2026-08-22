import { api } from './client'

export const login = (loginIdOrEmail, password) =>
  api.post('/auth/login', { loginIdOrEmail, password }).then((r) => r.data)

export const verify2FA = (code) => api.post('/auth/2fa/verify', { code }).then((r) => r.data)

export const logout = () => api.post('/auth/logout').then((r) => r.data)

export const getMe = () => api.get('/auth/me').then((r) => r.data)

export const setup2FA = () => api.post('/auth/2fa/setup').then((r) => r.data)
export const enable2FA = (code) => api.post('/auth/2fa/enable', { code }).then((r) => r.data)
export const disable2FA = (code) => api.post('/auth/2fa/disable', { code }).then((r) => r.data)
