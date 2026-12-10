const TONES = {
  blue: 'bg-sky-50 text-sky-700 ring-sky-200/80',
  teal: 'bg-teal-50 text-teal-700 ring-teal-200/80',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200/80',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200/80',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200/80',
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
}

export function Badge({ children, tone = 'slate', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
        TONES[tone] || TONES.slate
      } ${className}`}
    >
      {children}
    </span>
  )
}
