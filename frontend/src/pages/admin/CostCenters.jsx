import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { getCostCenters, createCostCenter, updateCostCenter, deleteCostCenter, getUsers, apiError } from '../../services/api'
import Modal from '../../components/ui/Modal'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import Spinner from '../../components/ui/Spinner'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'

function CostCenterForm({ cc, onClose }) {
  const qc = useQueryClient()
  const isEdit = !!cc
  const [form, setForm] = useState({
    name: cc?.name ?? '',
    code: cc?.code ?? '',
    description: cc?.description ?? '',
    owner_id: cc?.owner_id ?? '',
  })
  const [saving, setSaving] = useState(false)

  const { data: usersData } = useQuery({
    queryKey: ['users', 'all-active'],
    queryFn: () => getUsers({ limit: 500, is_active: true }),
  })
  const users = usersData?.items ?? []

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.owner_id) {
      toast.error('Owner is required')
      return
    }
    setSaving(true)
    try {
      const payload = {
        ...form,
        owner_id: Number(form.owner_id),
        description: form.description || null,
      }
      if (isEdit) await updateCostCenter(cc.id, payload)
      else await createCostCenter(payload)
      qc.invalidateQueries({ queryKey: ['cost-centers'] })
      toast.success(isEdit ? 'Updated' : 'Created')
      onClose()
    } catch (err) {
      toast.error(apiError(err, 'Save failed'))
    } finally { setSaving(false) }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="label">Name</label>
        <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
      </div>
      <div>
        <label className="label">Code</label>
        <input
          className="input font-mono"
          value={form.code}
          onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
          required
          placeholder="e.g. SALES-01"
          disabled={isEdit}
        />
      </div>
      <div>
        <label className="label">Owner <span className="text-red-500">*</span></label>
        <select
          className="input"
          value={form.owner_id}
          onChange={(e) => setForm({ ...form, owner_id: e.target.value })}
          required
        >
          <option value="">— Select owner —</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name} ({u.email})
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Description</label>
        <textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      </div>
      <div className="flex gap-3 justify-end">
        <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
        <button type="submit" disabled={saving} className="btn-primary">{isEdit ? 'Update' : 'Create'}</button>
      </div>
    </form>
  )
}

export default function CostCenters() {
  const qc = useQueryClient()
  const [modal, setModal] = useState(null)
  const [deleteId, setDeleteId] = useState(null)

  const { data: costCenters = [], isLoading } = useQuery({
    queryKey: ['cost-centers'],
    queryFn: () => getCostCenters(),
  })

  const { mutate: doDelete } = useMutation({
    mutationFn: deleteCostCenter,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['cost-centers'] }); toast.success('Deactivated'); setDeleteId(null) },
    onError: (err) => toast.error(apiError(err, 'Failed')),
  })

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Cost Centers</h1>
        <button onClick={() => setModal('create')} className="btn-primary"><Plus size={16} /> New Cost Center</button>
      </div>

      {isLoading ? <div className="flex justify-center py-20"><Spinner /></div> : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {['Name', 'Code', 'Owner', 'Status', ''].map((h) => (
                  <th key={h} className="px-4 py-3 text-left font-medium text-gray-500 text-xs">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {costCenters.map((cc) => (
                <tr key={cc.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{cc.name}</td>
                  <td className="px-4 py-3 font-mono text-gray-600 text-xs">{cc.code}</td>
                  <td className="px-4 py-3 text-gray-600">{cc.owner_name ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`badge ${cc.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {cc.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => setModal(cc)} className="p-1.5 rounded hover:bg-gray-200 text-gray-500"><Pencil size={14} /></button>
                      <button onClick={() => setDeleteId(cc.id)} className="p-1.5 rounded hover:bg-red-100 text-gray-500 hover:text-red-600"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <Modal title={modal === 'create' ? 'New Cost Center' : 'Edit Cost Center'} onClose={() => setModal(null)}>
          <CostCenterForm cc={modal === 'create' ? null : modal} onClose={() => setModal(null)} />
        </Modal>
      )}

      {deleteId && (
        <ConfirmDialog title="Deactivate Cost Center" message="Deactivate this cost center?" danger
          onConfirm={() => doDelete(deleteId)} onCancel={() => setDeleteId(null)} />
      )}
    </div>
  )
}
