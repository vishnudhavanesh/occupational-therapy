import { Database, Sparkles } from 'lucide-react'

export function IntegrationBanner({
  mode = 'supabase',
  title,
  description,
  className = '',
}) {
  const isAi = mode === 'ai'
  const Icon = isAi ? Sparkles : Database

  return (
    <div
      className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm ${
        isAi
          ? 'border-teal-200/80 bg-teal-50/70 text-teal-950'
          : 'border-sky-200/80 bg-sky-50/70 text-sky-950'
      } ${className}`}
    >
      <span
        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
          isAi ? 'bg-teal-100 text-teal-700' : 'bg-sky-100 text-sky-700'
        }`}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed opacity-85">{description}</p>
      </div>
    </div>
  )
}
