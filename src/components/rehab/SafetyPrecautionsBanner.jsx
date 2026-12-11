import { ShieldAlert } from 'lucide-react'

export function SafetyPrecautionsBanner({
  precautions,
  title = 'Safety Precautions & Medical Disclaimer',
  compact = false,
  className = '',
}) {
  return (
    <div
      role="note"
      aria-label={title}
      className={`rounded-2xl border border-amber-200/90 bg-amber-50/80 text-amber-950 ${
        compact ? 'p-3.5' : 'p-4 sm:p-5'
      } ${className}`}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
          <ShieldAlert className="h-5 w-5" />
        </span>
        <div className="min-w-0 space-y-1.5">
          <h4 className="font-display text-sm font-semibold text-amber-950">{title}</h4>
          {precautions && (
            <p className="text-xs leading-relaxed font-medium text-amber-900 sm:text-sm">
              {precautions}
            </p>
          )}
          <p className="text-xs leading-relaxed text-amber-900/90">
            <strong>Stop immediately</strong> if you experience sharp or worsening pain, dizziness,
            lightheadedness, numbness, tingling, chest discomfort, or unusual fatigue. Educational
            demonstrations and self-logged exercises do not replace clinical supervision—consult
            your licensed occupational therapist or physician before continuing if any symptoms
            occur.
          </p>
        </div>
      </div>
    </div>
  )
}
