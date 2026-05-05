import clsx from 'clsx'

const STATUS_STYLES = {
  draft:        'bg-gray-100 text-gray-700',
  submitted:    'bg-blue-100 text-blue-700',
  under_review: 'bg-yellow-100 text-yellow-700',
  approved:     'bg-green-100 text-green-700',
  rejected:     'bg-red-100 text-red-700',
  pending:      'bg-yellow-100 text-yellow-700',
  skipped:      'bg-gray-100 text-gray-400',
}

const STATUS_LABELS = {
  draft:        'Draft',
  submitted:    'Submitted',
  under_review: 'Under Review',
  approved:     'Approved',
  rejected:     'Rejected',
  pending:      'Pending',
  skipped:      'Skipped',
}

export default function StatusBadge({ status, className }) {
  return (
    <span className={clsx('badge', STATUS_STYLES[status] ?? 'bg-gray-100 text-gray-600', className)}>
      {STATUS_LABELS[status] ?? status}
    </span>
  )
}
