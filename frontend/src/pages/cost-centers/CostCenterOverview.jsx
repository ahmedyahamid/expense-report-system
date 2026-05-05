import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { getCostCenterOverview, getCategories, setCostCenterBudgets, apiError } from '../../services/api'
import { useAuth } from '../../contexts/AuthContext'
import Spinner from '../../components/ui/Spinner'
import { ArrowLeft, Building2, User, Calendar, FileText, Pencil, Check, X } from 'lucide-react'
import { format } from 'date-fns'
import toast from 'react-hot-toast'
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  LineChart, Line, ReferenceLine,
} from 'recharts'

// ── Palette ───────────────────────────────────────────────────────────────────
const STATUS_PALETTE = {
  draft:        { fill: '#9ca3af', label: 'Draft' },
  submitted:    { fill: '#3b82f6', label: 'Submitted' },
  under_review: { fill: '#f59e0b', label: 'Under Review' },
  approved:     { fill: '#22c55e', label: 'Approved' },
  rejected:     { fill: '#ef4444', label: 'Rejected' },
}

const BRAND   = '#0075A9'
const ORANGE  = '#E69C24'
const GREEN   = '#22c55e'
const RED     = '#ef4444'
const GRAY    = '#e5e7eb'

const fmt = (n) => {
  n = Number(n)
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)     return `${(n / 1_000).toFixed(0)}K`
  return n.toLocaleString(undefined, { maximumFractionDigits: 0 })
}

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

// ── Empty state ───────────────────────────────────────────────────────────────
function EmptyChart({ message }) {
  return (
    <div className="flex items-center justify-center h-full min-h-[160px] text-sm text-gray-400">
      {message}
    </div>
  )
}

// ── 1. Status Donut Chart ─────────────────────────────────────────────────────
function StatusDonut({ statusAmounts }) {
  const data = statusAmounts.filter((s) => s.count > 0).map((s) => ({
    name: STATUS_PALETTE[s.status]?.label ?? s.status,
    value: s.count,
    amount: Number(s.amount),
    fill: STATUS_PALETTE[s.status]?.fill ?? '#9ca3af',
  }))

  if (!data.length) return <EmptyChart message="No reports yet" />

  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Pie
          data={data}
          cx="50%"
          cy="50%"
          innerRadius="55%"
          outerRadius="80%"
          paddingAngle={3}
          dataKey="value"
        >
          {data.map((d, i) => <Cell key={i} fill={d.fill} />)}
        </Pie>
        <Tooltip
          formatter={(value, name, props) => [
            `${value} reports · ${fmt(props.payload.amount)}`,
            name,
          ]}
          contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }}
        />
        <Legend
          iconType="circle"
          iconSize={8}
          formatter={(value) => <span style={{ fontSize: 11, color: '#6b7280' }}>{value}</span>}
        />
      </PieChart>
    </ResponsiveContainer>
  )
}

// ── 2. Budget Gauge (stacked bar) ─────────────────────────────────────────────
function BudgetGauge({ totalBudget, totalSpent, totalPending }) {
  const budget  = Number(totalBudget)
  const spent   = Number(totalSpent)
  const pending = Number(totalPending)

  if (budget === 0 && spent === 0 && pending === 0) {
    return <EmptyChart message="No budget or spending data" />
  }

  const total     = Math.max(budget, spent + pending) || 1
  const spentPct  = Math.min((spent / total) * 100, 100)
  const pendPct   = Math.min((pending / total) * 100, 100 - spentPct)
  const remPct    = Math.max(100 - spentPct - pendPct, 0)
  const overBudget = spent > budget && budget > 0

  return (
    <div className="space-y-5 py-2">
      {/* Stacked bar */}
      <div className="h-8 rounded-lg overflow-hidden flex bg-gray-100">
        {spentPct > 0 && (
          <div
            className="h-full transition-all"
            style={{ width: `${spentPct}%`, background: overBudget ? RED : BRAND }}
            title={`Spent: ${fmt(spent)}`}
          />
        )}
        {pendPct > 0 && (
          <div
            className="h-full transition-all"
            style={{ width: `${pendPct}%`, background: ORANGE }}
            title={`Pending: ${fmt(pending)}`}
          />
        )}
        {remPct > 0 && (
          <div
            className="h-full transition-all"
            style={{ width: `${remPct}%`, background: GREEN, opacity: 0.4 }}
            title={`Remaining: ${fmt(budget - spent - pending)}`}
          />
        )}
      </div>

      {/* Legend */}
      <div className="grid grid-cols-3 gap-3 text-center">
        <div>
          <div className="w-3 h-3 rounded-full mx-auto mb-1" style={{ background: overBudget ? RED : BRAND }} />
          <p className="text-xs text-gray-500">Spent</p>
          <p className="text-sm font-semibold text-gray-900">{fmt(spent)}</p>
        </div>
        <div>
          <div className="w-3 h-3 rounded-full mx-auto mb-1" style={{ background: ORANGE }} />
          <p className="text-xs text-gray-500">Pending</p>
          <p className="text-sm font-semibold text-gray-900">{fmt(pending)}</p>
        </div>
        <div>
          <div className="w-3 h-3 rounded-full mx-auto mb-1" style={{ background: GREEN, opacity: 0.6 }} />
          <p className="text-xs text-gray-500">Remaining</p>
          <p className="text-sm font-semibold text-gray-900">
            {budget > 0
              ? (spent + pending > budget ? <span className="text-red-600">Over</span> : fmt(budget - spent - pending))
              : '—'}
          </p>
        </div>
      </div>

      {budget > 0 && (
        <p className="text-center text-xs text-gray-400">
          Annual budget: <span className="font-semibold text-gray-600">{fmt(budget)}</span>
          {overBudget && <span className="ml-2 text-red-500 font-medium">· Over budget by {fmt(spent - budget)}</span>}
        </p>
      )}
    </div>
  )
}

// ── 3. Category Bar Chart ─────────────────────────────────────────────────────
const CatTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs shadow">
      <p className="font-semibold text-gray-700 mb-1">{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.fill }}>{p.name}: {fmt(p.value)}</p>
      ))}
    </div>
  )
}

function CategoryBars({ categorySpending }) {
  const data = categorySpending
    .filter((c) => Number(c.budget) > 0 || Number(c.spent) > 0 || Number(c.pending) > 0)
    .map((c) => ({
      name: c.category_name.length > 18 ? c.category_name.slice(0, 16) + '…' : c.category_name,
      Budget: Number(c.budget),
      Spent: Number(c.spent),
      Pending: Number(c.pending),
      over: Number(c.spent) > Number(c.budget) && Number(c.budget) > 0,
    }))

  if (!data.length) return <EmptyChart message="No category data" />

  const height = Math.max(180, data.length * 52)

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" barCategoryGap="30%" barGap={4}
        margin={{ top: 0, right: 20, left: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke="#f3f4f6" />
        <XAxis type="number" tick={{ fontSize: 11, fill: '#9ca3af' }}
          tickFormatter={fmt} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" width={110}
          tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
        <Tooltip content={<CatTooltip />} cursor={{ fill: '#f9fafb' }} />
        <Legend iconType="circle" iconSize={8}
          formatter={(v) => <span style={{ fontSize: 11, color: '#6b7280' }}>{v}</span>} />
        <Bar dataKey="Budget" fill={GRAY} radius={[0, 4, 4, 0]}>
          {data.map((_, i) => <Cell key={i} fill={GRAY} />)}
        </Bar>
        <Bar dataKey="Spent" radius={[0, 4, 4, 0]}>
          {data.map((d, i) => <Cell key={i} fill={d.over ? RED : BRAND} />)}
        </Bar>
        <Bar dataKey="Pending" fill={ORANGE} radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

// ── 4. Monthly Trend Line ─────────────────────────────────────────────────────
const MonthTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs shadow">
      <p className="font-semibold text-gray-700 mb-1">{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color }}>{p.name}: {fmt(p.value)}</p>
      ))}
    </div>
  )
}

function MonthlyTrend({ monthlyTrend, totalBudget }) {
  const hasData = monthlyTrend.some((m) => Number(m.spent) > 0)
  const target = Number(monthlyTrend[0]?.budget_target ?? 0)

  const data = monthlyTrend.map((m) => ({
    name: MONTHS[m.month - 1],
    Spent: Number(m.spent),
  }))

  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ top: 8, right: 20, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#f3f4f6" vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9ca3af' }}
          axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }}
          tickFormatter={fmt} axisLine={false} tickLine={false} width={48} />
        <Tooltip content={<MonthTooltip />} />
        {target > 0 && (
          <ReferenceLine y={target} stroke={ORANGE} strokeDasharray="6 3"
            label={{ value: `Target ${fmt(target)}`, position: 'insideTopRight',
              fontSize: 10, fill: ORANGE }} />
        )}
        <Line type="monotone" dataKey="Spent" stroke={BRAND} strokeWidth={2.5}
          dot={{ r: 3, fill: BRAND }} activeDot={{ r: 5 }} />
      </LineChart>
    </ResponsiveContainer>
  )
}

// ── Budget Editor ─────────────────────────────────────────────────────────────
function BudgetEditor({ ccId, budgets, year, categories, onClose }) {
  const qc = useQueryClient()
  const [rows, setRows] = useState(() => {
    const map = Object.fromEntries(budgets.map((b) => [b.category_id, String(b.annual_budget)]))
    return categories.map((c) => ({ category_id: c.id, name: c.name, amount: map[c.id] ?? '' }))
  })

  const { mutate, isPending } = useMutation({
    mutationFn: () => setCostCenterBudgets(ccId, {
      year,
      budgets: rows
        .filter((r) => r.amount !== '')
        .map((r) => ({ category_id: r.category_id, annual_budget: parseFloat(r.amount) })),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cc-overview', ccId] })
      toast.success('Budgets saved')
      onClose()
    },
    onError: (err) => toast.error(apiError(err, 'Failed to save budgets')),
  })

  return (
    <div className="card p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-gray-900">Edit Budgets — {year}</h3>
        <div className="flex gap-2">
          <button onClick={onClose} className="btn-secondary btn-sm"><X size={14} /> Cancel</button>
          <button onClick={() => mutate()} disabled={isPending} className="btn-primary btn-sm">
            <Check size={14} /> Save
          </button>
        </div>
      </div>
      <div className="divide-y divide-gray-100">
        {rows.map((row, i) => (
          <div key={row.category_id} className="flex items-center gap-4 py-2">
            <span className="flex-1 text-sm text-gray-700">{row.name}</span>
            <input
              type="number" min="0" step="100"
              className="input w-40 text-right" placeholder="0"
              value={row.amount}
              onChange={(e) => {
                const next = [...rows]
                next[i] = { ...next[i], amount: e.target.value }
                setRows(next)
              }}
            />
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function CostCenterOverview() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const [editingBudget, setEditingBudget] = useState(false)
  const year = new Date().getFullYear()

  const { data: overview, isLoading } = useQuery({
    queryKey: ['cc-overview', id],
    queryFn: () => getCostCenterOverview(id, { year }),
  })

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => getCategories({ active_only: false }),
    enabled: isAdmin,
  })

  if (isLoading) return <div className="flex justify-center py-20"><Spinner /></div>
  if (!overview) return <p className="text-gray-500">Cost center not found.</p>

  return (
    <div className="max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex items-start gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 mt-0.5">
          <ArrowLeft size={18} />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-gray-900">{overview.name}</h1>
            <span className="font-mono text-sm text-gray-400 bg-gray-100 px-2 py-0.5 rounded">{overview.code}</span>
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
              overview.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'
            }`}>
              {overview.is_active ? 'Active' : 'Inactive'}
            </span>
          </div>
          {overview.description && (
            <p className="text-sm text-gray-500 mt-1">{overview.description}</p>
          )}
        </div>
      </div>

      {/* Meta cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <div className="card p-4 flex items-center gap-3">
          <User size={18} className="text-brand-500 flex-shrink-0" />
          <div>
            <p className="text-xs text-gray-500">Owner</p>
            <p className="text-sm font-semibold text-gray-900">{overview.owner?.full_name ?? '—'}</p>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <Calendar size={18} className="text-brand-500 flex-shrink-0" />
          <div>
            <p className="text-xs text-gray-500">Created</p>
            <p className="text-sm font-semibold text-gray-900">{format(new Date(overview.created_at), 'dd MMM yyyy')}</p>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <FileText size={18} className="text-brand-500 flex-shrink-0" />
          <div>
            <p className="text-xs text-gray-500">Reports Submitted</p>
            <p className="text-sm font-semibold text-gray-900">{overview.total_submitted}</p>
          </div>
        </div>
      </div>

      {/* Charts row 1: Status donut + Budget gauge */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="card p-5">
          <h2 className="font-semibold text-gray-900 mb-4">Status Breakdown</h2>
          <StatusDonut statusAmounts={overview.status_amounts} />
        </div>
        <div className="card p-5">
          <h2 className="font-semibold text-gray-900 mb-4">Spent vs Budget</h2>
          <BudgetGauge
            totalBudget={overview.total_budget}
            totalSpent={overview.total_spent}
            totalPending={overview.total_pending}
          />
        </div>
      </div>

      {/* Charts row 2: Category bars */}
      <div className="card p-5">
        <h2 className="font-semibold text-gray-900 mb-4">Spending by Category</h2>
        <CategoryBars categorySpending={overview.category_spending} />
      </div>

      {/* Charts row 3: Monthly trend */}
      <div className="card p-5">
        <h2 className="font-semibold text-gray-900 mb-1">Monthly Spending Trend — {year}</h2>
        <p className="text-xs text-gray-400 mb-4">Approved expense reports by month</p>
        <MonthlyTrend monthlyTrend={overview.monthly_trend} totalBudget={overview.total_budget} />
      </div>

      {/* Annual Budgets table */}
      <div className="space-y-4">
        {editingBudget ? (
          <BudgetEditor
            ccId={id}
            budgets={overview.budgets}
            year={year}
            categories={categories}
            onClose={() => setEditingBudget(false)}
          />
        ) : (
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Annual Budgets — {year}</h2>
              {isAdmin && (
                <button onClick={() => setEditingBudget(true)} className="btn-secondary btn-sm">
                  <Pencil size={12} /> Edit
                </button>
              )}
            </div>
            {overview.budgets.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-sm text-gray-400">No budgets set for {year}.</p>
                {isAdmin && (
                  <button onClick={() => setEditingBudget(true)} className="btn-primary btn-sm mt-3">
                    Set Budgets
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {overview.budgets.map((b) => (
                  <div key={b.category_id} className="flex items-center justify-between px-5 py-3">
                    <span className="text-sm text-gray-700">{b.category_name}</span>
                    <span className="text-sm font-semibold text-gray-900">
                      {Number(b.annual_budget).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
