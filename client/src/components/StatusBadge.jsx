const STATUS_STYLES = {
  MATCHED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REQUIRES_REVIEW: 'bg-amber-50 text-amber-800 border-amber-200',
  HELD_BELOW_THRESHOLD: 'bg-rose-50 text-rose-700 border-rose-200',
  OPEN: 'bg-slate-100 text-slate-700 border-slate-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ON_HOLD: 'bg-rose-50 text-rose-700 border-rose-200',
  RESOLVED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  COD: 'bg-orange-50 text-orange-700 border-orange-200',
  EPAYMENT: 'bg-sky-50 text-sky-700 border-sky-200',
};

export function StatusBadge({ value }) {
  const style = STATUS_STYLES[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${style}`}>
      {String(value || '').replaceAll('_', ' ')}
    </span>
  );
}
