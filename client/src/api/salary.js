import { api } from './client'

export const getSalary = (employeeId) => api.get(`/salary/${employeeId}`).then((r) => r.data)
export const updateSalary = (employeeId, data) => api.patch(`/salary/${employeeId}`, data).then((r) => r.data)
