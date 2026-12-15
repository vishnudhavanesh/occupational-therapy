import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Award,
  Building2,
  Calendar,
  CalendarClock,
  CalendarPlus,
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
  Search,
  ShieldCheck,
  Stethoscope,
  User,
} from 'lucide-react'
import { AppointmentsCard } from '../../components/rehab/AppointmentsCard'
import { NotificationsCard } from '../../components/rehab/NotificationsCard'
import { RehabAssistantPanel } from '../../components/rehab/RehabAssistantPanel'
import { AlertBanner } from '../../components/ui/AlertBanner'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { InputField } from '../../components/ui/InputField'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { StatCard } from '../../components/ui/StatCard'
import { useAuth } from '../../context/AuthContext'
import { REHAB_FOCUS_AREAS, ROLES, ROUTES } from '../../lib/constants'
import {
  formatDate as formatSharedDate,
  formatDateTime as formatSharedDateTime,
} from '../../lib/formatters'
import {
  getAssignedTherapistsForPatient,
  getAssignmentsForPatient,
  getExerciseSessionsForPatient,
  getPatientProgress,
  getVerifiedTherapistsDirectory,
  summarizePatientMetrics,
  updateAppointment,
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
  return formatSharedDate(dateString, 'Not provided')
}

function formatDateTime(dateString) {
  return formatSharedDateTime(dateString, 'Date TBD', { includeWeekday: true, includeYear: false })
}

function isValidOptionalPhone(value) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed) return true
  if (!/^[+\d()\s.-]{7,20}$/.test(trimmed)) return false
  const digits = trimmed.replace(/\D/g, '')
  return digits.length >= 7 && digits.length <= 15
}

function isValidOptionalPastDob(value) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed) return true
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false
  const [y, m, d] = trimmed.split('-').map(Number)
  const parsed = new Date(y, m - 1, d)
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return false
  }
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return y >= 1900 && parsed < today
}

export function PatientDashboard() {
  const navigate = useNavigate()
  const {
    user,
    profile,
    roleProfile,
    role,
    profileLoading,
    profileError,
    refreshProfile,
    isConfigured,
  } = useAuth()

  const [assignedTherapists, setAssignedTherapists] = useState([])
  const [verifiedTherapists, setVerifiedTherapists] = useState([])
  const [directoryError, setDirectoryError] = useState('')
  const [directoryQuery, setDirectoryQuery] = useState('')
  const [directorySpecialty, setDirectorySpecialty] = useState('All')
  const [assignments, setAssignments] = useState([])
  const [sessions, setSessions] = useState([])
  const [progressRows, setProgressRows] = useState([])
  const [appointments, setAppointments] = useState([])
  const [notifications, setNotifications] = useState([])

  const [dataLoading, setDataLoading] = useState(false)
  const [fetchError, setFetchError] = useState('')
  const [appointmentError, setAppointmentError] = useState('')
  const [updatingAppointmentId, setUpdatingAppointmentId] = useState(null)
  const [notificationError, setNotificationError] = useState('')
  const [markingReadId, setMarkingReadId] = useState(null)
  const [bulkNotifLoading, setBulkNotifLoading] = useState(false)

  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [rehabFocus, setRehabFocus] = useState('')
  const [referringClinic, setReferringClinic] = useState('')
  const [emergencyContact, setEmergencyContact] = useState('')
  const [rehabilitationNotes, setRehabilitationNotes] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveSuccess, setSaveSuccess] = useState('')

  useEffect(() => {
    setFullName(profile?.full_name ?? '')
    setPhone(profile?.phone ?? '')
  }, [profile?.full_name, profile?.phone])

  useEffect(() => {
    setDateOfBirth(roleProfile?.date_of_birth ?? '')
    setRehabFocus(roleProfile?.rehab_focus ?? '')
    setReferringClinic(roleProfile?.referring_clinic ?? '')
    setEmergencyContact(roleProfile?.emergency_contact ?? '')
    setRehabilitationNotes(roleProfile?.rehabilitation_notes ?? '')
  }, [
    roleProfile?.date_of_birth,
    roleProfile?.rehab_focus,
    roleProfile?.referring_clinic,
    roleProfile?.emergency_contact,
    roleProfile?.rehabilitation_notes,
  ])

  const loadDashboardData = useCallback(async () => {
    if (!isConfigured || !user?.id) {
      setAssignedTherapists([])
      setVerifiedTherapists([])
      setDirectoryError('')
      setAssignments([])
      setSessions([])
      setProgressRows([])
      setAppointments([])
      setNotifications([])
      return
    }

    setDataLoading(true)
    setFetchError('')
    setDirectoryError('')
    setAppointmentError('')
    setNotificationError('')
    try {
      const directoryPromise = getVerifiedTherapistsDirectory().catch((dirErr) => {
        setDirectoryError(
          dirErr?.message || 'Unable to load the verified therapist directory right now.'
        )
        return []
      })

      const [
        therapists,
        patientAssignments,
        patientSessions,
        patientProgress,
        appts,
        notifs,
        directoryRows,
      ] = await Promise.all([
        getAssignedTherapistsForPatient(user.id),
        getAssignmentsForPatient(user.id),
        getExerciseSessionsForPatient(user.id),
        getPatientProgress(user.id),
        profileService.getAppointmentsForUser({ userId: user.id, role: role || ROLES.PATIENT }),
        profileService.getNotificationsForUser(user.id),
        directoryPromise,
      ])

      setAssignedTherapists(therapists)
      setAssignments(patientAssignments)
      setSessions(patientSessions)
      setProgressRows(patientProgress)
      setAppointments(appts)
      setNotifications(notifs)
      setVerifiedTherapists(directoryRows)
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

  const directorySpecialties = useMemo(() => {
    const unique = new Set(
      verifiedTherapists.map((t) => t.specialization?.trim()).filter(Boolean)
    )
    return ['All', ...Array.from(unique).sort()]
  }, [verifiedTherapists])

  const filteredDirectory = useMemo(() => {
    const term = directoryQuery.trim().toLowerCase()
    return verifiedTherapists.filter((clinician) => {
      if (directorySpecialty !== 'All' && clinician.specialization !== directorySpecialty) {
        return false
      }
      if (!term) return true
      const haystack = [
        clinician.full_name,
        clinician.specialization,
        clinician.qualification,
        clinician.clinic_name,
        clinician.licensing_state,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(term)
    })
  }, [verifiedTherapists, directoryQuery, directorySpecialty])

  const rehabFocusOptions = useMemo(() => {
    const base = ['', ...REHAB_FOCUS_AREAS]
    if (rehabFocus && !base.includes(rehabFocus)) {
      return [...base, rehabFocus]
    }
    return base
  }, [rehabFocus])

  async function handleCancelAppointment(appointmentId, nextStatus) {
    if (!appointmentId || updatingAppointmentId || nextStatus !== 'cancelled') return
    setUpdatingAppointmentId(appointmentId)
    setAppointmentError('')
    try {
      const updated = await updateAppointment(appointmentId, { status: 'cancelled' })
      setAppointments((prev) =>
        prev.map((item) => (item.id === appointmentId ? { ...item, ...updated } : item))
      )
    } catch (err) {
      setAppointmentError(err?.message || 'Unable to cancel this appointment.')
    } finally {
      setUpdatingAppointmentId(null)
    }
  }

  async function handleMarkAsRead(notificationId) {
    if (!notificationId || markingReadId) return
    setMarkingReadId(notificationId)
    setNotificationError('')
    try {
      const updated = await profileService.markNotificationAsRead(notificationId)
      setNotifications((prev) =>
        prev.map((item) => (item.id === notificationId ? { ...item, ...updated } : item))
      )
    } catch (err) {
      setNotificationError(err?.message || 'Unable to mark notification as read.')
    } finally {
      setMarkingReadId(null)
    }
  }

  async function handleMarkAllRead() {
    if (!user?.id || bulkNotifLoading) return
    setBulkNotifLoading(true)
    setNotificationError('')
    try {
      await profileService.markAllNotificationsAsRead(user.id)
      setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })))
    } catch (err) {
      setNotificationError(err?.message || 'Unable to mark all notifications as read.')
    } finally {
      setBulkNotifLoading(false)
    }
  }

  async function handleClearReadNotifications() {
    if (!user?.id || bulkNotifLoading) return
    setBulkNotifLoading(true)
    setNotificationError('')
    try {
      await profileService.deleteReadNotifications(user.id)
      setNotifications((prev) => prev.filter((item) => !item.is_read))
    } catch (err) {
      setNotificationError(err?.message || 'Unable to clear read notifications.')
    } finally {
      setBulkNotifLoading(false)
    }
  }

  async function handleSaveCareProfile(event) {
    event.preventDefault()
    if (!isConfigured || !user?.id) return

    setSaveError('')
    setSaveSuccess('')

    const trimmedName = fullName.trim()
    if (!trimmedName) {
      setSaveError('Full name cannot be empty.')
      return
    }
    if (!isValidOptionalPhone(phone)) {
      setSaveError('Please enter a valid phone number (7 to 15 digits) or leave it blank.')
      return
    }
    if (!isValidOptionalPastDob(dateOfBirth)) {
      setSaveError('Please enter a valid past date of birth (year 1900 or later).')
      return
    }

    setSavingProfile(true)
    try {
      await Promise.all([
        profileService.updateMyProfile(user.id, {
          full_name: trimmedName,
          phone: phone.trim() || null,
        }),
        profileService.updateMyPatientProfile(user.id, {
          date_of_birth: dateOfBirth.trim() || null,
          rehab_focus: rehabFocus.trim() || null,
          referring_clinic: referringClinic.trim() || null,
          emergency_contact: emergencyContact,
          rehabilitation_notes: rehabilitationNotes,
        }),
      ])
      await refreshProfile(user.id)
      setSaveSuccess('Your personal and clinical rehabilitation profile has been saved.')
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

      {profileError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-950"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 text-amber-700" />
            <span>
              <strong>Profile details warning:</strong> {profileError}
            </span>
          </div>
          <Button
            variant="secondary"
            size="md"
            onClick={() => refreshProfile(user?.id)}
            disabled={profileLoading || !user?.id}
          >
            <RefreshCw className={`h-4 w-4 ${profileLoading ? 'animate-spin' : ''}`} />
            Retry Profile
          </Button>
        </div>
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

            {/* Verified Therapist Directory (public clinical credentials only) */}
            <div className="border-t border-slate-100 pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Verified RehabCare Therapists
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Search credentialed clinicians and book an appointment directly
                  </p>
                </div>
                <Badge tone="slate">{filteredDirectory.length} Shown</Badge>
              </div>

              {!dataLoading && !directoryError && verifiedTherapists.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={directoryQuery}
                      onChange={(e) => setDirectoryQuery(e.target.value)}
                      placeholder="Search name, clinic, state..."
                      aria-label="Search verified therapists"
                      className="h-9 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>
                  <select
                    value={directorySpecialty}
                    onChange={(e) => setDirectorySpecialty(e.target.value)}
                    aria-label="Filter therapists by specialization"
                    className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  >
                    {directorySpecialties.map((spec) => (
                      <option key={spec} value={spec}>
                        {spec === 'All' ? 'All Specializations' : spec}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {dataLoading ? (
                <div className="flex items-center gap-2 py-3 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
                  Loading verified clinician directory...
                </div>
              ) : directoryError ? (
                <AlertBanner variant="warning" compact message={directoryError} />
              ) : filteredDirectory.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-3 py-4 text-center text-xs text-slate-500">
                  {verifiedTherapists.length === 0
                    ? 'No verified occupational therapists are listed in the directory yet.'
                    : 'No verified therapists match your search filter.'}
                </p>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {filteredDirectory.map((clinician) => {
                    const isMine = assignedTherapists.some(
                      (assigned) => assigned.therapist_id === clinician.user_id
                    )
                    return (
                      <div
                        key={clinician.user_id}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-900 truncate">
                              {clinician.full_name}
                            </p>
                            {clinician.specialization && (
                              <p className="text-[11px] font-medium text-teal-700 truncate">
                                {clinician.specialization}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isMine && <Badge tone="teal">Assigned</Badge>}
                            <Badge tone="emerald">
                              <ShieldCheck className="h-3 w-3" />
                              Verified
                            </Badge>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                            {clinician.qualification && <span>{clinician.qualification}</span>}
                            {clinician.clinic_name && (
                              <span className="inline-flex items-center gap-1">
                                <Building2 className="h-3 w-3 text-sky-600" />
                                {clinician.clinic_name}
                                {clinician.licensing_state ? ` (${clinician.licensing_state})` : ''}
                              </span>
                            )}
                            {!clinician.clinic_name && clinician.licensing_state && (
                              <span>State: {clinician.licensing_state}</span>
                            )}
                            {clinician.experience_years !== null &&
                              clinician.experience_years !== undefined && (
                                <span>{clinician.experience_years} yrs exp</span>
                              )}
                          </div>
                          <Link to={`${ROUTES.PATIENT_SESSIONS}?therapistId=${clinician.user_id}`}>
                            <Button variant="soft" size="sm">
                              <CalendarPlus className="h-3.5 w-3.5" />
                              Book
                            </Button>
                          </Link>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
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
          error={appointmentError}
          onRetry={loadDashboardData}
          role={ROLES.PATIENT}
          onRefresh={loadDashboardData}
          onUpdateStatus={isConfigured ? handleCancelAppointment : undefined}
          onReschedule={
            isConfigured
              ? (appt) => navigate(`${ROUTES.PATIENT_SESSIONS}?reschedule=${appt.id}`)
              : undefined
          }
          updatingId={updatingAppointmentId}
          title="Upcoming Appointments"
          subtitle="Scheduled telehealth and clinic visits"
          emptyMessage="No upcoming appointments scheduled"
          action={
            <Link to={ROUTES.PATIENT_SESSIONS}>
              <Button variant="ghost" size="sm">
                <CalendarClock className="h-3.5 w-3.5" />
                Book / Manage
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
            subtitle="Manage your personal contact details and rehabilitation care context in Supabase"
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
                  Account Email (Read-Only)
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900 truncate">
                  {profile?.email || user?.email || 'Not available'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Managed via authenticated account sign-in
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Clinical Summary
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {roleProfile?.rehab_focus || 'Focus not specified'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  DOB: {formatDate(roleProfile?.date_of_birth)}
                </p>
              </div>
            </div>

            <form
              onSubmit={handleSaveCareProfile}
              className="space-y-4 border-t border-slate-100 pt-4"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <InputField
                  id="patient-full-name"
                  label="Full Name *"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value)
                    setSaveSuccess('')
                    setSaveError('')
                  }}
                  required
                />
                <InputField
                  id="patient-phone"
                  type="tel"
                  label="Phone Number"
                  placeholder="(555) 234-5678"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value)
                    setSaveSuccess('')
                    setSaveError('')
                  }}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <InputField
                  id="patient-dob"
                  type="date"
                  label="Date of Birth"
                  value={dateOfBirth}
                  onChange={(e) => {
                    setDateOfBirth(e.target.value)
                    setSaveSuccess('')
                    setSaveError('')
                  }}
                />
                <InputField
                  id="patient-rehab-focus"
                  as="select"
                  label="Primary Rehab Focus"
                  value={rehabFocus}
                  onChange={(e) => {
                    setRehabFocus(e.target.value)
                    setSaveSuccess('')
                    setSaveError('')
                  }}
                  options={rehabFocusOptions.map((item) => ({
                    value: item,
                    label: item || 'Select primary focus area...',
                  }))}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <InputField
                  id="patient-referring-clinic"
                  label="Referring Clinic / Practice"
                  placeholder="Optional referring clinic name"
                  value={referringClinic}
                  onChange={(e) => {
                    setReferringClinic(e.target.value)
                    setSaveSuccess('')
                    setSaveError('')
                  }}
                />
                <InputField
                  id="patient-emergency-contact"
                  label="Emergency Contact"
                  placeholder="Name and phone number"
                  value={emergencyContact}
                  onChange={(e) => {
                    setEmergencyContact(e.target.value)
                    setSaveSuccess('')
                    setSaveError('')
                  }}
                />
              </div>

              <InputField
                id="patient-rehab-notes"
                as="textarea"
                label="Rehabilitation Notes"
                placeholder="Share symptoms, daily living goals, or questions for your occupational therapist..."
                value={rehabilitationNotes}
                onChange={(e) => {
                  setRehabilitationNotes(e.target.value)
                  setSaveSuccess('')
                  setSaveError('')
                }}
              />

              <AlertBanner
                variant="error"
                compact
                message={saveError}
                onDismiss={() => setSaveError('')}
              />
              <AlertBanner
                variant="success"
                compact
                message={saveSuccess}
                onDismiss={() => setSaveSuccess('')}
              />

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
                      Save Profile Details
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
          error={notificationError}
          onRetry={loadDashboardData}
          onMarkAsRead={handleMarkAsRead}
          onMarkAllRead={isConfigured && user?.id ? handleMarkAllRead : undefined}
          onClearRead={isConfigured && user?.id ? handleClearReadNotifications : undefined}
          bulkActionLoading={bulkNotifLoading}
          markingReadId={markingReadId}
          onRefresh={loadDashboardData}
          title="Care Notifications"
          subtitle="Account, exercise, and therapy updates from RehabCare"
          emptyMessage="No notifications yet"
        />
      </div>

      <RehabAssistantPanel
        context={{
          patientName: displayName,
          rehabFocus: roleProfile?.rehab_focus,
          therapistNames: assignedTherapists.map((t) => t.full_name).filter(Boolean),
          metrics,
          assignments,
        }}
      />
    </div>
  )
}

export default PatientDashboard
