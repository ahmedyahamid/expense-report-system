import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { getReport, approveReport, exportPdf, exportExcel, apiError } from '../../services/api'
import { useAuth } from '../../contexts/AuthContext'
import StatusBadge from '../../components/ui/StatusBadge'
import Spinner from '../../components/ui/Spinner'
import Modal from '../../components/ui/Modal'
import { ArrowLeft, FileDown, FileSpreadsheet, CheckCircle, XCircle, Pencil } from 'lucide-react'
import { format } from 'date-fns'
import toast from 'react-hot-toast'

function ApprovalModal({ reportId, action, onClose }) {
  const qc = useQueryClient()
  const [comments, setComments] = useState('')
  const [loading, setLoading] = useState(false)
  const isReject = action === 'reject'

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (isReject && !comments.trim()) { toast.error('Reason is required for rejection'); return }
    setLoading(true)
    try {
      await approveReport(reportId, { action, comments: comments || undefined })
      qc.invalidateQueries({ queryKey: ['report', String(reportId)] })
      qc.invalidateQueries({ queryKey: ['reports'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(isReject ? 'Report rejected' : 'Report approved')
      onClose()
    } catch (err) {
      toast.error(apiError(err, 'Action failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal title={isReject ? 'Reject Report' : 'Approve Report'} onClose={onClose} size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">{isReject ? 'Rejection reason' : 'Comments (optional)'}</label>
          <textarea
            className="input"
            rows={3}
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            placeholder={isReject ? 'Please explain why this report is being rejected…' : 'Any notes for the submitter…'}
            required={isReject}
            autoFocus
          />
        </div>
        <div className="flex gap-3 justify-end">
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
          <button type="submit" disabled={loading} className={isReject ? 'btn-danger' : 'btn-primary'}>
            {loading ? <Spinner size="sm" /> : null}
            {isReject ? 'Reject' : 'Approve'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export default function ExpenseDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, isAdmin } = useAuth()
  const [approvalModal, setApprovalModal] = useState(null) // 'approve' | 'reject'

  const { data: report, isLoading } = useQuery({
    queryKey: ['report', id],
    queryFn: () => getReport(id),
  })

  const isPendingMyApproval = report?.approval_steps?.some(
    (s) => s.approver_id === user?.id && s.status === 'pending'
  )
  const canApprove = isPendingMyApproval || (isAdmin && ['submitted', 'under_review'].includes(report?.status))
  const canEdit = report && (report.status === 'draft' || report.status === 'rejected') &&
    (report.submitter?.id === user?.id || isAdmin)

  const handleExportPdf = async () => {
    try {
      const blob = await exportPdf(id)
      downloadBlob(blob, `${report.report_number}.pdf`)
    } catch { toast.error('Export failed') }
  }

  const handleExportExcel = async () => {
    try {
      const blob = await exportExcel(id)
      downloadBlob(blob, `${report.report_number}.xlsx`)
    } catch { toast.error('Export failed') }
  }

  if (isLoading) return <div className="flex justify-center py-20"><Spinner /></div>
  if (!report) return <p className="text-gray-500">Report not found.</p>

  return (
    <div className="max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex items-start gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 mt-0.5">
          <ArrowLeft size={18} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-bold text-gray-900">{report.title}</h1>
            <StatusBadge status={report.status} />
          </div>
          <p className="text-sm text-gray-500 mt-0.5 font-mono">{report.report_number}</p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {canEdit && (
            <Link to={`/expenses/${id}/edit`} className="btn-secondary btn-sm">
              <Pencil size={14} /> Edit
            </Link>
          )}
          <button onClick={handleExportPdf} className="btn-secondary btn-sm">
            <FileDown size={14} /> PDF
          </button>
          <button onClick={handleExportExcel} className="btn-secondary btn-sm">
            <FileSpreadsheet size={14} /> Excel
          </button>
          {canApprove && (
            <>
              <button onClick={() => setApprovalModal('approve')} className="btn-primary btn-sm">
                <CheckCircle size={14} /> Approve
              </button>
              <button onClick={() => setApprovalModal('reject')} className="btn-danger btn-sm">
                <XCircle size={14} /> Reject
              </button>
            </>
          )}
        </div>
      </div>

      {/* Rejection notice */}
      {report.rejection_reason && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
          <strong>Rejected:</strong> {report.rejection_reason}
        </div>
      )}

      {/* Meta */}
      <div className="card p-6">
        <dl className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
          {[
            ['Submitted By', report.submitter?.full_name],
            ['Cost Center', `${report.cost_center?.name} (${report.cost_center?.code})`],
            ['Base Currency', report.base_currency],
            ['Total Amount', `${Number(report.total_amount).toLocaleString()} ${report.base_currency}`],
            ['Created', format(new Date(report.created_at), 'dd MMM yyyy')],
            ['Submitted', report.submitted_at ? format(new Date(report.submitted_at), 'dd MMM yyyy HH:mm') : '—'],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-gray-500">{k}</dt>
              <dd className="font-medium text-gray-900 mt-0.5">{v}</dd>
            </div>
          ))}
          {report.description && (
            <div className="col-span-full">
              <dt className="text-gray-500">Description</dt>
              <dd className="text-gray-900 mt-0.5">{report.description}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* Line items */}
      <div className="card overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="font-semibold text-gray-900">Line Items</h2>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">#</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Category</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Description</th>
              <th className="px-4 py-2 text-right text-xs font-medium text-gray-500">Amount</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Currency</th>
              <th className="px-4 py-2 text-right text-xs font-medium text-gray-500">Base Amount</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Receipt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {report.line_items.map((item, i) => (
              <tr key={item.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 text-gray-400">{i + 1}</td>
                <td className="px-4 py-3 text-gray-600">{item.category.name}</td>
                <td className="px-4 py-3 text-gray-900">{item.description}</td>
                <td className="px-4 py-3 text-right text-gray-900">{Number(item.amount).toLocaleString()}</td>
                <td className="px-4 py-3 text-gray-500">{item.currency}</td>
                <td className="px-4 py-3 text-right font-medium text-gray-900">
                  {Number(item.amount_base_currency).toLocaleString()} {report.base_currency}
                </td>
                <td className="px-4 py-3">
                  <a
                    href={item.receipt_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-brand-600 hover:underline text-xs"
                  >
                    {item.receipt_filename_original}
                  </a>
                </td>
              </tr>
            ))}
            <tr className="bg-gray-50 font-semibold">
              <td colSpan={5} className="px-4 py-3 text-right text-gray-700">Total</td>
              <td className="px-4 py-3 text-right text-gray-900">
                {Number(report.total_amount).toLocaleString()} {report.base_currency}
              </td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>

      {/* Approval steps */}
      {report.approval_steps?.length > 0 && (
        <div className="card p-6">
          <h2 className="font-semibold text-gray-900 mb-4">Approval Chain</h2>
          <div className="space-y-3">
            {report.approval_steps.map((step) => (
              <div key={step.id} className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                  {step.step_order}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm text-gray-900">{step.approver_name}</span>
                    <StatusBadge status={step.status} />
                    {step.acted_at && (
                      <span className="text-xs text-gray-400">
                        {format(new Date(step.acted_at), 'dd MMM yyyy')}
                      </span>
                    )}
                  </div>
                  {step.comments && <p className="text-sm text-gray-600 mt-1 italic">"{step.comments}"</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Audit log */}
      {report.audit_logs?.length > 0 && (
        <div className="card p-6">
          <h2 className="font-semibold text-gray-900 mb-4">Activity Log</h2>
          <div className="space-y-2">
            {report.audit_logs.map((log) => (
              <div key={log.id} className="flex items-start gap-3 text-sm">
                <div className="w-2 h-2 rounded-full bg-brand-400 mt-1.5 flex-shrink-0" />
                <div>
                  <span className="font-medium text-gray-900">{log.user_name}</span>
                  <span className="text-gray-500"> {log.action}</span>
                  {log.new_status && (
                    <span className="text-gray-500"> → <StatusBadge status={log.new_status} /></span>
                  )}
                  {log.comments && <p className="text-gray-500 mt-0.5 italic text-xs">"{log.comments}"</p>}
                  <p className="text-xs text-gray-400 mt-0.5">{format(new Date(log.created_at), 'dd MMM yyyy HH:mm')}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {approvalModal && (
        <ApprovalModal
          reportId={id}
          action={approvalModal}
          onClose={() => setApprovalModal(null)}
        />
      )}
    </div>
  )
}
