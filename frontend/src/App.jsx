import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import Layout from './components/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import ExpenseList from './pages/expenses/ExpenseList'
import ExpenseForm from './pages/expenses/ExpenseForm'
import ExpenseDetail from './pages/expenses/ExpenseDetail'
import Users from './pages/admin/Users'
import CostCenters from './pages/admin/CostCenters'
import Categories from './pages/admin/Categories'
import Workflows from './pages/admin/Workflows'
import CostCenterList from './pages/cost-centers/CostCenterList'
import CostCenterOverview from './pages/cost-centers/CostCenterOverview'

function RequireAuth({ children }) {
  const { user } = useAuth()
  return user ? children : <Navigate to="/login" replace />
}

function RequireAdmin({ children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'super_admin' && user.role !== 'admin') return <Navigate to="/" replace />
  return children
}

function RequireCostCenterAccess({ children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  const allowed = ['super_admin', 'admin', 'cost_center_owner']
  if (!allowed.includes(user.role)) return <Navigate to="/" replace />
  return children
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <RequireAuth>
                <Layout />
              </RequireAuth>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="expenses" element={<ExpenseList />} />
            <Route path="expenses/new" element={<ExpenseForm />} />
            <Route path="expenses/:id" element={<ExpenseDetail />} />
            <Route path="expenses/:id/edit" element={<ExpenseForm />} />

            {/* Cost Center routes */}
            <Route path="cost-centers" element={<RequireCostCenterAccess><CostCenterList /></RequireCostCenterAccess>} />
            <Route path="cost-centers/:id" element={<RequireCostCenterAccess><CostCenterOverview /></RequireCostCenterAccess>} />

            {/* Admin routes */}
            <Route path="admin/users" element={<RequireAdmin><Users /></RequireAdmin>} />
            <Route path="admin/cost-centers" element={<RequireAdmin><CostCenters /></RequireAdmin>} />
            <Route path="admin/categories" element={<RequireAdmin><Categories /></RequireAdmin>} />
            <Route path="admin/workflows" element={<RequireAdmin><Workflows /></RequireAdmin>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
