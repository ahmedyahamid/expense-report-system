import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { getUsers, createUser, updateUser, deleteUser, getCostCenters, apiError } from '../../services/api'
import { useAuth } from '../../contexts/AuthContext'
import Modal from '../../components/ui/Modal'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import Spinner from '../../components/ui/Spinner'
import { Plus, Pencil, UserX } from 'lucide-react'
import { format } from 'date-fns'
import toast from 'react-hot-toast'

const ROLES = ['regular_user', 'cost_center_owner', 'admin', 'super_admin']

function UserForm({ user, costCenters, onClose, isSuperAdmin }) {
  const qc = useQueryClient()
  const isEdit = !!user
  const [form, setForm] = useState({
    email: user?.email ?? '',
    full_name: user?.full_name ?? '',
    password: '',
    role: user?.role ?? 'regular_user',
    cost_center_id: user?.cost_center_id ?? '',
    is_active: user?.is_active ?? true,
  })
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = { ...form, cost_center_id: form.cost_center_id || null }
      if (!isEdit && !payload.password) { toast.error('Password is required'); setSaving(false); return }
      if (!payload.password) delete payload.password
      if (isEdit) await updateUser(user.id, payload)
      else await createUser(payload)
      qc.invalidateQueries({ queryKey: ['users'] })
      toast.success(isEdit ? 'User updated' : 'User created')
      onClose()
    } catch (err) {
      toast.error(apiError(err, 'Save failed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className="label">Full Name</label>
          <input className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required />
        </div>
        <div className="col-span-2">
          <label className="label">Email</label>
          <input type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required disabled={isEdit} />
        </div>
        <div className="col-span-2">
          <label className="label">{isEdit ? 'New Password (leave blank to keep)' : 'Password'}</label>
          <input type="password" className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required={!isEdit} minLength={6} placeholder={isEdit ? '••••••' : ''} />
        </div>
        <div>
          <label className="label">Role</label>
          <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {ROLES.filter((r) => isSuperAdmin || !['admin', 'super_admin'].includes(r)).map((r) => (
              <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Cost Center</label>
          <select className="input" value={form.cost_center_id} onChange={(e) => setForm({ ...form, cost_center_id: e.target.value })}>
            <option value="">— None —</option>
            {costCenters.map((cc) => <option key={cc.id} value={cc.id}>{cc.name}</option>)}
          </select>
        </div>
        {isEdit && (
          <div className="col-span-2 flex items-center gap-2">
            <input type="checkbox" id="is_active" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="rounded" />
            <label htmlFor="is_active" className="text-sm text-gray-700">Active</label>
          </div>
        )}
      </div>
      <div className="flex gap-3 justify-end pt-2">
        <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
        <button type="submit" disabled={saving} className="btn-primary">
          {saving ? <Spinner size="sm" /> : null} {isEdit ? 'Update' : 'Create'}
        </button>
      </div>
    </form>
  )
}

export default function Users() {
  const { isSuperAdmin } = useAuth()
  const qc = useQueryClient()
  const [modal, setModal] = useState(null) // null | 'create' | {user}
  const [deleteId, setDeleteId] = useState(null)

  const { data, isLoading } = useQuery({ queryKey: ['users'], queryFn: () => getUsers() })
  const { data: costCenters = [] } = useQuery({ queryKey: ['cost-centers'], queryFn: () => getCostCenters() })

  const { mutate: doDelete } = useMutation({
    mutationFn: deleteUser,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); toast.success('User deactivated'); setDeleteId(null) },
    onError: (err) => toast.error(apiError(err, 'Failed')),
  })

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Users</h1>
        <button onClick={() => setModal('create')} className="btn-primary">
          <Plus size={16} /> New User
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Spinner /></div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {['Name', 'Email', 'Role', 'Cost Center', 'Status', 'Created', ''].map((h) => (
                  <th key={h} className="px-4 py-3 text-left font-medium text-gray-500 text-xs">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data?.items?.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{u.full_name}</td>
                  <td className="px-4 py-3 text-gray-600">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className="badge bg-brand-100 text-brand-700 capitalize">{u.role.replace(/_/g, ' ')}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {costCenters.find((cc) => cc.id === u.cost_center_id)?.name ?? '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${u.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{format(new Date(u.created_at), 'dd MMM yyyy')}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => setModal(u)} className="p-1.5 rounded hover:bg-gray-200 text-gray-500 hover:text-gray-700">
                        <Pencil size={14} />
                      </button>
                      <button onClick={() => setDeleteId(u.id)} className="p-1.5 rounded hover:bg-red-100 text-gray-500 hover:text-red-600">
                        <UserX size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <Modal title={modal === 'create' ? 'Create User' : 'Edit User'} onClose={() => setModal(null)}>
          <UserForm
            user={modal === 'create' ? null : modal}
            costCenters={costCenters}
            onClose={() => setModal(null)}
            isSuperAdmin={isSuperAdmin}
          />
        </Modal>
      )}

      {deleteId && (
        <ConfirmDialog
          title="Deactivate User"
          message="Deactivate this user? They will lose access but their data is preserved."
          danger
          onConfirm={() => doDelete(deleteId)}
          onCancel={() => setDeleteId(null)}
        />
      )}
    </div>
  )
}
