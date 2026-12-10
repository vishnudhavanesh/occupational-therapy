import { useCallback, useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import {
  AlertCircle,
  BadgeCheck,
  Bell,
  Building2,
  Calendar,
  Check,
  ClipboardList,
  FileText,
  Loader2,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Stethoscope,
  Users,
  Video,
  X,
} from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { StatCard } from '../../components/ui/StatCard'
import { useAuth } from '../../context/AuthContext'
import { REHAB_FOCUS_AREAS, VERIFICATION_STATUS } from '../../lib/constants'
import { profileService } from '../../services/profileService'

const INITIAL_CASELOAD = [
  {
    id: 'pat-101',
    name: 'Jordan Alvarez',
    phase: 'Week 5 • Outpatient',
    focus: 'Post-Surgical Hand & Wrist',
    adherence: 88,
    nextReview: 'May 15, 2025',
    status: 'On Track',
  },
  {
    id: 'pat-102',
    name: 'Maya Patel',
    phase: 'Week 3 • Telehealth',
    focus: 'Stroke & Neurological Recovery',
    adherence: 76,
    nextReview: 'May 16, 2025',
    status: 'Needs Review',
  },
  {
    id: 'pat-103',
    name: 'Arthur Pendelton',
    phase: 'Week 7 • Hybrid',
    focus: 'Activities of Daily Living (ADL)',
    adherence: 58,
    nextReview: 'May 14, 2025',
    status: 'Attention',
  },
  {
    id: 'pat-104',
    name: 'Clara Nguyen',
    phase: 'Week 2 • Outpatient',
    focus: 'Upper Extremity & Fine Motor',
    adherence: 92,
    nextReview: 'May 18, 2025',
    status: 'On Track',
  },
  {
    id: 'pat-105',
    name: 'Devon Brooks',
    phase: 'Week 4 • Telehealth',
    focus: 'Workplace Ergonomics & Mobility',
    adherence: 69,
    nextReview: 'May 17, 2025',
    status: 'Needs Review',
  },
]

const INITIAL_DOC_QUEUE = [
  {
    id: 'doc-1',
    patient: 'Arthur Pendelton',
    docType: 'Weekly Progress Note (SOAP)',
    dueLabel: 'Due Today • 5:00 PM',
    reviewed: false,
  },
  {
    id: 'doc-2',
    patient: 'Maya Patel',
    docType: 'ADL Re-evaluation Summary',
    dueLabel: 'Due Tomorrow',
    reviewed: false,
  },
  {
    id: 'doc-3',
    patient: 'Devon Brooks',
    docType: 'Ergonomic Home Program Update',
    dueLabel: 'Due May 16',
    reviewed: false,
  },
]

const STATUS_BADGE_TONES = {
  'On Track': 'teal',
  'Needs Review': 'amber',
  Attention: 'rose',
}

const STATUS_FILTERS = ['All', 'On Track', 'Needs Review', 'Attention']

const VERIFICATION_META = {
  [VERIFICATION_STATUS.VERIFIED]: {
    label: 'Verified Clinician',
    tone: 'emerald',
    bannerClass: 'border-emerald-200 bg-emerald-50/70 text-emerald-950',
    title: 'OT License Verified',
    description:
      'Your credentials are approved. Full clinical appointments, patient schedule, and workspace tools are active.',
  },
  [VERIFICATION_STATUS.NEEDS_INFO]: {
    label: 'Needs Info',
    tone: 'blue',
    bannerClass: 'border-sky-200 bg-sky-50/80 text-sky-950',
    title: 'Additional Credential Information Requested',
    description:
      'An administrator requested additional license or clinic details before approving your account. Full patient caseload management unlocks once your status is verified.',
  },
  [VERIFICATION_STATUS.REJECTED]: {
    label: 'Verification Rejected',
    tone: 'rose',
    bannerClass: 'border-rose-200 bg-rose-50/80 text-rose-950',
    title: 'Credential Verification Not Approved',
    description:
      'Your therapist credential submission was not approved. Full patient caseload management remains locked; please check your notifications or contact RehabCare administration.',
  },
  [VERIFICATION_STATUS.PENDING]: {
    label: 'Pending Approval',
    tone: 'amber',
    bannerClass: 'border-amber-200 bg-amber-50/80 text-amber-950',
    title: 'Admin License Verification Pending',
    description:
      'Your occupational therapy license is currently under Admin review. Full patient caseload management and appointment scheduling unlock automatically once verified.',
  },
}

const APPOINTMENT_STATUS_TONE = {
  scheduled: 'teal',
  rescheduled: 'amber',
  completed: 'emerald',
  cancelled: 'rose',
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

export function TherapistDashboard() {
  const {
    user,
    profile,
    roleProfile,
    role,
    verificationStatus,
    isConfigured,
  } = useAuth()
  const outletContext = useOutletContext()

  const [caseload, setCaseload] = useState(INITIAL_CASELOAD)
  const [localSearchQuery, setLocalSearchQuery] = useState('')
  const searchQuery = outletContext?.caseloadQuery ?? localSearchQuery
  const setSearchQuery = outletContext?.setCaseloadQuery ?? setLocalSearchQuery
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedPatientId, setSelectedPatientId] = useState('pat-101')
  const [docQueue, setDocQueue] = useState(INITIAL_DOC_QUEUE)
  const [showPlanModal, setShowPlanModal] = useState(false)
  const [planForm, setPlanForm] = useState({
    patientName: '',
    focus: REHAB_FOCUS_AREAS[0],
    frequency: '4x / week home program',
  })

  const [appointments, setAppointments] = useState([])
  const [notifications, setNotifications] = useState([])
  const [dataLoading, setDataLoading] = useState(false)
  const [fetchError, setFetchError] = useState('')
  const [markingReadId, setMarkingReadId] = useState(null)

  const resolvedStatus = verificationStatus || VERIFICATION_STATUS.PENDING
  const isVerified = !isConfigured || resolvedStatus === VERIFICATION_STATUS.VERIFIED
  const verificationMeta =
    VERIFICATION_META[resolvedStatus] || VERIFICATION_META[VERIFICATION_STATUS.PENDING]

  const therapistName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Occupational Therapist'

  const loadDashboardData = useCallback(async () => {
    if (!isConfigured || !user?.id) {
      setAppointments([])
      setNotifications([])
      return
    }

    setDataLoading(true)
    setFetchError('')
    try {
      const notifPromise = profileService.getNotificationsForUser(user.id)
      const apptPromise = isVerified
        ? profileService.getAppointmentsForUser({ userId: user.id, role })
        : Promise.resolve([])

      const [notifs, appts] = await Promise.all([notifPromise, apptPromise])
      setNotifications(notifs)
      setAppointments(appts)
    } catch (err) {
      setFetchError(
        err?.message || 'Unable to load therapist workspace data from Supabase.'
      )
    } finally {
      setDataLoading(false)
    }
  }, [isConfigured, user?.id, role, isVerified])

  useEffect(() => {
    loadDashboardData()
  }, [loadDashboardData])

  const filteredCaseload = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return caseload.filter((patient) => {
      const matchesStatus =
        statusFilter === 'All' || patient.status === statusFilter
      const matchesQuery =
        !q ||
        patient.name.toLowerCase().includes(q) ||
        patient.focus.toLowerCase().includes(q)
      return matchesStatus && matchesQuery
    })
  }, [caseload, searchQuery, statusFilter])

  const pendingDocsCount = useMemo(
    () => docQueue.filter((item) => !item.reviewed).length,
    [docQueue]
  )

  const plansPendingReviewCount = useMemo(
    () => caseload.filter((item) => item.status !== 'On Track').length,
    [caseload]
  )

  const selectedPatient = useMemo(
    () => caseload.find((item) => item.id === selectedPatientId) || caseload[0],
    [caseload, selectedPatientId]
  )

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications]
  )

  function toggleDocReviewed(id) {
    setDocQueue((prev) =>
      prev.map((doc) =>
        doc.id === id ? { ...doc, reviewed: !doc.reviewed } : doc
      )
    )
  }

  function handleCreatePreviewPlan(e) {
    e.preventDefault()
    if (!planForm.patientName.trim()) return

    const newEntry = {
      id: `pat-${Date.now()}`,
      name: planForm.patientName.trim(),
      phase: `Week 1 • ${planForm.frequency}`,
      focus: planForm.focus,
      adherence: 100,
      nextReview: 'Next Week',
      status: 'Needs Review',
    }
    setCaseload((prev) => [newEntry, ...prev])
    setSelectedPatientId(newEntry.id)
    setPlanForm({
      patientName: '',
      focus: REHAB_FOCUS_AREAS[0],
      frequency: '4x / week home program',
    })
    setShowPlanModal(false)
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

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Therapist Clinical Workspace"
        subtitle={`${therapistName}${
          roleProfile?.qualification ? `, ${roleProfile.qualification}` : ''
        } • ${roleProfile?.specialization || 'Occupational Therapy Clinician'}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={verificationMeta.tone}>
              {isVerified ? (
                <BadgeCheck className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              {verificationMeta.label}
            </Badge>
            {isVerified && (
              <Button variant="primary" onClick={() => setShowPlanModal(true)}>
                <Plus className="h-4 w-4" />
                New Care Plan (Preview)
              </Button>
            )}
          </div>
        }
      />

      {/* Clinical Verification Status Gate Banner */}
      {!isVerified && (
        <div
          role="status"
          className={`flex items-start gap-3.5 rounded-2xl border px-5 py-4 ${verificationMeta.bannerClass}`}
        >
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 shadow-xs">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold">{verificationMeta.title}</p>
              <Badge tone={verificationMeta.tone}>Status: {resolvedStatus}</Badge>
            </div>
            <p className="text-xs leading-relaxed opacity-90">
              {verificationMeta.description}
            </p>
          </div>
        </div>
      )}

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

      {/* Clinician Credential Summary & Notifications (Always Accessible) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader
            title="Clinician Profile & License Status"
            subtitle="Authenticated therapist credentials stored in Supabase"
            action={
              <Badge tone={verificationMeta.tone}>
                <Stethoscope className="h-3 w-3" />
                {resolvedStatus}
              </Badge>
            }
          />
          <CardBody>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Clinician Name
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{therapistName}</p>
                {profile?.email && (
                  <p className="mt-0.5 text-xs text-slate-500">{profile.email}</p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Qualification &amp; Experience
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {roleProfile?.qualification || 'Not provided'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {roleProfile?.experience_years !== undefined &&
                  roleProfile?.experience_years !== null
                    ? `${roleProfile.experience_years} year${
                        roleProfile.experience_years === 1 ? '' : 's'
                      } clinical experience`
                    : 'Experience not listed'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Clinical Specialization
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {roleProfile?.specialization || 'General Occupational Therapy'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  License &amp; Clinic
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {roleProfile?.license_number
                    ? `${roleProfile.license_number}${
                        roleProfile.licensing_state ? ` (${roleProfile.licensing_state})` : ''
                      }`
                    : 'License # pending'}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
                  <Building2 className="h-3 w-3" />
                  {roleProfile?.clinic_name || 'Independent / Clinic not specified'}
                </p>
              </div>
            </div>
          </CardBody>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader
            title="Clinician Notifications"
            subtitle="Credential updates and care alerts"
            action={
              <Badge tone={unreadNotificationsCount > 0 ? 'blue' : 'slate'}>
                <Bell className="h-3 w-3" />
                {unreadNotificationsCount} Unread
              </Badge>
            }
          />
          <CardBody className="space-y-3">
            {dataLoading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
                <Bell className="mx-auto h-6 w-6 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">No notifications yet</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  License verification updates and appointment notices will appear here.
                </p>
              </div>
            ) : (
              <div className="max-h-[260px] space-y-2.5 overflow-y-auto pr-1">
                {notifications.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      item.is_read
                        ? 'border-slate-200/80 bg-white'
                        : 'border-sky-200 bg-sky-50/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                      <Badge tone={item.is_read ? 'slate' : 'blue'}>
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

      {!isVerified ? (
        <Card className="border-slate-200/90 bg-slate-50/50">
          <CardBody className="flex flex-col items-center justify-center py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-200/70 text-slate-600">
              <Lock className="h-6 w-6" />
            </div>
            <h3 className="mt-4 font-display text-lg font-semibold text-slate-900">
              Patient Caseload &amp; Schedule Locked Until Verified
            </h3>
            <p className="mt-1.5 max-w-lg text-sm text-slate-600">
              For patient safety and clinical governance, Supabase Row-Level Security restricts
              appointment and patient profile access until an Admin sets your therapist profile
              to <code className="font-mono font-semibold">verified</code>.
            </p>
          </CardBody>
        </Card>
      ) : (
        <>
          {showPlanModal && (
            <Card className="border-sky-200 bg-sky-50/40">
              <CardHeader
                title="Draft New OT Care Plan (Phase 1 UI Preview)"
                subtitle="Creates a local preview caseload entry. Phase 3 will connect full patient exercise assignments to Supabase."
                action={
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowPlanModal(false)}
                    aria-label="Close care plan draft panel"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                }
              />
              <CardBody>
                <form
                  onSubmit={handleCreatePreviewPlan}
                  className="grid grid-cols-1 gap-4 md:grid-cols-4 md:items-end"
                >
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Patient Name
                    </label>
                    <input
                      type="text"
                      required
                      value={planForm.patientName}
                      onChange={(e) =>
                        setPlanForm((prev) => ({ ...prev, patientName: e.target.value }))
                      }
                      placeholder="e.g. Samuel Kim"
                      className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Rehabilitation Focus
                    </label>
                    <select
                      value={planForm.focus}
                      onChange={(e) =>
                        setPlanForm((prev) => ({ ...prev, focus: e.target.value }))
                      }
                      className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                    >
                      {REHAB_FOCUS_AREAS.map((area) => (
                        <option key={area} value={area}>
                          {area}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Weekly Cadence
                    </label>
                    <select
                      value={planForm.frequency}
                      onChange={(e) =>
                        setPlanForm((prev) => ({ ...prev, frequency: e.target.value }))
                      }
                      className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                    >
                      <option value="3x / week home program">3x / week home program</option>
                      <option value="4x / week home program">4x / week home program</option>
                      <option value="5x / week daily ADL">5x / week daily ADL</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" variant="primary" className="w-full">
                      Add Preview Plan
                    </Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          )}

          <IntegrationBanner
            mode="supabase"
            title="Verified Therapist Workspace — Live Appointments & Notifications"
            description="Your therapist credentials, appointments, and notifications are connected to Supabase. Patient caseload exercise assignments and SOAP documentation queues remain Phase 1 UI previews until Phase 3 clinical tables are added."
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Active Caseload (Preview)"
              value={caseload.length}
              helper="Phase 3 connects full assignments"
              icon={Users}
              accent="blue"
              badge={<Badge tone="teal">UI Preview</Badge>}
            />
            <StatCard
              label="Assigned Appointments"
              value={dataLoading ? '...' : appointments.length}
              helper="Live from Supabase appointments"
              icon={Calendar}
              accent="teal"
            />
            <StatCard
              label="Plans Pending Review (Preview)"
              value={plansPendingReviewCount}
              helper="Phase 1 UI caseload flag count"
              icon={ClipboardList}
              accent="amber"
            />
            <StatCard
              label="Documentation Due (Preview)"
              value={pendingDocsCount}
              helper="Phase 1 SOAP queue preview"
              icon={FileText}
              accent="emerald"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Live Clinical Schedule from Supabase */}
            <Card className="lg:col-span-7">
              <CardHeader
                title="Scheduled Appointments (Supabase)"
                subtitle="Telehealth and in-clinic visits assigned to your clinician account"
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
              <CardBody>
                {dataLoading ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                    Loading your scheduled appointments...
                  </div>
                ) : appointments.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center">
                    <Calendar className="mx-auto h-6 w-6 text-slate-300" />
                    <p className="mt-2 text-sm font-medium text-slate-700">
                      No appointments scheduled yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Appointments assigned to you in Supabase will appear here with patient names and session modes.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {appointments.map((slot) => {
                      const isTelehealth = slot.session_mode === 'telehealth'
                      return (
                        <div
                          key={slot.id}
                          className="flex flex-col gap-3 rounded-xl border border-slate-200/80 p-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex items-start gap-3.5">
                            <div className="shrink-0 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-bold text-sky-700 tabular-nums">
                              {formatDateTime(slot.appointment_date)}
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {slot.patient_name || 'Assigned Patient'}
                              </p>
                              <p className="text-xs text-slate-600">
                                {slot.notes || 'Occupational therapy consultation'}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={isTelehealth ? 'teal' : 'blue'}>
                              {isTelehealth ? (
                                <Video className="h-3 w-3" />
                              ) : (
                                <MapPin className="h-3 w-3" />
                              )}
                              {isTelehealth ? 'Telehealth' : 'In-Clinic'}
                            </Badge>
                            <Badge tone={APPOINTMENT_STATUS_TONE[slot.status] || 'slate'}>
                              {slot.status}
                            </Badge>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardBody>
            </Card>

            {/* Clinical Documentation Queue (Phase 1 UI Preview) */}
            <Card className="lg:col-span-5">
              <CardHeader
                title="Clinical Documentation Queue"
                subtitle="Phase 1 UI preview — Phase 3 will connect patient exercise & SOAP tables."
                action={<Badge tone="amber">{pendingDocsCount} Due (Preview)</Badge>}
              />
              <CardBody className="space-y-3">
                {docQueue.map((doc) => (
                  <div
                    key={doc.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      doc.reviewed
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-slate-200/80 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{doc.patient}</p>
                        <p className="text-xs text-slate-600">{doc.docType}</p>
                        <p className="mt-1 text-xs text-slate-500">{doc.dueLabel}</p>
                      </div>
                      <Badge tone={doc.reviewed ? 'emerald' : 'amber'}>
                        {doc.reviewed ? 'Reviewed (Preview)' : 'Pending'}
                      </Badge>
                    </div>
                    <div className="mt-3">
                      <Button
                        variant={doc.reviewed ? 'secondary' : 'soft'}
                        size="sm"
                        onClick={() => toggleDocReviewed(doc.id)}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {doc.reviewed ? 'Reopen Note' : 'Mark Reviewed'}
                      </Button>
                    </div>
                  </div>
                ))}
              </CardBody>
            </Card>
          </div>

          {/* Patient Caseload Table / Cards (Phase 1 UI Preview) */}
          <Card>
            <CardHeader
              title="Patient Caseload (Phase 1 UI Preview)"
              subtitle="Phase 1 clinical workspace preview — Phase 3 will connect full patient exercise assignments and care plans."
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="slate">Phase 1 UI Preview</Badge>
                  {selectedPatient && (
                    <Badge tone="blue">Selected: {selectedPatient.name}</Badge>
                  )}
                </div>
              }
            />
            <CardBody className="space-y-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="relative w-full md:max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search patient or rehab focus..."
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {STATUS_FILTERS.map((status) => {
                    const active = statusFilter === status
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setStatusFilter(status)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                        }`}
                      >
                        {status}
                      </button>
                    )
                  })}
                </div>
              </div>

              {filteredCaseload.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                  No patients match your current search or status filter.
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-3 pr-4">Patient</th>
                          <th className="py-3 px-4">Rehab Focus</th>
                          <th className="py-3 px-4">Adherence</th>
                          <th className="py-3 px-4">Next Review</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 pl-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredCaseload.map((patient) => {
                          const isSelected = patient.id === selectedPatientId
                          return (
                            <tr
                              key={patient.id}
                              className={`transition-colors ${
                                isSelected ? 'bg-sky-50/60' : 'hover:bg-slate-50/70'
                              }`}
                            >
                              <td className="py-3.5 pr-4">
                                <p className="font-semibold text-slate-900">{patient.name}</p>
                                <p className="text-xs text-slate-500">{patient.phase}</p>
                              </td>
                              <td className="py-3.5 px-4 text-slate-700">{patient.focus}</td>
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-2.5">
                                  <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className={`h-full rounded-full ${
                                        patient.adherence >= 80
                                          ? 'bg-teal-600'
                                          : patient.adherence >= 65
                                            ? 'bg-amber-500'
                                            : 'bg-rose-500'
                                      }`}
                                      style={{ width: `${patient.adherence}%` }}
                                    />
                                  </div>
                                  <span className="text-xs font-semibold text-slate-700 tabular-nums">
                                    {patient.adherence}%
                                  </span>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                                {patient.nextReview}
                              </td>
                              <td className="py-3.5 px-4">
                                <Badge tone={STATUS_BADGE_TONES[patient.status] || 'slate'}>
                                  {patient.status}
                                </Badge>
                              </td>
                              <td className="py-3.5 pl-4 text-right">
                                <Button
                                  variant={isSelected ? 'soft' : 'secondary'}
                                  size="sm"
                                  onClick={() => setSelectedPatientId(patient.id)}
                                >
                                  {isSelected ? 'Selected' : 'Inspect'}
                                </Button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card List */}
                  <div className="space-y-3 md:hidden">
                    {filteredCaseload.map((patient) => (
                      <div
                        key={patient.id}
                        className="space-y-2.5 rounded-xl border border-slate-200/80 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{patient.name}</p>
                            <p className="text-xs text-slate-500">{patient.phase}</p>
                          </div>
                          <Badge tone={STATUS_BADGE_TONES[patient.status] || 'slate'}>
                            {patient.status}
                          </Badge>
                        </div>
                        <p className="text-xs font-medium text-slate-700">{patient.focus}</p>
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>Adherence: {patient.adherence}%</span>
                          <span>Review: {patient.nextReview}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardBody>
          </Card>
        </>
      )}

      <IntegrationBanner
        mode="ai"
        title="AI Clinical Progress Insights — Pending Integration"
        description="Automated caseload adherence pattern summaries, SOAP documentation drafting support, and risk-flagging helpers will appear here once the clinical AI service is integrated. No automated diagnostic or scoring outputs are active."
      />
    </div>
  )
}

export default TherapistDashboard
