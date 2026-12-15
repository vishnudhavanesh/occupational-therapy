import { AlertCircle, AlertTriangle, CheckCircle2, Info, RefreshCw, X } from 'lucide-react'
import { Button } from './Button'

const VARIANT_CONFIG = {
  error: {
    container: 'border-rose-200 bg-rose-50 text-rose-900',
    iconClass: 'text-rose-600',
    icon: AlertCircle,
    role: 'alert',
    live: 'assertive',
  },
  warning: {
    container: 'border-amber-200 bg-amber-50 text-amber-950',
    iconClass: 'text-amber-700',
    icon: AlertTriangle,
    role: 'alert',
    live: 'polite',
  },
  success: {
    container: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    iconClass: 'text-emerald-600',
    icon: CheckCircle2,
    role: 'status',
    live: 'polite',
  },
  info: {
    container: 'border-sky-200 bg-sky-50 text-sky-950',
    iconClass: 'text-sky-600',
    icon: Info,
    role: 'status',
    live: 'polite',
  },
}

export function AlertBanner({
  variant = 'info',
  title = '',
  message = '',
  children,
  onRetry,
  retryLabel = 'Retry',
  retrying = false,
  onDismiss,
  dismissLabel = 'Dismiss notice',
  compact = false,
  className = '',
}) {
  const content = children ?? message
  if (!content && !title) return null

  const config = VARIANT_CONFIG[variant] || VARIANT_CONFIG.info
  const Icon = config.icon

  return (
    <div
      role={config.role}
      aria-live={config.live}
      className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border ${
        compact ? 'px-3.5 py-2.5 text-xs' : 'px-4 py-3.5 text-sm'
      } ${config.container} ${className}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${config.iconClass}`} aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-0.5 leading-relaxed">
          {title && <p className="font-semibold">{title}</p>}
          {content && <div>{content}</div>}
        </div>
      </div>

      {(onRetry || onDismiss) && (
        <div className="flex shrink-0 items-center gap-2">
          {onRetry && (
            <Button variant="secondary" size="sm" onClick={onRetry} disabled={retrying}>
              <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
              {retryLabel}
            </Button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label={dismissLabel}
              className="rounded-lg p-1 opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
