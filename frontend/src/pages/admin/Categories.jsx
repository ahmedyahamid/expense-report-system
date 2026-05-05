import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { getCategories, createCategory, updateCategory, apiError } from '../../services/api'
import Modal from '../../components/ui/Modal'
import Spinner from '../../components/ui/Spinner'
import { Plus, Pencil } from 'lucide-react'
import toast from 'react-hot-toast'

function CategoryForm({ cat, onClose }) {
  const qc = useQueryClient()
  const isEdit = !!cat
  const [form, setForm] = useState({ name: cat?.name ?? '', description: cat?.description ?? '', is_active: cat?.is_active ?? true })
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      if (isEdit) await updateCategory(cat.id, form)
      else await createCategory(form)
      qc.invalidateQueries({ queryKey: ['categories'] })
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
        <label className="label">Description</label>
        <textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      </div>
      {isEdit && (
        <div className="flex items-center gap-2">
          <input type="checkbox" id="cat_active" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="rounded" />
          <label htmlFor="cat_active" className="text-sm text-gray-700">Active</label>
        </div>
      )}
      <div className="flex gap-3 justify-end">
        <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
        <button type="submit" disabled={saving} className="btn-primary">{isEdit ? 'Update' : 'Create'}</button>
      </div>
    </form>
  )
}

export default function Categories() {
  const [modal, setModal] = useState(null)

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ['categories'],
    queryFn: () => getCategories({ active_only: false }),
  })

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Expense Categories</h1>
        <button onClick={() => setModal('create')} className="btn-primary"><Plus size={16} /> New Category</button>
      </div>

      {isLoading ? <div className="flex justify-center py-20"><Spinner /></div> : (
        <div className="card divide-y divide-gray-100">
          {categories.map((cat) => (
            <div key={cat.id} className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50">
              <div className="flex-1">
                <span className="font-medium text-gray-900 text-sm">{cat.name}</span>
                {cat.description && <p className="text-xs text-gray-500 mt-0.5">{cat.description}</p>}
              </div>
              <span className={`badge ${cat.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'}`}>
                {cat.is_active ? 'Active' : 'Inactive'}
              </span>
              <button onClick={() => setModal(cat)} className="p-1.5 rounded hover:bg-gray-200 text-gray-400 hover:text-gray-600">
                <Pencil size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {modal && (
        <Modal title={modal === 'create' ? 'New Category' : 'Edit Category'} onClose={() => setModal(null)}>
          <CategoryForm cat={modal === 'create' ? null : modal} onClose={() => setModal(null)} />
        </Modal>
      )}
    </div>
  )
}
