import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { getCostCenters } from '../../services/api'
import { useAuth } from '../../contexts/AuthContext'
import Spinner from '../../components/ui/Spinner'
import { Building2, ChevronRight } from 'lucide-react'

function BudgetBar({ budget, spent }) {
  const b = Number(budget)
  const s = Number(spent)
  const hasBudget = b > 0
  const pct = hasBudget ? Math.min((s / b) * 100, 100) : 0
  const over = hasBudget && s > b

  const fmt = (n) =>
    n >= 1_000_000
      ? `${(n / 1_000_000).toFixed(1)}M`
      : n >= 1_000
      ? `${(n / 1_000).toFixed(0)}K`
      : n.toFixed(0)

  return (
    <div className="mt-3 space-y-1.5">
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>
          Spent <span className={`font-semibold ${over ? 'text-red-600' : 'text-gray-700'}`}>{fmt(s)}</span>
          {hasBudget && (
            <> / Budget <span className="font-semibold text-gray-700">{fmt(b)}</span></>
          )}
        </span>
        {hasBudget && (
          <span className={`font-medium ${over ? 'text-red-600' : 'text-gray-500'}`}>
            {over ? 'Over budget' : `${Math.round((s / b) * 100)}%`}
          </span>
        )}
      </div>
      {hasBudget && (
        <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${over ? 'bg-red-500' : 'bg-brand-500'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
      {!hasBudget && s > 0 && (
        <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
          <div className="h-full rounded-full bg-gray-300 w-full" />
        </div>
      )}
    </div>
  )
}

export default function CostCenterList() {
  const { isAdmin } = useAuth()

  const { data: costCenters = [], isLoading } = useQuery({
    queryKey: ['cost-centers'],
    queryFn: () => getCostCenters(),
  })

  if (isLoading) return <div className="flex justify-center py-20"><Spinner /></div>

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Cost Centers</h1>
          <p className="text-sm text-gray-500 mt-1">
            {isAdmin ? 'All cost centers across the organisation' : 'Your assigned cost center(s)'}
          </p>
        </div>
      </div>

      {costCenters.length === 0 ? (
        <div className="card p-12 text-center">
          <Building2 size={36} className="text-gray-300 mx-auto mb-3" />
          <p className="text-gray-400">No cost centers found.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {costCenters.map((cc) => (
            <Link
              key={cc.id}
              to={`/cost-centers/${cc.id}`}
              className="card p-5 hover:shadow-md transition-shadow group flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-brand-50 flex items-center justify-center flex-shrink-0">
                    <Building2 size={20} className="text-brand-500" />
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900 group-hover:text-brand-600 transition-colors">
                      {cc.name}
                    </p>
                    <p className="text-xs font-mono text-gray-400 mt-0.5">{cc.code}</p>
                    {cc.owner_name && (
                      <p className="text-xs text-gray-500 mt-1">Owner: {cc.owner_name}</p>
                    )}
                    <span className={`inline-flex mt-2 items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                      cc.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'
                    }`}>
                      {cc.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
                <ChevronRight size={16} className="text-gray-300 group-hover:text-brand-500 mt-1 flex-shrink-0 transition-colors" />
              </div>

              <BudgetBar budget={cc.total_budget} spent={cc.total_spent} />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
