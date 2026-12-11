import { Bell, Check, Loader2, RefreshCw } from 'lucide-react'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card, CardBody, CardHeader } from '../ui/Card'

function formatDateTime(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return dateString
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function NotificationsCard({
  notifications = [],
  loading = false,
  onMarkAsRead,
  markingReadId = null,
  onRefresh,
  title = 'Notifications',
  subtitle = 'Care team updates and platform alerts',
  emptyMessage = 'No notifications right now.',
  className = '',
}) {
  const unreadCount = notifications.filter((item) => !item.is_read).length

  return (
    <Card className={className}>
      <CardHeader
        title={title}
        subtitle={subtitle}
        action={
          <div className="flex items-center gap-2">
            <Badge tone={unreadCount > 0 ? 'amber' : 'slate'}>
              <Bell className="h-3 w-3" />
              {unreadCount} Unread
            </Badge>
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
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
            Loading notifications...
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
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                  <Badge tone={item.is_read ? 'slate' : 'blue'}>
                    {item.is_read ? 'Read' : 'Unread'}
                  </Badge>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.message}</p>
                <div className="mt-2.5 flex items-center justify-between gap-2">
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
