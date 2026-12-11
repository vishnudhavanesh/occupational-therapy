import { CalendarClock, Loader2, MapPin, RefreshCw, Video } from 'lucide-react'
import { ROLES } from '../../lib/constants'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card, CardBody, CardHeader } from '../ui/Card'

const APPOINTMENT_STATUS_TONES = {
  scheduled: 'blue',
  completed: 'emerald',
  cancelled: 'rose',
  rescheduled: 'amber',
}

function formatDateTime(dateString) {
  if (!dateString) return 'Date pending'
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return dateString
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function AppointmentsCard({
  appointments = [],
  loading = false,
  role = ROLES.PATIENT,
  onRefresh,
  onUpdateStatus,
  updatingId = null,
  title = 'Appointments',
  subtitle = 'Scheduled telehealth and in-clinic visits',
  emptyMessage = 'No appointments scheduled yet.',
  action = null,
  className = '',
}) {
  return (
    <Card className={className}>
      <CardHeader
        title={title}
        subtitle={subtitle}
        action={
          <div className="flex items-center gap-2">
            {action}
            {onRefresh && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onRefresh}
                disabled={loading}
                aria-label="Refresh appointments"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            )}
          </div>
        }
      />
      <CardBody className="space-y-3">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
            Loading appointments...
          </div>
        ) : appointments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
            <CalendarClock className="mx-auto h-6 w-6 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">{emptyMessage}</p>
            <p className="mt-1 text-xs text-slate-500">
              Scheduled telehealth and in-clinic visits will appear here automatically.
            </p>
          </div>
        ) : (
          appointments.map((appointment) => {
            const isTelehealth = appointment.session_mode === 'telehealth'
            const participantName =
              role === ROLES.THERAPIST
                ? appointment.patient_name || 'Assigned Patient'
                : role === ROLES.ADMIN
                  ? `${appointment.patient_name || 'Patient'} • ${
                      appointment.therapist_name || 'Therapist'
                    }`
                  : appointment.therapist_name || 'Assigned Occupational Therapist'

            return (
              <div
                key={appointment.id}
                className="space-y-2.5 rounded-xl border border-slate-200/80 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-sky-700">
                    {formatDateTime(appointment.appointment_date)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Badge tone={isTelehealth ? 'teal' : 'blue'}>
                      {isTelehealth ? (
                        <Video className="h-3 w-3" />
                      ) : (
                        <MapPin className="h-3 w-3" />
                      )}
                      {isTelehealth ? 'Telehealth' : 'In-Clinic'}
                    </Badge>
                    <Badge tone={APPOINTMENT_STATUS_TONES[appointment.status] || 'slate'}>
                      {appointment.status}
                    </Badge>
                  </div>
                </div>

                <div>
                  <p className="text-sm font-semibold text-slate-900">{participantName}</p>
                  {appointment.notes && (
                    <p className="mt-0.5 text-xs text-slate-600">{appointment.notes}</p>
                  )}
                </div>

                {onUpdateStatus && appointment.status === 'scheduled' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={updatingId === appointment.id}
                      onClick={() => onUpdateStatus(appointment.id, 'completed')}
                    >
                      Mark Completed
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={updatingId === appointment.id}
                      onClick={() => onUpdateStatus(appointment.id, 'cancelled')}
                    >
                      Cancel
                    </Button>
                  </div>
                )}
              </div>
            )
          })
        )}
      </CardBody>
    </Card>
  )
}
