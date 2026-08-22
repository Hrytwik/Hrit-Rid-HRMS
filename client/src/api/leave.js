import { api } from './client'

export const listLeaveRequests = (params) => api.get('/leave/requests', { params }).then((r) => r.data)
export const createLeaveRequest = (data) => api.post('/leave/requests', data).then((r) => r.data)
export const reviewLeaveRequest = (id, data) => api.patch(`/leave/requests/${id}`, data).then((r) => r.data)
export const listLeaveAllocations = (params) => api.get('/leave/allocations', { params }).then((r) => r.data)
export const createLeaveAllocation = (data) => api.post('/leave/allocations', data).then((r) => r.data)
