import { AlertCircle, Bell, Check, CheckCheck, Loader2, RefreshCw, Trash2 } from 'lucide-react'
import { formatDateTime } from '../../lib/formatters'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card, CardBody, CardHeader } from '../ui/Card'

export function NotificationsCard({
  notifications = [],
  loading = false,
  error = '',
  onRetry,
  onMarkAsRead,
  onMarkAllRead,
  onClearRead,
  bulkActionLoading = false,
  markingReadId = null,
  onRefresh,
  title = 'Notifications',
  subtitle = 'Care team updates and platform alerts',
  emptyMessage = 'No notifications right now.',
  className = '',
}) {
  const unreadCount = notifications.filter((item) => !item.is_read).length
  const readCount = notifications.length - unreadCount
  const retryHandler = onRetry || onRefresh

  return (
    <Card className={className}>
      <CardHeader
        title={title}
        subtitle={subtitle}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={unreadCount > 0 ? 'amber' : 'slate'}>
              <Bell className="h-3 w-3" aria-hidden="true" />
              {unreadCount} Unread
            </Badge>
            {onMarkAllRead && unreadCount > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onMarkAllRead}
                disabled={loading || bulkActionLoading}
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Mark All Read
              </Button>
            )}
            {onClearRead && readCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onClearRead}
                disabled={loading || bulkActionLoading}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear Read
              </Button>
            )}
            {onRefresh && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onRefresh}
                disabled={loading}
                aria-label="Refresh notifications"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            )}
          </div>
        }
      />
      <CardBody className="space-y-3">
        {loading ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500"
          >
            <Loader2 className="h-4 w-4 animate-spin text-sky-600" aria-hidden="true" />
            Loading notifications...
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
          >
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
            {retryHandler && (
              <Button variant="secondary" size="sm" onClick={retryHandler}>
                Retry
              </Button>
            )}
          </div>
        ) : notifications.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
            <Bell className="mx-auto h-6 w-6 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">{emptyMessage}</p>
            <p className="mt-1 text-xs text-slate-500">
              Clinical reminders, care team updates, and verification alerts will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {notifications.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border p-3.5 transition-colors ${
                  item.is_read
                    ? 'border-slate-200/80 bg-white'
                    : 'border-sky-200/80 bg-sky-50/50'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 text-sm font-semibold text-slate-900">
                    {item.title}
                  </p>
                  <Badge tone={item.is_read ? 'slate' : 'blue'}>
                    {item.is_read ? 'Read' : 'Unread'}
                  </Badge>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.message}</p>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    {formatDateTime(item.created_at)}
                  </span>
                  {!item.is_read && onMarkAsRead && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={markingReadId === item.id}
                      onClick={() => onMarkAsRead(item.id)}
                    >
                      {markingReadId === item.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Check className="h-3 w-3" />
                      )}
                      Mark as Read
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardBody>
    </Card>
  )
}
