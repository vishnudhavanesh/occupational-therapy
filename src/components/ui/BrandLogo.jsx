import { Activity } from 'lucide-react'

export function BrandLogo({ variant = 'default', showTagline = false, className = '' }) {
  const isLight = variant === 'light'

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm ${
          isLight
            ? 'bg-white/15 text-white ring-1 ring-white/25'
            : 'bg-gradient-to-br from-sky-600 to-teal-600 text-white'
        }`}
      >
        <Activity className="h-5 w-5" strokeWidth={2.3} />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={`font-display text-lg font-bold tracking-tight ${
            isLight ? 'text-white' : 'text-slate-900'
          }`}
        >
          Rehab<span className={isLight ? 'text-teal-200' : 'text-teal-600'}>Care</span>
        </span>
        {showTagline && (
          <span
            className={`mt-0.5 text-[11px] font-medium tracking-wide ${
              isLight ? 'text-sky-100/90' : 'text-slate-500'
            }`}
          >
            Occupational Therapy OS
          </span>
        )}
      </span>
    </div>
  )
}
