import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import NotificationBell from './NotificationBell'
import {
  LayoutDashboard, FileText, Users, Building2,
  Tag, GitBranch, LogOut, ChevronDown, Menu, X,
} from 'lucide-react'
import { useState } from 'react'
import clsx from 'clsx'

const navItem = ({ isActive }) =>
  clsx(
    'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
    isActive
      ? 'bg-brand-700 text-white'
      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
  )

export default function Layout() {
  const { user, signOut, isAdmin } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)

  const handleSignOut = () => { signOut(); navigate('/login') }

  const Sidebar = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="px-4 py-5 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-brand-700 rounded-lg flex items-center justify-center">
            <FileText size={16} className="text-white" />
          </div>
          <span className="font-bold text-gray-900 text-sm leading-tight">Expense<br />Reports</span>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        <NavLink to="/" end className={navItem}>
          <LayoutDashboard size={16} /> Dashboard
        </NavLink>
        <NavLink to="/expenses" className={navItem}>
          <FileText size={16} /> Expense Reports
        </NavLink>

        {isAdmin && (
          <div>
            <button
              onClick={() => setAdminOpen((o) => !o)}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
            >
              <Building2 size={16} />
              <span className="flex-1 text-left">Admin</span>
              <ChevronDown size={14} className={clsx('transition-transform', adminOpen && 'rotate-180')} />
            </button>
            {adminOpen && (
              <div className="ml-4 mt-1 space-y-1 border-l-2 border-gray-200 pl-3">
                <NavLink to="/admin/users" className={navItem}>
                  <Users size={14} /> Users
                </NavLink>
                <NavLink to="/admin/cost-centers" className={navItem}>
                  <Building2 size={14} /> Cost Centers
                </NavLink>
                <NavLink to="/admin/categories" className={navItem}>
                  <Tag size={14} /> Categories
                </NavLink>
                <NavLink to="/admin/workflows" className={navItem}>
                  <GitBranch size={14} /> Workflows
                </NavLink>
              </div>
            )}
          </div>
        )}
      </nav>

      {/* User */}
      <div className="px-3 py-4 border-t border-gray-200">
        <div className="flex items-center gap-3 px-3 py-2 mb-2">
          <div className="w-8 h-8 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 font-semibold text-sm">
            {user?.full_name?.[0]?.toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">{user?.full_name}</p>
            <p className="text-xs text-gray-500 capitalize">{user?.role?.replace('_', ' ')}</p>
          </div>
        </div>
        <button onClick={handleSignOut} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors">
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-56 flex-col bg-white border-r border-gray-200 flex-shrink-0">
        <Sidebar />
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <aside className="fixed left-0 top-0 h-full w-56 bg-white z-50">
            <Sidebar />
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="bg-white border-b border-gray-200 px-4 py-3 flex items-center gap-4">
          <button
            className="md:hidden p-1 rounded text-gray-500 hover:bg-gray-100"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu size={20} />
          </button>
          <div className="flex-1" />
          <NotificationBell />
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
