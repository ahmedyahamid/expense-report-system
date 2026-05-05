import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { getReports, deleteReport, apiError } from '../../services/api'
import StatusBadge from '../../components/ui/StatusBadge'
import Spinner from '../../components/ui/Spinner'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import { Plus, Trash2, Eye, Pencil } from 'lucide-react'
import { format } from 'date-fns'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'

const STATUSES = ['', 'draft', 'submitted', 'under_review', 'approved', 'rejected']

export default function ExpenseList() {
  const { user, isAdmin } = useAuth()
  const qc = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [deleteId, setDeleteId] = useState(null)

  const statusFilter = searchParams.get('status') || ''

  const { data, isLoading } = useQuery({
    queryKey: ['reports', statusFilter],
    queryFn: () => getReports(statusFilter ? { status_filter: statusFilter } : {}),
  })
  const reports = data?.items ?? []

  const { mutate: doDelete } = useMutation({
    mutationFn: deleteReport,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reports'] })
      toast.success('Report deleted')
      setDeleteId(null)
    },
    onError: (err) => toast.error(apiError(err, 'Delete failed')),
  })

  const canDelete = (r) =>
    (r.status === 'draft' || r.status === 'rejected') &&
    (r.submitter_id === user?.id || isAdmin)

  const canEdit = (r) =>
    (r.status === 'draft' || r.status === 'rejected') &&
    (r.submitter_id === user?.id || isAdmin)

  return (
    <div className="space-y-5 max-w-7xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Expense Reports</h1>
        <Link to="/expenses/new" className="btn-primary">
          <Plus size={16} /> New Report
        </Link>
      </div>

      {/* Status filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => setSearchParams(s ? { status: s } : {})}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              statusFilter === s
                ? 'bg-brand-700 text-white'
                : 'bg-white text-gray-600 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            {s ? s.replace('_', ' ') : 'All'}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Spinner /></div>
      ) : reports.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-gray-400">No expense reports found</p>
          <Link to="/expenses/new" className="btn-primary mt-4 inline-flex">
            <Plus size={16} /> Create your first report
          </Link>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Report #</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Title</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Submitted By</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Cost Center</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Amount</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Status</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Date</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {reports.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-brand-700">{r.report_number}</td>
                  <td className="px-4 py-3 font-medium text-gray-900 max-w-xs truncate">{r.title}</td>
                  <td className="px-4 py-3 text-gray-600">{r.submitter_name}</td>
                  <td className="px-4 py-3 text-gray-600">{r.cost_center_name}</td>
                  <td className="px-4 py-3 text-gray-900 font-medium">
                    {Number(r.total_amount).toLocaleString()} {r.base_currency}
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {format(new Date(r.created_at), 'dd MMM yyyy')}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <Link to={`/expenses/${r.id}`} className="p-1.5 rounded hover:bg-gray-200 text-gray-500 hover:text-gray-700">
                        <Eye size={14} />
                      </Link>
                      {canEdit(r) && (
                        <Link to={`/expenses/${r.id}/edit`} className="p-1.5 rounded hover:bg-gray-200 text-gray-500 hover:text-gray-700">
                          <Pencil size={14} />
                        </Link>
                      )}
                      {canDelete(r) && (
                        <button
                          onClick={() => setDeleteId(r.id)}
                          className="p-1.5 rounded hover:bg-red-100 text-gray-500 hover:text-red-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {deleteId && (
        <ConfirmDialog
          title="Delete Report"
          message="Are you sure you want to delete this expense report? This action cannot be undone."
          danger
          onConfirm={() => doDelete(deleteId)}
          onCancel={() => setDeleteId(null)}
        />
      )}
    </div>
  )
}
