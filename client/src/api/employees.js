import { api } from './client'

export const listEmployees = () => api.get('/employees').then((r) => r.data)
export const getEmployee = (id) => api.get(`/employees/${id}`).then((r) => r.data)
export const createEmployee = (data) => api.post('/employees', data).then((r) => r.data)
export const updateEmployee = (id, data) => api.patch(`/employees/${id}`, data).then((r) => r.data)
export const updateMe = (data) => api.patch('/employees/me', data).then((r) => r.data)
