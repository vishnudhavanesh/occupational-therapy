import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Dumbbell,
  FileText,
  Loader2,
  MessageSquareText,
  Printer,
  RefreshCw,
  Repeat,
  Save,
  Search,
  Timer,
  X,
} from 'lucide-react'
import { AppointmentsCard } from '../../components/rehab/AppointmentsCard'
import { AlertBanner } from '../../components/ui/AlertBanner'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { InputField } from '../../components/ui/InputField'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { StatCard } from '../../components/ui/StatCard'
import { useAuth } from '../../context/AuthContext'
import { ROLES, ROUTES, SESSION_COMPLETION_STATUSES } from '../../lib/constants'
import {
  formatDate as formatSharedDate,
  formatDateTime as formatSharedDateTime,
} from '../../lib/formatters'
import {
  createAppointment,
  getAssignedTherapistsForPatient,
  getAssignmentsForPatient,
  getExerciseSessionsForPatient,
  getVerifiedTherapistsDirectory,
  updateAppointment,
} from '../../services/patientManagementService'
import { profileService } from '../../services/profileService'

const SESSION_STATUS_TONE = {
  Completed: 'emerald',
  'In Progress': 'blue',
  'Stopped Early': 'amber',
}

const SESSION_MODES = [
  { value: 'telehealth', label: 'Telehealth Video Visit' },
  { value: 'in_person', label: 'In-Clinic Visit' },
]

function formatDateTime(dateString) {
  return formatSharedDateTime(dateString, 'Timestamp unavailable', {
    includeWeekday: true,
    includeYear: true,
  })
}

function toLocalDateTimeInputValue(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const mins = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day}T${hours}:${mins}`
}

function getDefaultSlotValue() {
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  tomorrow.setHours(10, 0, 0, 0)
  return toLocalDateTimeInputValue(tomorrow)
}

function parseDateTimeInputSafe(value) {
  if (!value) return null
  const dt = new Date(value)
  return Number.isNaN(dt.getTime()) ? null : dt
}

export function PatientSessionsPage() {
  const { user, profile, roleProfile, role, isConfigured } = useAuth()
  const [searchParams] = useSearchParams()
  const preselectedTherapistId = searchParams.get('therapistId') || ''
  const preselectedRescheduleId = searchParams.get('reschedule') || ''

  const [sessions, setSessions] = useState([])
  const [appointments, setAppointments] = useState([])
  const [assignments, setAssignments] = useState([])
  const [assignedTherapists, setAssignedTherapists] = useState([])
  const [verifiedTherapists, setVerifiedTherapists] = useState([])
  const [directoryError, setDirectoryError] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [statusFilter, setStatusFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [showAllAppointments, setShowAllAppointments] = useState(false)

  // Book Appointment state
  const [bookForm, setBookForm] = useState({
    therapist_id: preselectedTherapistId,
    appointment_date: getDefaultSlotValue(),
    session_mode: 'telehealth',
    notes: '',
  })
  const [booking, setBooking] = useState(false)
  const [bookError, setBookError] = useState('')
  const [bookSuccess, setBookSuccess] = useState('')

  // Reschedule / Cancel Appointment state
  const [rescheduleId, setRescheduleId] = useState('')
  const [rescheduleForm, setRescheduleForm] = useState({
    appointment_date: '',
    session_mode: 'telehealth',
    notes: '',
  })
  const [updatingApptId, setUpdatingApptId] = useState(null)
  const [apptActionError, setApptActionError] = useState('')
  const [apptActionSuccess, setApptActionSuccess] = useState('')
  const handledRescheduleParamRef = useRef('')

  const loadSessionsData = useCallback(async () => {
    if (!isConfigured || !user?.id) {
      setSessions([])
      setAppointments([])
      setAssignments([])
      setAssignedTherapists([])
      setVerifiedTherapists([])
      return
    }

    setLoading(true)
    setError('')
    setDirectoryError('')
    try {
      const directoryPromise = getVerifiedTherapistsDirectory().catch((dirErr) => {
        setDirectoryError(
          dirErr?.message || 'Unable to load the verified therapist directory for booking.'
        )
        return []
      })

      const [sessionRows, appointmentRows, assignmentRows, assignedRows, directoryRows] =
        await Promise.all([
          getExerciseSessionsForPatient(user.id),
          profileService.getAppointmentsForUser({
            userId: user.id,
            role: role || ROLES.PATIENT,
          }),
          getAssignmentsForPatient(user.id),
          getAssignedTherapistsForPatient(user.id),
          directoryPromise,
        ])
      setSessions(sessionRows)
      setAppointments(appointmentRows)
      setAssignments(assignmentRows)
      setAssignedTherapists(assignedRows)
      setVerifiedTherapists(directoryRows)

      setBookForm((prev) => {
        const preferred =
          preselectedTherapistId &&
          directoryRows.some((t) => t.user_id === preselectedTherapistId)
            ? preselectedTherapistId
            : prev.therapist_id && directoryRows.some((t) => t.user_id === prev.therapist_id)
              ? prev.therapist_id
              : assignedRows[0]?.therapist_id || directoryRows[0]?.user_id || ''
        return { ...prev, therapist_id: preferred }
      })
    } catch (err) {
      setError(err?.message || 'Unable to load your exercise session history and appointments.')
    } finally {
      setLoading(false)
    }
  }, [isConfigured, user?.id, role, preselectedTherapistId])

  useEffect(() => {
    loadSessionsData()
  }, [loadSessionsData])

  useEffect(() => {
    if (!preselectedRescheduleId) {
      handledRescheduleParamRef.current = ''
      return
    }
    if (!appointments.length) return
    if (handledRescheduleParamRef.current === preselectedRescheduleId) return

    const target = appointments.find(
      (a) =>
        a.id === preselectedRescheduleId &&
        (a.status === 'scheduled' || a.status === 'rescheduled')
    )
    handledRescheduleParamRef.current = preselectedRescheduleId
    if (target) {
      setRescheduleId(target.id)
      setRescheduleForm({
        appointment_date: toLocalDateTimeInputValue(target.appointment_date),
        session_mode: target.session_mode || 'telehealth',
        notes: target.notes || '',
      })
    }
  }, [preselectedRescheduleId, appointments])

  async function handleBookAppointment(event) {
    event.preventDefault()
    if (!user?.id || booking) return

    setBookError('')
    setBookSuccess('')

    if (!bookForm.therapist_id) {
      setBookError('Please select a verified occupational therapist.')
      return
    }
    const parsedDate = parseDateTimeInputSafe(bookForm.appointment_date)
    if (!parsedDate) {
      setBookError('Please select a valid appointment date and time.')
      return
    }
    if (parsedDate.getTime() < Date.now() - 5 * 60 * 1000) {
      setBookError('Please choose a current or upcoming appointment date and time.')
      return
    }

    setBooking(true)
    try {
      await createAppointment({
        patient_id: user.id,
        therapist_id: bookForm.therapist_id,
        appointment_date: parsedDate.toISOString(),
        session_mode: bookForm.session_mode,
        status: 'scheduled',
        notes: bookForm.notes,
      })
      setBookForm((prev) => ({
        ...prev,
        appointment_date: getDefaultSlotValue(),
        notes: '',
      }))
      setBookSuccess('Your therapy appointment has been scheduled.')
      await loadSessionsData()
    } catch (err) {
      setBookError(err?.message || 'Unable to schedule appointment.')
    } finally {
      setBooking(false)
    }
  }

  async function handleCancelAppointment(appointmentId, nextStatus) {
    if (!appointmentId || updatingApptId || nextStatus !== 'cancelled') return
    setUpdatingApptId(appointmentId)
    setApptActionError('')
    setApptActionSuccess('')
    try {
      await updateAppointment(appointmentId, { status: 'cancelled' })
      if (rescheduleId === appointmentId) {
        setRescheduleId('')
      }
      setApptActionSuccess('Appointment cancelled.')
      await loadSessionsData()
    } catch (err) {
      setApptActionError(err?.message || 'Unable to cancel this appointment.')
    } finally {
      setUpdatingApptId(null)
    }
  }

  function handleStartReschedule(appointment) {
    if (!appointment?.id) return
    setApptActionError('')
    setApptActionSuccess('')
    setRescheduleId(appointment.id)
    setRescheduleForm({
      appointment_date: toLocalDateTimeInputValue(appointment.appointment_date),
      session_mode: appointment.session_mode || 'telehealth',
      notes: appointment.notes || '',
    })
  }

  async function handleSaveReschedule(event) {
    event.preventDefault()
    if (!rescheduleId || updatingApptId) return

    setApptActionError('')
    setApptActionSuccess('')

    const parsedDate = parseDateTimeInputSafe(rescheduleForm.appointment_date)
    if (!parsedDate) {
      setApptActionError('Please enter a valid new date and time for rescheduling.')
      return
    }
    if (parsedDate.getTime() < Date.now() - 5 * 60 * 1000) {
      setApptActionError('Rescheduled time must be in the present or future.')
      return
    }

    setUpdatingApptId(rescheduleId)
    try {
      await updateAppointment(rescheduleId, {
        appointment_date: parsedDate.toISOString(),
        session_mode: rescheduleForm.session_mode,
        status: 'rescheduled',
        notes: rescheduleForm.notes,
      })
      setRescheduleId('')
      setApptActionSuccess('Appointment rescheduled.')
      await loadSessionsData()
    } catch (err) {
      setApptActionError(err?.message || 'Unable to reschedule appointment.')
    } finally {
      setUpdatingApptId(null)
    }
  }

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

      <AlertBanner
        variant="error"
        message={error}
        onRetry={loadSessionsData}
        retrying={loading}
      />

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

        {/* Appointments & Booking Column */}
        <div className="space-y-6 lg:col-span-5">
          {/* Book Appointment Card */}
          <Card>
            <CardHeader
              title="Book Therapy Appointment"
              subtitle="Schedule a telehealth or in-clinic visit with a verified occupational therapist"
              action={
                <Badge tone="teal">
                  <CalendarPlus className="h-3 w-3" />
                  Book Visit
                </Badge>
              }
            />
            <CardBody>
              {directoryError ? (
                <AlertBanner variant="warning" compact message={directoryError} />
              ) : verifiedTherapists.length === 0 && !loading ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-5 text-center text-xs text-slate-500">
                  No verified occupational therapists are available for booking yet.
                </p>
              ) : (
                <form onSubmit={handleBookAppointment} className="space-y-3.5">
                  <AlertBanner
                    variant="error"
                    compact
                    message={bookError}
                    onDismiss={() => setBookError('')}
                  />
                  <AlertBanner
                    variant="success"
                    compact
                    message={bookSuccess}
                    onDismiss={() => setBookSuccess('')}
                  />

                  <InputField
                    id="patient-book-therapist"
                    as="select"
                    label="Verified Occupational Therapist *"
                    value={bookForm.therapist_id}
                    onChange={(e) => {
                      setBookForm((prev) => ({ ...prev, therapist_id: e.target.value }))
                      setBookError('')
                    }}
                    options={[
                      { value: '', label: 'Select a verified therapist...' },
                      ...verifiedTherapists.map((t) => ({
                        value: t.user_id,
                        label: `${t.full_name}${t.specialization ? ` — ${t.specialization}` : ''}${
                          t.clinic_name ? ` (${t.clinic_name})` : ''
                        }`,
                      })),
                    ]}
                  />

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <InputField
                      id="patient-book-datetime"
                      type="datetime-local"
                      label="Date & Time *"
                      value={bookForm.appointment_date}
                      onChange={(e) => {
                        setBookForm((prev) => ({ ...prev, appointment_date: e.target.value }))
                        setBookError('')
                      }}
                      required
                    />
                    <InputField
                      id="patient-book-mode"
                      as="select"
                      label="Session Mode *"
                      value={bookForm.session_mode}
                      onChange={(e) =>
                        setBookForm((prev) => ({ ...prev, session_mode: e.target.value }))
                      }
                      options={SESSION_MODES}
                    />
                  </div>

                  <InputField
                    id="patient-book-notes"
                    as="textarea"
                    label="Visit Notes / Goals (Optional)"
                    placeholder="Share questions, hand/arm symptoms, or goals for this consultation..."
                    value={bookForm.notes}
                    onChange={(e) =>
                      setBookForm((prev) => ({ ...prev, notes: e.target.value }))
                    }
                  />

                  <Button
                    type="submit"
                    variant="teal"
                    size="md"
                    className="w-full"
                    disabled={booking || !isConfigured || loading}
                  >
                    {booking ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Scheduling...
                      </>
                    ) : (
                      <>
                        <CalendarPlus className="h-4 w-4" />
                        Schedule Appointment
                      </>
                    )}
                  </Button>
                </form>
              )}
            </CardBody>
          </Card>

          {/* Reschedule Inline Panel */}
          {rescheduleId && (
            <Card className="border-amber-200 bg-amber-50/30">
              <CardHeader
                title="Reschedule Appointment"
                subtitle="Choose an updated date, time, or session mode"
                action={
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setRescheduleId('')}
                    aria-label="Close reschedule form"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                }
              />
              <CardBody>
                <form onSubmit={handleSaveReschedule} className="space-y-3">
                  <InputField
                    id="patient-reschedule-datetime"
                    type="datetime-local"
                    label="New Date & Time *"
                    value={rescheduleForm.appointment_date}
                    onChange={(e) =>
                      setRescheduleForm((prev) => ({ ...prev, appointment_date: e.target.value }))
                    }
                    required
                  />
                  <InputField
                    id="patient-reschedule-mode"
                    as="select"
                    label="Session Mode"
                    value={rescheduleForm.session_mode}
                    onChange={(e) =>
                      setRescheduleForm((prev) => ({ ...prev, session_mode: e.target.value }))
                    }
                    options={SESSION_MODES}
                  />
                  <InputField
                    id="patient-reschedule-notes"
                    as="textarea"
                    label="Notes"
                    value={rescheduleForm.notes}
                    onChange={(e) =>
                      setRescheduleForm((prev) => ({ ...prev, notes: e.target.value }))
                    }
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setRescheduleId('')}
                      disabled={Boolean(updatingApptId)}
                    >
                      Close
                    </Button>
                    <Button
                      type="submit"
                      variant="teal"
                      size="sm"
                      disabled={Boolean(updatingApptId)}
                    >
                      {updatingApptId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      Confirm Reschedule
                    </Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          )}

          <AlertBanner
            variant="error"
            compact
            message={apptActionError}
            onDismiss={() => setApptActionError('')}
          />
          <AlertBanner
            variant="success"
            compact
            message={apptActionSuccess}
            onDismiss={() => setApptActionSuccess('')}
          />

          <AppointmentsCard
            appointments={displayedAppointments}
            loading={loading}
            role={ROLES.PATIENT}
            onRefresh={loadSessionsData}
            onUpdateStatus={isConfigured ? handleCancelAppointment : undefined}
            onReschedule={isConfigured ? handleStartReschedule : undefined}
            updatingId={updatingApptId}
            title={showAllAppointments ? 'All Therapy Appointments' : 'Upcoming Appointments'}
            subtitle={
              showAllAppointments
                ? 'All scheduled, rescheduled, completed, and cancelled visits'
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

      {/* Unified Clinical & Rehabilitation Record Summary */}
      <Card>
        <CardHeader
          title="Rehabilitation Record Summary"
          subtitle="Consolidated clinical profile, assigned therapists, active care plan prescriptions, and session totals"
          action={
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <Badge tone="blue">
                <FileText className="h-3 w-3" />
                Clinical Summary
              </Badge>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="h-3.5 w-3.5" />
                Print Record
              </Button>
            </div>
          }
        />
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Patient
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {profile?.full_name || user?.email || 'Patient'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                DOB: {formatSharedDate(roleProfile?.date_of_birth, 'Not provided')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Rehab Focus &amp; Clinic
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {roleProfile?.rehab_focus || 'Not specified'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {roleProfile?.referring_clinic || 'No referring clinic recorded'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Assigned Care Team
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {assignedTherapists.length > 0
                  ? assignedTherapists.map((t) => t.full_name).join(', ')
                  : 'Unassigned'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {assignments.filter((a) => a.status === 'Assigned' || a.status === 'In Progress').length}{' '}
                active prescription(s)
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Last Profile Update
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {formatSharedDateTime(roleProfile?.updated_at, 'Not recorded')}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {completedSessionsCount} completed session(s) • {totalDurationMinutes} min
              </p>
            </div>
          </div>

          {roleProfile?.rehabilitation_notes && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 text-xs leading-relaxed text-slate-700">
              <p className="font-semibold text-slate-900">Clinical &amp; Patient Rehabilitation Notes</p>
              <p className="mt-1 whitespace-pre-line">{roleProfile.rehabilitation_notes}</p>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}

export default PatientSessionsPage
