import { Loader2 } from 'lucide-react'
import { BrandLogo } from './BrandLogo'

export function PageLoader({ label = 'Loading workspace...' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[55vh] flex-col items-center justify-center px-4 py-12"
    >
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-slate-200/80 bg-white px-8 py-7 text-center shadow-xs">
        <BrandLogo />
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
          <Loader2 className="h-4 w-4 animate-spin text-sky-600" aria-hidden="true" />
          <span>{label}</span>
        </div>
      </div>
    </div>
  )
}
