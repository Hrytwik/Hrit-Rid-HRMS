import { api } from './client'

export const getAttendanceTrend = (params) => api.get('/analytics/attendance-trend', { params }).then((r) => r.data)
export const getLeaveSummary = (params) => api.get('/analytics/leave-summary', { params }).then((r) => r.data)
export const getPayrollBreakdown = () => api.get('/analytics/payroll-breakdown').then((r) => r.data)
export const getActivity = (params) => api.get('/analytics/activity', { params }).then((r) => r.data)
