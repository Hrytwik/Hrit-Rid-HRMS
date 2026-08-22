import { api } from './client'

export const login = (loginIdOrEmail, password) =>
  api.post('/auth/login', { loginIdOrEmail, password }).then((r) => r.data)

export const logout = () => api.post('/auth/logout').then((r) => r.data)

export const getMe = () => api.get('/auth/me').then((r) => r.data)
