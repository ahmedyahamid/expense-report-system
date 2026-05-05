import { useQuery } from '@tanstack/react-query'
import { getDashboard } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import { Link } from 'react-router-dom'
import Spinner from '../components/ui/Spinner'
import StatusBadge from '../components/ui/StatusBadge'
import { FileText, Clock, CheckCircle, DollarSign, Users, Building2, AlertCircle } from 'lucide-react'

function StatCard({ icon: Icon, label, value, color = 'brand', sub }) {
  const colors = {
    brand:  'bg-brand-50 text-brand-700',
    green:  'bg-green-50 text-green-700',
    yellow: 'bg-yellow-50 text-yellow-700',
    red:    'bg-red-50 text-red-700',
  }
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-gray-500 font-medium">{label}</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
          {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
        </div>
        <div className={`p-2.5 rounded-xl ${colors[color]}`}>
          <Icon size={20} />
        </div>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { user, isAdmin } = useAuth()
  const { data, isLoading } = useQuery({ queryKey: ['dashboard'], queryFn: getDashboard })

  if (isLoading) return (
    <div className="flex justify-center items-center h-64"><Spinner /></div>
  )

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome back, {user?.full_name?.split(' ')[0]}
        </h1>
        <p className="text-gray-500 text-sm mt-1">
          Here's what's happening with your expense reports.
        </p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={FileText} label="Total Reports" value={data.total_reports} color="brand" />
        <StatCard
          icon={Clock}
          label="Pending Approval"
          value={data.pending_approval}
          color="yellow"
        />
        <StatCard
          icon={CheckCircle}
          label="Approved This Month"
          value={data.approved_this_month}
          color="green"
        />
        <StatCard
          icon={DollarSign}
          label="Amount This Month"
          value={`$${Number(data.total_amount_this_month).toLocaleString()}`}
          color="brand"
          sub="approved reports"
        />
      </div>

      {/* Second row — admin extras + pending my approval */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {data.pending_my_approval > 0 && (
          <Link to="/expenses?status=under_review" className="card p-5 hover:shadow-md transition-shadow border-l-4 border-yellow-400">
            <div className="flex items-center gap-3">
              <AlertCircle size={20} className="text-yellow-500" />
              <div>
                <p className="text-sm font-medium text-gray-900">Awaiting Your Approval</p>
                <p className="text-2xl font-bold text-yellow-600">{data.pending_my_approval}</p>
              </div>
            </div>
          </Link>
        )}
        {isAdmin && data.total_users != null && (
          <StatCard icon={Users} label="Active Users" value={data.total_users} color="brand" />
        )}
        {isAdmin && data.total_cost_centers != null && (
          <StatCard icon={Building2} label="Cost Centers" value={data.total_cost_centers} color="brand" />
        )}
      </div>

      {/* Status breakdown */}
      {data.by_status?.length > 0 && (
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-4">Reports by Status</h2>
          <div className="space-y-3">
            {data.by_status.map((row) => (
              <div key={row.status} className="flex items-center gap-3">
                <StatusBadge status={row.status} className="w-28 justify-center" />
                <div className="flex-1 bg-gray-100 rounded-full h-2 overflow-hidden">
                  <div
                    className="h-full bg-brand-600 rounded-full"
                    style={{ width: `${Math.round((row.count / data.total_reports) * 100)}%` }}
                  />
                </div>
                <span className="text-sm text-gray-600 w-8 text-right">{row.count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick actions */}
      <div className="flex gap-3">
        <Link to="/expenses/new" className="btn-primary">
          <FileText size={16} /> New Expense Report
        </Link>
        <Link to="/expenses" className="btn-secondary">
          View All Reports
        </Link>
      </div>
    </div>
  )
}
