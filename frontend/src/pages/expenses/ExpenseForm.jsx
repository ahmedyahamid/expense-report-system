import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getReport, createReport, updateReport, addLineItem, removeLineItem,
  submitReport, getCostCenters, getCategories, apiError,
} from '../../services/api'
import Spinner from '../../components/ui/Spinner'
import StatusBadge from '../../components/ui/StatusBadge'
import { Plus, Trash2, Upload, Send, Save, ArrowLeft } from 'lucide-react'
import toast from 'react-hot-toast'

const CURRENCIES = ['USD', 'EUR', 'GBP', 'EGP', 'AED', 'SAR', 'JPY', 'CNY']

function LineItemForm({ reportId, onAdded, onClose }) {
  const [form, setForm] = useState({ category_id: '', description: '', amount: '', currency: 'USD', exchange_rate: '1' })
  const [file, setFile] = useState(null)
  const [loading, setLoading] = useState(false)

  const { data: categories = [] } = useQuery({ queryKey: ['categories'], queryFn: () => getCategories() })

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!file) { toast.error('Receipt is required'); return }
    setLoading(true)
    try {
      const fd = new FormData()
      fd.append('category_id', form.category_id)
      fd.append('description', form.description)
      fd.append('amount', form.amount)
      fd.append('currency', form.currency)
      fd.append('exchange_rate', form.exchange_rate)
      fd.append('receipt', file)
      await addLineItem(reportId, fd)
      onAdded()
      onClose()
    } catch (err) {
      toast.error(apiError(err, 'Failed to add line item'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="border border-gray-200 rounded-xl p-4 space-y-3 bg-gray-50">
      <h4 className="font-medium text-sm text-gray-700">Add Line Item</h4>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="label">Category</label>
          <select className="input" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} required>
            <option value="">Select category…</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="col-span-2">
          <label className="label">Description</label>
          <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required placeholder="What was this expense for?" />
        </div>
        <div>
          <label className="label">Amount</label>
          <input type="number" step="0.01" min="0" className="input" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
        </div>
        <div>
          <label className="label">Currency</label>
          <select className="input" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Exchange Rate to Base CCY</label>
          <input type="number" step="0.000001" min="0" className="input" value={form.exchange_rate} onChange={(e) => setForm({ ...form, exchange_rate: e.target.value })} required />
        </div>
        <div>
          <label className="label">Amount (Base CCY)</label>
          <input className="input bg-gray-100" readOnly value={form.amount && form.exchange_rate ? (parseFloat(form.amount) * parseFloat(form.exchange_rate)).toFixed(2) : ''} />
        </div>
        <div className="col-span-2">
          <label className="label">Receipt <span className="text-red-500">*</span></label>
          <label className="flex items-center gap-2 border-2 border-dashed border-gray-300 rounded-lg p-3 cursor-pointer hover:border-brand-400 transition-colors">
            <Upload size={16} className="text-gray-400" />
            <span className="text-sm text-gray-500">{file ? file.name : 'Click to upload (PDF, JPG, PNG, WEBP — max 10MB)'}</span>
            <input type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setFile(e.target.files[0])} required />
          </label>
        </div>
      </div>
      <div className="flex gap-2 pt-1">
        <button type="submit" disabled={loading} className="btn-primary btn-sm">
          {loading ? <Spinner size="sm" /> : <Plus size={14} />} Add
        </button>
        <button type="button" onClick={onClose} className="btn-secondary btn-sm">Cancel</button>
      </div>
    </form>
  )
}

export default function ExpenseForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const isEdit = !!id

  const [form, setForm] = useState({ title: '', description: '', cost_center_id: '', base_currency: 'USD' })
  const [showLineItemForm, setShowLineItemForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const { data: costCenters = [] } = useQuery({ queryKey: ['cost-centers'], queryFn: () => getCostCenters({ active_only: true }) })

  const { data: report, isLoading: reportLoading } = useQuery({
    queryKey: ['report', id],
    queryFn: () => getReport(id),
    enabled: isEdit,
  })

  useEffect(() => {
    if (report) {
      setForm({
        title: report.title,
        description: report.description || '',
        cost_center_id: report.cost_center_id,
        base_currency: report.base_currency,
      })
    }
  }, [report])

  const canEdit = !report || report.status === 'draft' || report.status === 'rejected'

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      if (isEdit) {
        await updateReport(id, form)
        qc.invalidateQueries({ queryKey: ['report', id] })
        toast.success('Report updated')
      } else {
        const r = await createReport(form)
        qc.invalidateQueries({ queryKey: ['reports'] })
        toast.success('Report created')
        navigate(`/expenses/${r.id}/edit`)
      }
    } catch (err) {
      toast.error(apiError(err, 'Save failed'))
    } finally {
      setSaving(false)
    }
  }

  const handleSubmit = async () => {
    if (!report?.line_items?.length) { toast.error('Add at least one line item before submitting'); return }
    setSubmitting(true)
    try {
      await submitReport(id)
      qc.invalidateQueries({ queryKey: ['reports'] })
      qc.invalidateQueries({ queryKey: ['report', id] })
      toast.success('Report submitted for approval')
      navigate(`/expenses/${id}`)
    } catch (err) {
      toast.error(apiError(err, 'Submit failed'))
    } finally {
      setSubmitting(false)
    }
  }

  const { mutate: doRemoveItem } = useMutation({
    mutationFn: ({ itemId }) => removeLineItem(id, itemId),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['report', id] }); toast.success('Item removed') },
    onError: (err) => toast.error(apiError(err, 'Failed')),
  })

  if (isEdit && reportLoading) return <div className="flex justify-center py-20"><Spinner /></div>

  return (
    <div className="max-w-3xl space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500">
          <ArrowLeft size={18} />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">
            {isEdit ? `Edit ${report?.report_number}` : 'New Expense Report'}
          </h1>
          {report && <StatusBadge status={report.status} className="mt-1" />}
        </div>
      </div>

      {/* Rejection notice */}
      {report?.rejection_reason && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
          <strong>Rejected:</strong> {report.rejection_reason}
        </div>
      )}

      {/* Report header form */}
      <div className="card p-6">
        <h2 className="text-base font-semibold text-gray-900 mb-4">Report Details</h2>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="label">Title <span className="text-red-500">*</span></label>
            <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required disabled={!canEdit} placeholder="e.g. Q1 Sales Trip — New York" />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} disabled={!canEdit} placeholder="Optional notes…" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Cost Center <span className="text-red-500">*</span></label>
              <select className="input" value={form.cost_center_id} onChange={(e) => setForm({ ...form, cost_center_id: e.target.value })} required disabled={!canEdit}>
                <option value="">Select cost center…</option>
                {costCenters.map((cc) => <option key={cc.id} value={cc.id}>{cc.name} ({cc.code})</option>)}
              </select>
            </div>
            <div>
              <label className="label">Base Currency</label>
              <select className="input" value={form.base_currency} onChange={(e) => setForm({ ...form, base_currency: e.target.value })} disabled={!canEdit}>
                {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>
          {canEdit && (
            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={saving} className="btn-primary btn-sm">
                <Save size={14} /> {saving ? 'Saving…' : 'Save Details'}
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Line items */}
      {isEdit && (
        <div className="card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">
              Line Items
              {report?.total_amount > 0 && (
                <span className="ml-2 text-brand-700 font-bold">
                  = {Number(report.total_amount).toLocaleString()} {report.base_currency}
                </span>
              )}
            </h2>
            {canEdit && !showLineItemForm && (
              <button onClick={() => setShowLineItemForm(true)} className="btn-secondary btn-sm">
                <Plus size={14} /> Add Item
              </button>
            )}
          </div>

          {showLineItemForm && (
            <LineItemForm
              reportId={id}
              onAdded={() => qc.invalidateQueries({ queryKey: ['report', id] })}
              onClose={() => setShowLineItemForm(false)}
            />
          )}

          {report?.line_items?.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">No line items yet. Add at least one before submitting.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {report?.line_items?.map((item, i) => (
                <div key={item.id} className="py-3 flex items-start gap-3">
                  <span className="text-xs text-gray-400 w-5 pt-0.5">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">{item.category.name}</span>
                    </div>
                    <p className="text-sm text-gray-900 mt-0.5">{item.description}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {Number(item.amount).toLocaleString()} {item.currency}
                      {item.currency !== report.base_currency && (
                        <> × {item.exchange_rate} = <strong>{Number(item.amount_base_currency).toLocaleString()} {report.base_currency}</strong></>
                      )}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">Receipt: {item.receipt_filename_original}</p>
                  </div>
                  {canEdit && (
                    <button onClick={() => doRemoveItem({ itemId: item.id })} className="p-1.5 rounded hover:bg-red-100 text-gray-400 hover:text-red-600 flex-shrink-0">
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Submit button */}
      {isEdit && canEdit && (
        <div className="flex justify-end gap-3">
          <button
            onClick={handleSubmit}
            disabled={submitting || !report?.line_items?.length}
            className="btn-primary"
          >
            <Send size={16} /> {submitting ? 'Submitting…' : 'Submit for Approval'}
          </button>
        </div>
      )}
    </div>
  )
}
