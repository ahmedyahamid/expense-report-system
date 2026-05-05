import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { getWorkflows, createWorkflow, deleteWorkflow, getCostCenters, getUsers, apiError } from '../../services/api'
import Modal from '../../components/ui/Modal'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import Spinner from '../../components/ui/Spinner'
import { Plus, Trash2, GitBranch } from 'lucide-react'
import toast from 'react-hot-toast'

function WorkflowForm({ costCenters, users, onClose }) {
  const qc = useQueryClient()
  const [form, setForm] = useState({ cost_center_id: '', approver_id: '', step_order: 1, threshold_amount: '' })
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      await createWorkflow({
        cost_center_id: parseInt(form.cost_center_id),
        approver_id: parseInt(form.approver_id),
        step_order: parseInt(form.step_order),
        threshold_amount: form.threshold_amount ? parseFloat(form.threshold_amount) : null,
      })
      qc.invalidateQueries({ queryKey: ['workflows'] })
      toast.success('Workflow step added')
      onClose()
    } catch (err) {
      toast.error(apiError(err, 'Save failed'))
    } finally { setSaving(false) }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="label">Cost Center</label>
        <select className="input" value={form.cost_center_id} onChange={(e) => setForm({ ...form, cost_center_id: e.target.value })} required>
          <option value="">Select…</option>
          {costCenters.map((cc) => <option key={cc.id} value={cc.id}>{cc.name} ({cc.code})</option>)}
        </select>
      </div>
      <div>
        <label className="label">Approver</label>
        <select className="input" value={form.approver_id} onChange={(e) => setForm({ ...form, approver_id: e.target.value })} required>
          <option value="">Select…</option>
          {users?.items?.map((u) => <option key={u.id} value={u.id}>{u.full_name} ({u.role.replace(/_/g, ' ')})</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Step Order</label>
          <input type="number" min="1" className="input" value={form.step_order} onChange={(e) => setForm({ ...form, step_order: e.target.value })} required />
        </div>
        <div>
          <label className="label">Min Amount Threshold (optional)</label>
          <input type="number" step="0.01" min="0" className="input" value={form.threshold_amount} onChange={(e) => setForm({ ...form, threshold_amount: e.target.value })} placeholder="Leave blank = always applies" />
        </div>
      </div>
      <p className="text-xs text-gray-500">
        If a threshold is set, this step only applies when the report total ≥ that amount.
        Steps execute in ascending step_order.
      </p>
      <div className="flex gap-3 justify-end">
        <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
        <button type="submit" disabled={saving} className="btn-primary">Add Step</button>
      </div>
    </form>
  )
}

export default function Workflows() {
  const qc = useQueryClient()
  const [showModal, setShowModal] = useState(false)
  const [deleteId, setDeleteId] = useState(null)
  const [filterCc, setFilterCc] = useState('')

  const { data: workflows = [], isLoading } = useQuery({
    queryKey: ['workflows'],
    queryFn: () => getWorkflows(),
  })
  const { data: costCenters = [] } = useQuery({ queryKey: ['cost-centers'], queryFn: () => getCostCenters() })
  const { data: users } = useQuery({ queryKey: ['users'], queryFn: () => getUsers({ limit: 200 }) })

  const { mutate: doDelete } = useMutation({
    mutationFn: deleteWorkflow,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['workflows'] }); toast.success('Removed'); setDeleteId(null) },
    onError: (err) => toast.error(apiError(err, 'Failed')),
  })

  const filtered = filterCc ? workflows.filter((w) => w.cost_center_id === parseInt(filterCc)) : workflows

  // Group by cost center
  const groups = filtered.reduce((acc, wf) => {
    const key = wf.cost_center_id
    if (!acc[key]) acc[key] = []
    acc[key].push(wf)
    return acc
  }, {})

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Approval Workflows</h1>
        <button onClick={() => setShowModal(true)} className="btn-primary"><Plus size={16} /> Add Step</button>
      </div>

      <div>
        <label className="label">Filter by Cost Center</label>
        <select className="input max-w-xs" value={filterCc} onChange={(e) => setFilterCc(e.target.value)}>
          <option value="">All Cost Centers</option>
          {costCenters.map((cc) => <option key={cc.id} value={cc.id}>{cc.name}</option>)}
        </select>
      </div>

      {isLoading ? <div className="flex justify-center py-20"><Spinner /></div> : (
        Object.entries(groups).length === 0 ? (
          <div className="card p-12 text-center">
            <GitBranch size={32} className="text-gray-300 mx-auto mb-3" />
            <p className="text-gray-400">No workflow steps configured yet.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {Object.entries(groups).map(([ccId, steps]) => {
              const cc = costCenters.find((c) => c.id === parseInt(ccId))
              return (
                <div key={ccId} className="card overflow-hidden">
                  <div className="px-5 py-3 bg-gray-50 border-b border-gray-200">
                    <h3 className="font-semibold text-gray-800 text-sm">
                      {cc?.name ?? `Cost Center #${ccId}`}
                      <span className="ml-2 font-mono text-gray-400 text-xs">{cc?.code}</span>
                    </h3>
                  </div>
                  <div className="divide-y divide-gray-100">
                    {steps.sort((a, b) => a.step_order - b.step_order).map((step) => (
                      <div key={step.id} className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50">
                        <div className="w-7 h-7 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                          {step.step_order}
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-medium text-gray-900">{step.approver_name}</p>
                          {step.threshold_amount != null && (
                            <p className="text-xs text-gray-500 mt-0.5">
                              Applies when amount ≥ {Number(step.threshold_amount).toLocaleString()}
                            </p>
                          )}
                        </div>
                        <span className={`badge ${step.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'}`}>
                          {step.is_active ? 'Active' : 'Inactive'}
                        </span>
                        <button onClick={() => setDeleteId(step.id)} className="p-1.5 rounded hover:bg-red-100 text-gray-400 hover:text-red-600">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )
      )}

      {showModal && (
        <Modal title="Add Workflow Step" onClose={() => setShowModal(false)}>
          <WorkflowForm costCenters={costCenters} users={users} onClose={() => setShowModal(false)} />
        </Modal>
      )}

      {deleteId && (
        <ConfirmDialog title="Remove Step" message="Remove this workflow step?" danger
          onConfirm={() => doDelete(deleteId)} onCancel={() => setDeleteId(null)} />
      )}
    </div>
  )
}
