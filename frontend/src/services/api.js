import axios from 'axios'

const api = axios.create({ baseURL: '/api/v1' })

// Attach JWT on every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Redirect to login on 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api

/** Extract a user-friendly message from an Axios error. */
export const apiError = (err, fallback = 'Something went wrong') => {
  const detail = err?.response?.data?.detail
  if (!detail) return fallback
  if (typeof detail === 'string') return detail
  // FastAPI validation errors: detail is an array of {msg, loc, ...}
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join('; ')
  return fallback
}

// ── Auth ──────────────────────────────────────────────────────────────────────
export const login = (data) => api.post('/auth/login', data).then((r) => r.data)
export const getMe = () => api.get('/auth/me').then((r) => r.data)

// ── Dashboard ─────────────────────────────────────────────────────────────────
export const getDashboard = () => api.get('/dashboard').then((r) => r.data)

// ── Users ─────────────────────────────────────────────────────────────────────
export const getUsers = (params) => api.get('/users', { params }).then((r) => r.data)
export const createUser = (data) => api.post('/users', data).then((r) => r.data)
export const updateUser = (id, data) => api.patch(`/users/${id}`, data).then((r) => r.data)
export const deleteUser = (id) => api.delete(`/users/${id}`)

// ── Cost Centers ──────────────────────────────────────────────────────────────
export const getCostCenters = (params) => api.get('/cost-centers', { params }).then((r) => r.data)
export const createCostCenter = (data) => api.post('/cost-centers', data).then((r) => r.data)
export const updateCostCenter = (id, data) => api.patch(`/cost-centers/${id}`, data).then((r) => r.data)
export const deleteCostCenter = (id) => api.delete(`/cost-centers/${id}`)
export const getCostCenterOverview = (id, params) => api.get(`/cost-centers/${id}/overview`, { params }).then((r) => r.data)
export const setCostCenterBudgets = (id, data) => api.put(`/cost-centers/${id}/budgets`, data).then((r) => r.data)

// ── Categories ────────────────────────────────────────────────────────────────
export const getCategories = (params) => api.get('/categories', { params }).then((r) => r.data)
export const createCategory = (data) => api.post('/categories', data).then((r) => r.data)
export const updateCategory = (id, data) => api.patch(`/categories/${id}`, data).then((r) => r.data)

// ── Workflows ─────────────────────────────────────────────────────────────────
export const getWorkflows = (params) => api.get('/workflows', { params }).then((r) => r.data)
export const createWorkflow = (data) => api.post('/workflows', data).then((r) => r.data)
export const deleteWorkflow = (id) => api.delete(`/workflows/${id}`)

// ── Expense Reports ───────────────────────────────────────────────────────────
export const getReports = (params) => api.get('/expenses', { params }).then((r) => r.data)
export const getReport = (id) => api.get(`/expenses/${id}`).then((r) => r.data)
export const createReport = (data) => api.post('/expenses', data).then((r) => r.data)
export const updateReport = (id, data) => api.patch(`/expenses/${id}`, data).then((r) => r.data)
export const deleteReport = (id) => api.delete(`/expenses/${id}`)
export const submitReport = (id) => api.post(`/expenses/${id}/submit`).then((r) => r.data)
export const approveReport = (id, data) => api.post(`/expenses/${id}/approve`, data).then((r) => r.data)

export const addLineItem = (reportId, formData) =>
  api.post(`/expenses/${reportId}/line-items`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then((r) => r.data)

export const removeLineItem = (reportId, itemId) =>
  api.delete(`/expenses/${reportId}/line-items/${itemId}`).then((r) => r.data)

export const exportPdf = (id) =>
  api.get(`/expenses/${id}/export/pdf`, { responseType: 'blob' }).then((r) => r.data)

export const exportExcel = (id) =>
  api.get(`/expenses/${id}/export/excel`, { responseType: 'blob' }).then((r) => r.data)

// ── Notifications ─────────────────────────────────────────────────────────────
export const getNotifications = (params) => api.get('/notifications', { params }).then((r) => r.data)
export const markRead = (id) => api.patch(`/notifications/${id}/read`).then((r) => r.data)
export const markAllRead = () => api.post('/notifications/mark-all-read').then((r) => r.data)
