import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Award,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Dumbbell,
  Loader2,
  Mail,
  Phone,
  PlayCircle,
  RefreshCw,
  Repeat,
  Save,
  ShieldCheck,
  Stethoscope,
  User,
} from 'lucide-react'
import { AppointmentsCard } from '../../components/rehab/AppointmentsCard'
import { NotificationsCard } from '../../components/rehab/NotificationsCard'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { StatCard } from '../../components/ui/StatCard'
import { useAuth } from '../../context/AuthContext'
import { ROLES, ROUTES } from '../../lib/constants'
import {
  getAssignedTherapistsForPatient,
  getAssignmentsForPatient,
  getExerciseSessionsForPatient,
  getPatientProgress,
  summarizePatientMetrics,
} from '../../services/patientManagementService'
import { profileService } from '../../services/profileService'

const ASSIGNMENT_STATUS_TONE = {
  Completed: 'emerald',
  'In Progress': 'blue',
  Assigned: 'teal',
  Missed: 'amber',
  Cancelled: 'slate',
}

const SESSION_STATUS_TONE = {
  Completed: 'emerald',
  'In Progress': 'blue',
  'Stopped Early': 'amber',
}

function formatDate(dateString) {
  if (!dateString) return 'Not provided'
  const date =
    typeof dateString === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateString)
      ? (() => {
          const [y, m, d] = dateString.split('-').map(Number)
          return new Date(y, m - 1, d)
        })()
      : new Date(dateString)
  if (Number.isNaN(date.getTime())) return dateString
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

function formatDateTime(dateString) {
  if (!dateString) return 'Date TBD'
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return dateString
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function PatientDashboard() {
  const { user, profile, roleProfile, role, refreshProfile, isConfigured } = useAuth()

  const [assignedTherapists, setAssignedTherapists] = useState([])
  const [assignments, setAssignments] = useState([])
  const [sessions, setSessions] = useState([])
  const [progressRows, setProgressRows] = useState([])
  const [appointments, setAppointments] = useState([])
  const [notifications, setNotifications] = useState([])

  const [dataLoading, setDataLoading] = useState(false)
  const [fetchError, setFetchError] = useState('')
  const [markingReadId, setMarkingReadId] = useState(null)

  const [emergencyContact, setEmergencyContact] = useState('')
  const [rehabilitationNotes, setRehabilitationNotes] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveSuccess, setSaveSuccess] = useState('')

  useEffect(() => {
    setEmergencyContact(roleProfile?.emergency_contact ?? '')
    setRehabilitationNotes(roleProfile?.rehabilitation_notes ?? '')
  }, [roleProfile?.emergency_contact, roleProfile?.rehabilitation_notes])

  const loadDashboardData = useCallback(async () => {
    if (!isConfigured || !user?.id) {
      setAssignedTherapists([])
      setAssignments([])
      setSessions([])
      setProgressRows([])
      setAppointments([])
      setNotifications([])
      return
    }

    setDataLoading(true)
    setFetchError('')
    try {
      const [therapists, patientAssignments, patientSessions, patientProgress, appts, notifs] =
        await Promise.all([
          getAssignedTherapistsForPatient(user.id),
          getAssignmentsForPatient(user.id),
          getExerciseSessionsForPatient(user.id),
          getPatientProgress(user.id),
          profileService.getAppointmentsForUser({ userId: user.id, role: role || ROLES.PATIENT }),
          profileService.getNotificationsForUser(user.id),
        ])

      setAssignedTherapists(therapists)
      setAssignments(patientAssignments)
      setSessions(patientSessions)
      setProgressRows(patientProgress)
      setAppointments(appts)
      setNotifications(notifs)
    } catch (err) {
      setFetchError(err?.message || 'Unable to load your rehabilitation dashboard data.')
    } finally {
      setDataLoading(false)
    }
  }, [isConfigured, user?.id, role])

  useEffect(() => {
    loadDashboardData()
  }, [loadDashboardData])

  const displayName =
    profile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Patient'

  const metrics = useMemo(
    () => summarizePatientMetrics(assignments, sessions, progressRows),
    [assignments, sessions, progressRows]
  )

  const activePendingAssignments = useMemo(
    () =>
      assignments.filter(
        (item) => item.status === 'Assigned' || item.status === 'In Progress'
      ),
    [assignments]
  )

  const displayExercises = useMemo(() => {
    if (metrics.todayAssignments.length > 0) return metrics.todayAssignments
    return activePendingAssignments.slice(0, 5)
  }, [metrics.todayAssignments, activePendingAssignments])

  const upcomingAppointments = useMemo(() => {
    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)
    const active = appointments.filter(
      (item) => item.status === 'scheduled' || item.status === 'rescheduled'
    )
    const future = active.filter((item) => {
      const dt = new Date(item.appointment_date)
      return !Number.isNaN(dt.getTime()) && dt.getTime() >= startOfToday.getTime()
    })
    return future.length > 0 ? future : active
  }, [appointments])

  const recentSessions = useMemo(() => sessions.slice(0, 5), [sessions])

  async function handleMarkAsRead(notificationId) {
    if (!notificationId || markingReadId) return
    setMarkingReadId(notificationId)
    setFetchError('')
    try {
      const updated = await profileService.markNotificationAsRead(notificationId)
      setNotifications((prev) =>
        prev.map((item) => (item.id === notificationId ? { ...item, ...updated } : item))
      )
    } catch (err) {
      setFetchError(err?.message || 'Unable to mark notification as read.')
    } finally {
      setMarkingReadId(null)
    }
  }

  async function handleSaveCareProfile(event) {
    event.preventDefault()
    if (!isConfigured || !user?.id) return

    setSavingProfile(true)
    setSaveError('')
    setSaveSuccess('')
    try {
      await profileService.updateMyPatientProfile(user.id, {
        emergency_contact: emergencyContact,
        rehabilitation_notes: rehabilitationNotes,
      })
      await refreshProfile(user.id)
      setSaveSuccess('Your emergency contact and rehabilitation notes have been saved.')
    } catch (err) {
      setSaveError(err?.message || 'Unable to update your patient profile details.')
    } finally {
      setSavingProfile(false)
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`Welcome back, ${displayName}`}
        subtitle="Track today's prescribed exercises, connect with your assigned occupational therapist, and log your daily recovery sessions."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            {roleProfile?.rehab_focus && (
              <Badge tone="teal">{roleProfile.rehab_focus}</Badge>
            )}
            <Link to={ROUTES.PATIENT_PROGRAM}>
              <Button variant="teal" size="lg">
                <Dumbbell className="h-4 w-4" />
                My Exercise Program
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="lg"
              onClick={loadDashboardData}
              disabled={dataLoading || !isConfigured}
            >
              <RefreshCw className={`h-4 w-4 ${dataLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        }
      />

      {!isConfigured && (
        <IntegrationBanner
          mode="supabase"
          title="Supabase Configuration Pending — Connect Database"
          description="Connect your Supabase project in .env to load your prescribed exercises, therapist care team, session logs, appointments, and notifications."
        />
      )}

      {fetchError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <span>{fetchError}</span>
          </div>
          <Button variant="secondary" size="md" onClick={loadDashboardData}>
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Today's Assigned Exercises"
          value={
            dataLoading
              ? '...'
              : `${metrics.todayCompletedCount} / ${metrics.todayAssignmentsCount}`
          }
          helper={
            metrics.todayAssignmentsCount > 0
              ? `${metrics.todayAssignmentsCount - metrics.todayCompletedCount} remaining today`
              : `${activePendingAssignments.length} active overall`
          }
          icon={ClipboardCheck}
          accent="teal"
        />
        <StatCard
          label="Weekly Completion"
          value={dataLoading ? '...' : `${metrics.weeklyCompletionRate}%`}
          helper={`${metrics.weeklyCompletedCount} completed session${
            metrics.weeklyCompletedCount === 1 ? '' : 's'
          } in 7 days`}
          icon={Activity}
          accent="blue"
        />
        <StatCard
          label="Completed Exercises"
          value={dataLoading ? '...' : String(metrics.completedAssignmentsCount)}
          helper={`${metrics.totalCompletedSessions} total completed session${
            metrics.totalCompletedSessions === 1 ? '' : 's'
          }`}
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          label="Pending Exercises"
          value={dataLoading ? '...' : String(metrics.pendingAssignmentsCount)}
          helper={
            metrics.inProgressAssignmentsCount > 0
              ? `${metrics.inProgressAssignmentsCount} currently in progress`
              : 'Assigned & awaiting completion'
          }
          icon={Clock}
          accent="amber"
        />
      </div>

      {/* Today's Assigned Exercises + Assigned Therapist */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader
            title={
              metrics.todayAssignments.length > 0
                ? "Today's Assigned Exercises"
                : 'Your Prescribed Exercises'
            }
            subtitle={
              metrics.todayAssignments.length > 0
                ? `Scheduled for ${formatDate(metrics.todayDateStr)} — select Start Exercise to begin and log your session`
                : 'Active exercises assigned by your occupational therapist'
            }
            action={
              <Link to={ROUTES.PATIENT_PROGRAM}>
                <Button variant="soft" size="md">
                  View Full Program
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            }
          />
          <CardBody className="space-y-3">
            {dataLoading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
                Loading your assigned exercises...
              </div>
            ) : displayExercises.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-5 py-10 text-center">
                <Dumbbell className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-3 text-base font-semibold text-slate-800">
                  No exercises assigned for today yet
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                  When your occupational therapist assigns personalized exercises, they will appear
                  here. You can also explore general educational demonstrations anytime.
                </p>
                <div className="mt-5">
                  <Link to={ROUTES.PATIENT_PROGRAM}>
                    <Button variant="teal" size="lg">
                      <PlayCircle className="h-4 w-4" />
                      Browse Educational Exercise Library
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {displayExercises.map((assignment) => {
                  const exercise = assignment.exercise
                  const title = exercise?.title || 'Assigned Rehabilitation Exercise'
                  const category = exercise?.category || 'Rehabilitation'
                  const isDone = assignment.status === 'Completed'

                  return (
                    <div
                      key={assignment.id}
                      className={`rounded-2xl border p-4 transition-colors ${
                        isDone
                          ? 'border-emerald-200/80 bg-emerald-50/35'
                          : 'border-slate-200/80 bg-white hover:border-teal-200'
                      }`}
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone="teal">{category}</Badge>
                            <Badge tone={ASSIGNMENT_STATUS_TONE[assignment.status] || 'slate'}>
                              {assignment.status}
                            </Badge>
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                              <Calendar className="h-3.5 w-3.5" />
                              {formatDate(assignment.scheduled_date)}
                            </span>
                          </div>

                          <h4 className="font-display text-base font-semibold text-slate-900">
                            {title}
                          </h4>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                              <Repeat className="h-3.5 w-3.5 text-teal-600" />
                              Target: {assignment.target_repetitions} reps
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                              <Clock className="h-3.5 w-3.5 text-sky-600" />
                              Target: {assignment.target_duration} min
                            </span>
                          </div>

                          {assignment.instructions && (
                            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700">
                              <span className="font-semibold text-slate-800">
                                Therapist instructions:{' '}
                              </span>
                              {assignment.instructions}
                            </p>
                          )}
                        </div>

                        <div className="shrink-0">
                          <Link
                            to={`/patient/exercises/${assignment.exercise_id}?assignmentId=${assignment.id}`}
                          >
                            <Button
                              variant={isDone ? 'secondary' : 'teal'}
                              size="lg"
                              className="w-full sm:w-auto"
                            >
                              <PlayCircle className="h-4 w-4" />
                              {isDone ? 'Review / Repeat' : 'Start Exercise'}
                            </Button>
                          </Link>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardBody>
        </Card>

        {/* Assigned Therapist Card */}
        <Card className="lg:col-span-5">
          <CardHeader
            title="Assigned Occupational Therapist"
            subtitle="Your active clinical care relationship"
            action={
              <Badge tone={assignedTherapists.length > 0 ? 'teal' : 'slate'}>
                <Stethoscope className="h-3 w-3" />
                {assignedTherapists.length > 0 ? 'Active Care Team' : 'Unassigned'}
              </Badge>
            }
          />
          <CardBody className="space-y-4">
            {dataLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                Loading care team...
              </div>
            ) : assignedTherapists.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center">
                <Stethoscope className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2.5 text-sm font-semibold text-slate-800">
                  No therapist assigned yet
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Once a clinic administrator links your account to a verified occupational
                  therapist, their credentials, clinic details, and personalized exercises will
                  appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {assignedTherapists.map((therapist) => (
                  <div
                    key={therapist.id}
                    className="space-y-3 rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50/50 to-sky-50/40 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
                          <Stethoscope className="h-5 w-5" />
                        </span>
                        <div>
                          <h4 className="font-display text-base font-semibold text-slate-900">
                            {therapist.full_name}
                          </h4>
                          {therapist.specialization && (
                            <p className="text-xs font-medium text-teal-700">
                              {therapist.specialization}
                            </p>
                          )}
                        </div>
                      </div>
                      {therapist.verification_status === 'verified' && (
                        <Badge tone="emerald">
                          <ShieldCheck className="h-3 w-3" />
                          Verified
                        </Badge>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2 text-xs text-slate-600 sm:grid-cols-2">
                      {therapist.qualification && (
                        <div className="flex items-center gap-1.5">
                          <Award className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                          <span className="truncate">{therapist.qualification}</span>
                        </div>
                      )}
                      {therapist.clinic_name && (
                        <div className="flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                          <span className="truncate">{therapist.clinic_name}</span>
                        </div>
                      )}
                      {therapist.phone && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                          <span>{therapist.phone}</span>
                        </div>
                      )}
                      {therapist.email && (
                        <div className="flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                          <span className="truncate">{therapist.email}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-teal-200/60 pt-2.5 text-[11px] text-slate-500">
                      <span>Assigned {formatDate(therapist.assigned_at)}</span>
                      {therapist.experience_years !== null &&
                        therapist.experience_years !== undefined && (
                          <span>{therapist.experience_years} yrs clinical experience</span>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Recent Exercise Activity + Upcoming Appointments */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader
            title="Recent Exercise Activity"
            subtitle="Your latest self-logged exercise sessions"
            action={
              <Link to={ROUTES.PATIENT_SESSIONS}>
                <Button variant="secondary" size="md">
                  Full Session History
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            }
          />
          <CardBody className="space-y-3">
            {dataLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                Loading recent activity...
              </div>
            ) : recentSessions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center">
                <Activity className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-700">
                  No exercise sessions logged yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Open any exercise from your program to log repetitions, duration, and recovery
                  notes.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                {recentSessions.map((session) => (
                  <div
                    key={session.id}
                    className="flex flex-col gap-2.5 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {session.exercise?.title || 'Rehabilitation Exercise'}
                        </p>
                        <Badge
                          tone={SESSION_STATUS_TONE[session.completion_status] || 'slate'}
                        >
                          {session.completion_status}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span>{session.completed_repetitions} reps</span>
                        <span>{session.completed_duration} min</span>
                        <span>{formatDateTime(session.completed_at)}</span>
                      </div>
                      {session.patient_notes && (
                        <p className="text-xs italic text-slate-600">
                          &ldquo;{session.patient_notes}&rdquo;
                        </p>
                      )}
                    </div>
                    <Link to={`/patient/exercises/${session.exercise_id}`} className="shrink-0">
                      <Button variant="ghost" size="sm">
                        Open Exercise
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        <AppointmentsCard
          className="lg:col-span-5"
          appointments={upcomingAppointments}
          loading={dataLoading}
          role={ROLES.PATIENT}
          onRefresh={loadDashboardData}
          title="Upcoming Appointments"
          subtitle="Scheduled telehealth and clinic visits"
          emptyMessage="No upcoming appointments scheduled"
          action={
            <Link to={ROUTES.PATIENT_SESSIONS}>
              <Button variant="ghost" size="sm">
                <CalendarClock className="h-3.5 w-3.5" />
                View All
              </Button>
            </Link>
          }
        />
      </div>

      {/* Patient Profile & Editable Care Details + Notifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader
            title="Patient Clinical Profile"
            subtitle="Authenticated profile details and editable care context stored in Supabase"
            action={
              <Badge tone="teal">
                <User className="h-3 w-3" />
                Patient Account
              </Badge>
            }
          />
          <CardBody className="space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Patient Name
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{displayName}</p>
                {profile?.email && (
                  <p className="mt-0.5 text-xs text-slate-500">{profile.email}</p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Phone Number
                </p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <Phone className="h-3.5 w-3.5 text-teal-600" />
                  {profile?.phone || 'Not provided'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Date of Birth
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {formatDate(roleProfile?.date_of_birth)}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Primary Rehab Focus
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {roleProfile?.rehab_focus || 'Not specified'}
                </p>
                {roleProfile?.referring_clinic && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    Clinic: {roleProfile.referring_clinic}
                  </p>
                )}
              </div>
            </div>

            <form
              onSubmit={handleSaveCareProfile}
              className="space-y-4 border-t border-slate-100 pt-4"
            >
              <div>
                <label
                  htmlFor="patient-emergency-contact"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Emergency Contact
                </label>
                <input
                  id="patient-emergency-contact"
                  type="text"
                  value={emergencyContact}
                  onChange={(e) => {
                    setEmergencyContact(e.target.value)
                    setSaveSuccess('')
                  }}
                  placeholder="Name and phone number (e.g. Alex Alvarez — (555) 234-5678)"
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="patient-rehab-notes"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Rehabilitation Notes
                </label>
                <textarea
                  id="patient-rehab-notes"
                  rows={3}
                  value={rehabilitationNotes}
                  onChange={(e) => {
                    setRehabilitationNotes(e.target.value)
                    setSaveSuccess('')
                  }}
                  placeholder="Share symptoms, daily living goals, or questions for your occupational therapist..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              {saveError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {saveError}
                </p>
              )}
              {saveSuccess && (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  {saveSuccess}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Saved directly to your clinical profile in Supabase.
                </p>
                <Button
                  type="submit"
                  variant="teal"
                  size="lg"
                  disabled={!isConfigured || !user?.id || savingProfile}
                >
                  {savingProfile ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      Save Care Details
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <NotificationsCard
          className="lg:col-span-5"
          notifications={notifications}
          loading={dataLoading}
          onMarkAsRead={handleMarkAsRead}
          markingReadId={markingReadId}
          onRefresh={loadDashboardData}
          title="Care Notifications"
          subtitle="Account, exercise, and therapy updates from RehabCare"
          emptyMessage="No notifications yet"
        />
      </div>

      <IntegrationBanner
        mode="ai"
        title="AI Exercise Guidance — Pending Integration"
        description="Context-aware home exercise guidance, safe pacing reminders, and patient Q&A assistance will appear here once the clinical AI model and backend safety layer are connected. No automated posture scoring or clinical advice is active."
      />
    </div>
  )
}

export default PatientDashboard
