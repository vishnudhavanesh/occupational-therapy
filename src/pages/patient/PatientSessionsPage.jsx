import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Dumbbell,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Repeat,
  Search,
  Timer,
} from 'lucide-react'
import { AppointmentsCard } from '../../components/rehab/AppointmentsCard'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { StatCard } from '../../components/ui/StatCard'
import { useAuth } from '../../context/AuthContext'
import { ROLES, ROUTES, SESSION_COMPLETION_STATUSES } from '../../lib/constants'
import { getExerciseSessionsForPatient } from '../../services/patientManagementService'
import { profileService } from '../../services/profileService'

const SESSION_STATUS_TONE = {
  Completed: 'emerald',
  'In Progress': 'blue',
  'Stopped Early': 'amber',
}

function formatDateTime(dateString) {
  if (!dateString) return 'Timestamp unavailable'
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return dateString
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function PatientSessionsPage() {
  const { user, role, isConfigured } = useAuth()

  const [sessions, setSessions] = useState([])
  const [appointments, setAppointments] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [statusFilter, setStatusFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [showAllAppointments, setShowAllAppointments] = useState(false)

  const loadSessionsData = useCallback(async () => {
    if (!isConfigured || !user?.id) {
      setSessions([])
      setAppointments([])
      return
    }

    setLoading(true)
    setError('')
    try {
      const [sessionRows, appointmentRows] = await Promise.all([
        getExerciseSessionsForPatient(user.id),
        profileService.getAppointmentsForUser({
          userId: user.id,
          role: role || ROLES.PATIENT,
        }),
      ])
      setSessions(sessionRows)
      setAppointments(appointmentRows)
    } catch (err) {
      setError(err?.message || 'Unable to load your exercise session history and appointments.')
    } finally {
      setLoading(false)
    }
  }, [isConfigured, user?.id, role])

  useEffect(() => {
    loadSessionsData()
  }, [loadSessionsData])

  const completedSessionsCount = useMemo(
    () => sessions.filter((s) => s.completion_status === 'Completed').length,
    [sessions]
  )

  const totalDurationMinutes = useMemo(
    () =>
      sessions.reduce(
        (sum, s) => sum + Math.max(0, Number(s.completed_duration) || 0),
        0
      ),
    [sessions]
  )

  const upcomingAppointments = useMemo(() => {
    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)
    return appointments.filter((appt) => {
      if (appt.status === 'cancelled' || appt.status === 'completed') return false
      const dt = new Date(appt.appointment_date)
      return Number.isNaN(dt.getTime()) || dt.getTime() >= startOfToday.getTime()
    })
  }, [appointments])

  const displayedAppointments = showAllAppointments ? appointments : upcomingAppointments

  const filteredSessions = useMemo(() => {
    const term = searchQuery.trim().toLowerCase()
    return sessions.filter((session) => {
      if (statusFilter !== 'All' && session.completion_status !== statusFilter) {
        return false
      }
      if (term) {
        const haystack = [
          session.exercise?.title,
          session.exercise?.category,
          session.patient_notes,
          session.completion_status,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(term)) return false
      }
      return true
    })
  }, [sessions, statusFilter, searchQuery])

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Exercise Sessions & Appointments"
        subtitle="Review your complete self-logged exercise history, recovery notes, and upcoming therapy appointments."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link to={ROUTES.PATIENT_PROGRAM}>
              <Button variant="teal" size="lg">
                <Dumbbell className="h-4 w-4" />
                Start an Exercise
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="lg"
              onClick={loadSessionsData}
              disabled={loading || !isConfigured}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        }
      />

      {!isConfigured && (
        <IntegrationBanner
          mode="supabase"
          title="Supabase Configuration Pending"
          description="Connect your Supabase project in .env to view your exercise session history and therapy appointments."
        />
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="md" onClick={loadSessionsData}>
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Sessions Logged"
          value={loading ? '...' : String(sessions.length)}
          helper="Self-reported home practice"
          icon={Activity}
          accent="teal"
        />
        <StatCard
          label="Completed Sessions"
          value={loading ? '...' : String(completedSessionsCount)}
          helper={
            sessions.length > 0
              ? `${Math.round((completedSessionsCount / sessions.length) * 100)}% completion rate`
              : 'No sessions yet'
          }
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          label="Total Active Minutes"
          value={loading ? '...' : `${totalDurationMinutes} min`}
          helper="Cumulative recorded exercise time"
          icon={Timer}
          accent="blue"
        />
        <StatCard
          label="Upcoming Appointments"
          value={loading ? '...' : String(upcomingAppointments.length)}
          helper={`${appointments.length} total appointment${appointments.length === 1 ? '' : 's'}`}
          icon={CalendarClock}
          accent="amber"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Full Exercise Session History */}
        <Card className="lg:col-span-7">
          <CardHeader
            title="Exercise Session History"
            subtitle="Complete log of your repetitions, duration, status, and patient notes"
            action={
              <Badge tone="teal">
                {filteredSessions.length} Record{filteredSessions.length === 1 ? '' : 's'}
              </Badge>
            }
          />
          <CardBody className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by exercise or notes..."
                  aria-label="Search exercise sessions"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {['All', ...SESSION_COMPLETION_STATUSES].map((status) => {
                  const active = statusFilter === status
                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setStatusFilter(status)}
                      className={`min-h-10 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                        active
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                      }`}
                    >
                      {status}
                    </button>
                  )
                })}
              </div>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
                Loading exercise session history...
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-5 py-10 text-center">
                <Activity className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-3 text-base font-semibold text-slate-800">
                  {sessions.length === 0
                    ? 'No exercise sessions recorded yet'
                    : 'No sessions match your filter'}
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                  {sessions.length === 0
                    ? 'Start any exercise from My Program to time your session, log repetitions, and save recovery notes.'
                    : 'Try clearing the search query or selecting a different completion status.'}
                </p>
                <div className="mt-5">
                  {sessions.length === 0 ? (
                    <Link to={ROUTES.PATIENT_PROGRAM}>
                      <Button variant="teal" size="lg">
                        <Dumbbell className="h-4 w-4" />
                        Go to My Program
                      </Button>
                    </Link>
                  ) : (
                    <Button
                      variant="secondary"
                      size="lg"
                      onClick={() => {
                        setStatusFilter('All')
                        setSearchQuery('')
                      }}
                    >
                      Clear Filters
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredSessions.map((session) => (
                  <div
                    key={session.id}
                    className="rounded-2xl border border-slate-200/80 bg-white p-4 transition-colors hover:border-teal-200"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            tone={SESSION_STATUS_TONE[session.completion_status] || 'slate'}
                          >
                            {session.completion_status}
                          </Badge>
                          {session.exercise?.category && (
                            <Badge tone="slate">{session.exercise.category}</Badge>
                          )}
                          {session.assignment_id && (
                            <Badge tone="teal">Assigned Program</Badge>
                          )}
                        </div>

                        <h4 className="font-display text-base font-semibold text-slate-900">
                          {session.exercise?.title || 'Rehabilitation Exercise'}
                        </h4>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                            <Repeat className="h-3.5 w-3.5 text-teal-600" />
                            {session.completed_repetitions} reps completed
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                            <Clock className="h-3.5 w-3.5 text-sky-600" />
                            {session.completed_duration} min
                          </span>
                          <span className="text-slate-500">
                            {formatDateTime(session.completed_at)}
                          </span>
                        </div>

                        {session.patient_notes && (
                          <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700">
                            <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>{session.patient_notes}</span>
                          </div>
                        )}
                      </div>

                      <Link
                        to={
                          session.assignment_id
                            ? `/patient/exercises/${session.exercise_id}?assignmentId=${session.assignment_id}`
                            : `/patient/exercises/${session.exercise_id}`
                        }
                        className="shrink-0"
                      >
                        <Button variant="secondary" size="md">
                          Open Exercise
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        {/* Appointments */}
        <AppointmentsCard
          className="lg:col-span-5"
          appointments={displayedAppointments}
          loading={loading}
          role={ROLES.PATIENT}
          onRefresh={loadSessionsData}
          title={showAllAppointments ? 'All Therapy Appointments' : 'Upcoming Appointments'}
          subtitle={
            showAllAppointments
              ? 'All scheduled, completed, and cancelled visits'
              : 'Your upcoming telehealth and in-clinic visits'
          }
          emptyMessage={
            showAllAppointments
              ? 'No appointments recorded yet'
              : 'No upcoming appointments scheduled'
          }
          action={
            appointments.length > upcomingAppointments.length ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowAllAppointments((prev) => !prev)}
              >
                {showAllAppointments
                  ? `Upcoming (${upcomingAppointments.length})`
                  : `Show All (${appointments.length})`}
              </Button>
            ) : null
          }
        />
      </div>
    </div>
  )
}

export default PatientSessionsPage
