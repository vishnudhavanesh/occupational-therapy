import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertCircle,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock,
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Target,
  User,
  Video,
} from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { StatCard } from '../../components/ui/StatCard'
import { useAuth } from '../../context/AuthContext'
import { profileService } from '../../services/profileService'

const INITIAL_EXERCISES = [
  {
    id: 'ex-1',
    title: 'Theraputty Pinch & Opposition Progression',
    category: 'Fine Motor',
    setsReps: '3 sets × 12 reps per hand',
    duration: '10 min',
    therapistNote: 'Maintain soft thumb-to-index pad contact; pause if joint soreness exceeds 3/10.',
    completed: true,
  },
  {
    id: 'ex-2',
    title: 'Tendon Gliding Sequence (Hook, Fist, Tabletop)',
    category: 'Range of Motion',
    setsReps: '2 sets × 10 smooth cycles',
    duration: '8 min',
    therapistNote: 'Move slowly through each position without forcing end-range flexion.',
    completed: true,
  },
  {
    id: 'ex-3',
    title: 'Buttoning & Zipper Sequencing Board (ADL)',
    category: 'ADL',
    setsReps: '3 timed practice rounds',
    duration: '12 min',
    therapistNote: 'Focus on steady bilateral hand placement rather than speed.',
    completed: false,
  },
  {
    id: 'ex-4',
    title: 'Forearm Pronation / Supination with Light Dowel',
    category: 'Range of Motion',
    setsReps: '3 sets × 10 reps',
    duration: '8 min',
    therapistNote: 'Keep elbow tucked gently at 90° against your side during rotation.',
    completed: false,
  },
  {
    id: 'ex-5',
    title: 'Pegboard Transfer & Precision Release',
    category: 'Fine Motor',
    setsReps: '2 full board cycles',
    duration: '10 min',
    therapistNote: 'Use tripod grasp and release cleanly without wrist compensation.',
    completed: false,
  },
]

const ADL_MILESTONES = [
  {
    id: 'ms-1',
    title: 'Tripod Pinch & Precision Grip Control',
    domain: 'Fine Motor',
    progress: 82,
    status: 'Steady Progress',
    tone: 'teal',
    note: 'Consistent improvement across pegboard and writing endurance sets.',
  },
  {
    id: 'ms-2',
    title: 'Independent Dressing & Fastener Tasks',
    domain: 'Activities of Daily Living',
    progress: 74,
    status: 'Approaching Goal',
    tone: 'blue',
    note: 'Buttoning accuracy improved; working on sustained collar fasteners.',
  },
  {
    id: 'ms-3',
    title: 'Wrist & Forearm Active Range of Motion',
    domain: 'Range of Motion',
    progress: 68,
    status: 'In Focus',
    tone: 'amber',
    note: 'Supination nearing clinical target; continue gentle dowel rotations.',
  },
  {
    id: 'ms-4',
    title: 'Safe Meal Prep & Utensil Control',
    domain: 'Activities of Daily Living',
    progress: 64,
    status: 'In Focus',
    tone: 'slate',
    note: 'Adaptive grip sleeve helping reduce mid-task hand fatigue.',
  },
]

const CATEGORY_FILTERS = ['All', 'Fine Motor', 'ADL', 'Range of Motion']

const APPOINTMENT_STATUS_TONE = {
  scheduled: 'teal',
  rescheduled: 'amber',
  completed: 'emerald',
  cancelled: 'rose',
}

function formatDate(dateString) {
  if (!dateString) return 'Not provided'
  const date = new Date(dateString)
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

function formatShortDateTime(dateString) {
  if (!dateString) return 'None'
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return dateString
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function PatientDashboard() {
  const { user, profile, roleProfile, role, refreshProfile, isConfigured } = useAuth()
  const [exercises, setExercises] = useState(INITIAL_EXERCISES)
  const [selectedCategory, setSelectedCategory] = useState('All')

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
      setAppointments([])
      setNotifications([])
      return
    }

    setDataLoading(true)
    setFetchError('')
    try {
      const [appts, notifs] = await Promise.all([
        profileService.getAppointmentsForUser({ userId: user.id, role }),
        profileService.getNotificationsForUser(user.id),
      ])
      setAppointments(appts)
      setNotifications(notifs)
    } catch (err) {
      setFetchError(
        err?.message || 'Unable to load your appointments and notifications from Supabase.'
      )
    } finally {
      setDataLoading(false)
    }
  }, [isConfigured, user?.id, role])

  useEffect(() => {
    loadDashboardData()
  }, [loadDashboardData])

  const displayName =
    profile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Patient'

  const completedCount = useMemo(
    () => exercises.filter((item) => item.completed).length,
    [exercises]
  )

  const filteredExercises = useMemo(() => {
    if (selectedCategory === 'All') return exercises
    return exercises.filter((item) => item.category === selectedCategory)
  }, [exercises, selectedCategory])

  // Base adherence preview reflects prior completed weekly preview tasks + today's checked tasks
  const weeklyAdherencePercent = useMemo(() => {
    const totalWeeklyTasks = 24
    const completedWeeklyTasks = 17 + completedCount
    return Math.min(100, Math.round((completedWeeklyTasks / totalWeeklyTasks) * 100))
  }, [completedCount])

  const todayCompletionPercent = Math.round((completedCount / exercises.length) * 100)

  const nextAppointment = useMemo(() => {
    const now = Date.now()
    const active = appointments.filter(
      (item) => item.status === 'scheduled' || item.status === 'rescheduled'
    )
    const upcoming = active.find((item) => new Date(item.appointment_date).getTime() >= now)
    return upcoming || active[0] || null
  }, [appointments])

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications]
  )

  function toggleExercise(id) {
    setExercises((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item
      )
    )
  }

  function resetChecklist() {
    setExercises(INITIAL_EXERCISES)
  }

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
        subtitle="Manage your clinical profile, upcoming occupational therapy appointments, notifications, and daily home exercise preview."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="teal">
              {roleProfile?.rehab_focus || 'Occupational Therapy Track'}
            </Badge>
            <Button variant="secondary" size="sm" onClick={resetChecklist}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Exercise Preview
            </Button>
          </div>
        }
      />

      <IntegrationBanner
        mode="supabase"
        title={
          isConfigured
            ? 'Live Profile, Appointments & Notifications Connected'
            : 'Supabase Configuration Pending — Preview Mode'
        }
        description={
          isConfigured
            ? 'Your patient profile, emergency contact, rehabilitation notes, scheduled appointments, and notifications sync directly with Supabase. The Home Exercise Checklist and ADL Milestones below remain Phase 1 UI previews until Phase 3 exercise tables are added.'
            : 'Connect your Supabase project in .env to load live patient profile records, appointments, and notifications.'
        }
      />

      {fetchError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{fetchError}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={loadDashboardData}>
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Weekly Adherence (Preview)"
          value={`${weeklyAdherencePercent}%`}
          helper="Phase 1 UI exercise preview"
          icon={Activity}
          accent="teal"
          badge={<Badge tone="teal">UI Preview</Badge>}
        />
        <StatCard
          label="Assigned Exercises (Preview)"
          value={`${completedCount} / ${exercises.length}`}
          helper={`${todayCompletionPercent}% checked today`}
          icon={ClipboardCheck}
          accent="blue"
        />
        <StatCard
          label="Next Therapy Session"
          value={
            dataLoading
              ? 'Loading...'
              : nextAppointment
                ? formatShortDateTime(nextAppointment.appointment_date)
                : 'None scheduled'
          }
          helper={
            nextAppointment
              ? `${nextAppointment.session_mode === 'telehealth' ? 'Telehealth' : 'In-Clinic'} • ${
                  nextAppointment.therapist_name || 'Assigned OT'
                }`
              : `${appointments.length} total appointment${appointments.length === 1 ? '' : 's'}`
          }
          icon={CalendarClock}
          accent="emerald"
        />
        <StatCard
          label="Active Rehab Goals"
          value="4 Goals"
          helper={
            unreadCount > 0
              ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}`
              : 'All notifications read'
          }
          icon={Target}
          accent="amber"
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
                Verified Account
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

            <form onSubmit={handleSaveCareProfile} className="space-y-4 border-t border-slate-100 pt-4">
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
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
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
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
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

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  Saved directly to your <code className="font-mono">patient_profiles</code> record.
                </p>
                <Button
                  type="submit"
                  variant="teal"
                  size="sm"
                  disabled={!isConfigured || !user?.id || savingProfile}
                >
                  {savingProfile ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      Save Care Details
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        {/* Notifications */}
        <Card className="lg:col-span-5">
          <CardHeader
            title="Care Notifications"
            subtitle="Account and therapy updates from RehabCare"
            action={
              <Badge tone={unreadCount > 0 ? 'teal' : 'slate'}>
                <Bell className="h-3 w-3" />
                {unreadCount} Unread
              </Badge>
            }
          />
          <CardBody className="space-y-3">
            {dataLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
                <Bell className="mx-auto h-6 w-6 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">No notifications yet</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Updates about your profile, appointments, and care team will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                {notifications.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      item.is_read
                        ? 'border-slate-200/80 bg-white'
                        : 'border-teal-200 bg-teal-50/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                      <Badge tone={item.is_read ? 'slate' : 'teal'}>
                        {item.is_read ? 'Read' : 'New'}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.message}</p>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(item.created_at)}
                      </span>
                      {!item.is_read && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={markingReadId === item.id}
                          onClick={() => handleMarkAsRead(item.id)}
                        >
                          {markingReadId === item.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Check className="h-3 w-3" />
                          )}
                          Mark Read
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Today's Home Exercise Checklist (Phase 1 UI Preview) */}
        <Card className="lg:col-span-7">
          <CardHeader
            title="Today's Home Exercise Checklist"
            subtitle="Phase 1 UI preview — interactive local checklist until Phase 3 exercise tables are added."
            action={
              <div className="flex items-center gap-2">
                <Badge tone="slate">Phase 1 UI Preview</Badge>
                <Badge tone={completedCount === exercises.length ? 'emerald' : 'teal'}>
                  {completedCount} of {exercises.length} Done
                </Badge>
              </div>
            }
          />
          <CardBody className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="font-medium">Daily Session Progress (Preview)</span>
                <span className="font-semibold text-teal-700 tabular-nums">
                  {todayCompletionPercent}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-teal-600 transition-all duration-300"
                  style={{ width: `${todayCompletionPercent}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {CATEGORY_FILTERS.map((category) => {
                const active = selectedCategory === category
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {category}
                  </button>
                )
              })}
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
              {filteredExercises.map((exercise) => (
                <div
                  key={exercise.id}
                  className={`flex items-start gap-3.5 p-4 transition-colors ${
                    exercise.completed ? 'bg-teal-50/40' : 'bg-white hover:bg-slate-50/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleExercise(exercise.id)}
                    aria-pressed={exercise.completed}
                    aria-label={`Mark ${exercise.title} as ${
                      exercise.completed ? 'incomplete' : 'complete'
                    }`}
                    className="mt-0.5 shrink-0 rounded-full text-teal-600 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2"
                  >
                    {exercise.completed ? (
                      <CheckCircle2 className="h-5 w-5 text-teal-600" />
                    ) : (
                      <Circle className="h-5 w-5 text-slate-300 hover:text-teal-500" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p
                        className={`text-sm font-semibold ${
                          exercise.completed
                            ? 'text-slate-500 line-through'
                            : 'text-slate-900'
                        }`}
                      >
                        {exercise.title}
                      </p>
                      <Badge
                        tone={
                          exercise.category === 'Fine Motor'
                            ? 'teal'
                            : exercise.category === 'ADL'
                              ? 'blue'
                              : 'amber'
                        }
                      >
                        {exercise.category}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">{exercise.setsReps}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {exercise.duration}
                      </span>
                    </div>

                    <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
                      <span className="font-semibold text-slate-700">Therapist note: </span>
                      {exercise.therapistNote}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>

        {/* Live Appointments from Supabase */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader
              title="Your Therapy Appointments"
              subtitle="Live scheduled telehealth and clinic visits from Supabase"
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={loadDashboardData}
                  disabled={dataLoading}
                  aria-label="Refresh appointments"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
                </Button>
              }
            />
            <CardBody className="space-y-3">
              {dataLoading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                  Loading appointments...
                </div>
              ) : appointments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
                  <CalendarClock className="mx-auto h-6 w-6 text-slate-300" />
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    No appointments scheduled yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Once your occupational therapist schedules a telehealth or in-clinic visit, it will appear here automatically.
                  </p>
                </div>
              ) : (
                appointments.map((session) => {
                  const isTelehealth = session.session_mode === 'telehealth'
                  return (
                    <div
                      key={session.id}
                      className="space-y-2.5 rounded-xl border border-slate-200/80 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-sky-700">
                          {formatDateTime(session.appointment_date)}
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
                          <Badge tone={APPOINTMENT_STATUS_TONE[session.status] || 'slate'}>
                            {session.status}
                          </Badge>
                        </div>
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {session.therapist_name || 'Assigned Occupational Therapist'}
                        </p>
                        {session.notes && (
                          <p className="mt-0.5 text-xs text-slate-600">{session.notes}</p>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Recovery & ADL Milestones (Phase 1 UI Preview) */}
      <Card>
        <CardHeader
          title="Recovery & ADL Milestones"
          subtitle="Phase 1 UI preview — functional independence targets will bind to Phase 3 clinical goal tables."
          action={<Badge tone="slate">Phase 1 UI Preview</Badge>}
        />
        <CardBody>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {ADL_MILESTONES.map((milestone) => (
              <div
                key={milestone.id}
                className="space-y-3 rounded-xl border border-slate-200/80 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      {milestone.domain}
                    </p>
                    <h4 className="mt-0.5 text-sm font-semibold text-slate-900">
                      {milestone.title}
                    </h4>
                  </div>
                  <Badge tone={milestone.tone}>{milestone.status}</Badge>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Milestone Progress (Preview)</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {milestone.progress}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-sky-600"
                      style={{ width: `${milestone.progress}%` }}
                    />
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-600">{milestone.note}</p>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      <IntegrationBanner
        mode="ai"
        title="AI Exercise Guidance — Pending Integration"
        description="Context-aware home exercise guidance, safe pacing reminders, and patient Q&A assistance will appear here once the clinical AI model and backend safety layer are connected. No automated posture scoring or clinical advice is active in this preview."
      />
    </div>
  )
}

export default PatientDashboard
