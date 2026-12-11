import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Database,
  Dumbbell,
  Link2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { NotificationsCard } from '../../components/rehab/NotificationsCard'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { StatCard } from '../../components/ui/StatCard'
import { useAuth } from '../../context/AuthContext'
import { ROUTES, VERIFICATION_STATUS } from '../../lib/constants'
import { adminGetActivitySummary } from '../../services/patientManagementService'
import { profileService } from '../../services/profileService'

const VERIFICATION_FILTERS = [
  { value: 'All', label: 'All' },
  { value: VERIFICATION_STATUS.PENDING, label: 'pending' },
  { value: VERIFICATION_STATUS.VERIFIED, label: 'verified' },
  { value: VERIFICATION_STATUS.NEEDS_INFO, label: 'needs_info' },
  { value: VERIFICATION_STATUS.REJECTED, label: 'rejected' },
]

const STATUS_TONE = {
  [VERIFICATION_STATUS.PENDING]: 'amber',
  [VERIFICATION_STATUS.VERIFIED]: 'emerald',
  [VERIFICATION_STATUS.NEEDS_INFO]: 'blue',
  [VERIFICATION_STATUS.REJECTED]: 'rose',
}

const EMPTY_OVERVIEW = {
  profiles: [],
  therapistProfiles: [],
  therapists: [],
  appointments: [],
  appointmentCount: 0,
  counts: {
    totalUsers: 0,
    patients: 0,
    therapists: 0,
    admins: 0,
    pendingVerifications: 0,
    verifiedTherapists: 0,
    needsInfoTherapists: 0,
    rejectedTherapists: 0,
    appointments: 0,
  },
}

const EMPTY_ACTIVITY = {
  exercises: 0,
  publishedExercises: 0,
  patientTherapists: 0,
  activePatientTherapists: 0,
  exerciseAssignments: 0,
  completedAssignments: 0,
  exerciseSessions: 0,
  completedSessions: 0,
  appointments: 0,
}

function formatDateTime(dateString) {
  if (!dateString) return 'Unknown date'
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

export function AdminDashboard() {
  const { user, isConfigured } = useAuth()
  const [overview, setOverview] = useState(EMPTY_OVERVIEW)
  const [activity, setActivity] = useState(EMPTY_ACTIVITY)
  const [notifications, setNotifications] = useState([])
  const [statusFilter, setStatusFilter] = useState('All')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')
  const [updatingTherapistId, setUpdatingTherapistId] = useState(null)
  const [markingReadId, setMarkingReadId] = useState(null)

  const loadAdminData = useCallback(async () => {
    if (!isConfigured || !user?.id) {
      setOverview(EMPTY_OVERVIEW)
      setActivity(EMPTY_ACTIVITY)
      setNotifications([])
      return
    }

    setLoading(true)
    setError('')
    try {
      const [overviewData, activityData, adminNotifications] = await Promise.all([
        profileService.getAdminOverviewData(),
        adminGetActivitySummary(),
        profileService.getNotificationsForUser(user.id),
      ])
      setOverview(overviewData)
      setActivity(activityData)
      setNotifications(adminNotifications)
    } catch (err) {
      setError(err?.message || 'Unable to load platform overview data from Supabase.')
    } finally {
      setLoading(false)
    }
  }, [isConfigured, user?.id])

  useEffect(() => {
    loadAdminData()
  }, [loadAdminData])

  const counts = overview.counts
  const therapists = overview.therapists

  const filteredTherapists = useMemo(() => {
    if (statusFilter === 'All') return therapists
    return therapists.filter((item) => item.verification_status === statusFilter)
  }, [therapists, statusFilter])

  const roleDistribution = useMemo(() => {
    const total = counts.totalUsers || 0
    const pct = (value) => (total > 0 ? Math.round((value / total) * 100) : 0)
    return [
      {
        role: 'Patients',
        count: counts.patients,
        share: pct(counts.patients),
        barClass: 'bg-teal-600',
      },
      {
        role: 'Therapists',
        count: counts.therapists,
        share: pct(counts.therapists),
        barClass: 'bg-sky-600',
      },
      {
        role: 'Admins',
        count: counts.admins,
        share: pct(counts.admins),
        barClass: 'bg-amber-500',
      },
    ]
  }, [counts])

  const registeredClinics = useMemo(() => {
    const map = new Map()
    for (const therapist of therapists) {
      const clinicName = therapist.clinic_name?.trim() || 'Independent / Unassigned'
      const current = map.get(clinicName) || {
        name: clinicName,
        totalTherapists: 0,
        verifiedTherapists: 0,
      }
      current.totalTherapists += 1
      if (therapist.verification_status === VERIFICATION_STATUS.VERIFIED) {
        current.verifiedTherapists += 1
      }
      map.set(clinicName, current)
    }
    return Array.from(map.values())
  }, [therapists])

  async function handleUpdateVerification(therapist, nextStatus) {
    if (!therapist?.user_id || updatingTherapistId) return

    setUpdatingTherapistId(therapist.user_id)
    setActionError('')
    setActionSuccess('')
    try {
      await profileService.updateTherapistVerification({
        therapistUserId: therapist.user_id,
        status: nextStatus,
      })
      const [refreshedOverview, refreshedActivity] = await Promise.all([
        profileService.getAdminOverviewData(),
        adminGetActivitySummary(),
      ])
      setOverview(refreshedOverview)
      setActivity(refreshedActivity)
      setActionSuccess(
        `Updated ${therapist.full_name || 'therapist'} verification status to "${nextStatus}".`
      )
    } catch (err) {
      setActionError(
        err?.message || 'Unable to persist therapist verification update in Supabase.'
      )
    } finally {
      setUpdatingTherapistId(null)
    }
  }

  async function handleMarkAsRead(notificationId) {
    if (!notificationId || markingReadId) return
    setMarkingReadId(notificationId)
    setActionError('')
    try {
      const updated = await profileService.markNotificationAsRead(notificationId)
      setNotifications((prev) =>
        prev.map((item) => (item.id === notificationId ? { ...item, ...updated } : item))
      )
    } catch (err) {
      setActionError(err?.message || 'Unable to mark notification as read.')
    } finally {
      setMarkingReadId(null)
    }
  }

  const securityReadiness = [
    {
      label: 'Supabase Client & Environment Config',
      ready: isConfigured,
      detail: isConfigured
        ? 'VITE_SUPABASE_URL and anon key active'
        : 'Pending .env configuration',
    },
    {
      label: 'Supabase Auth & Authoritative Role Checks',
      ready: isConfigured,
      detail: 'ProtectedRoute & AuthContext enforce database profiles.role',
    },
    {
      label: 'Row-Level Security (RLS) & Trigger Guards',
      ready: isConfigured,
      detail: 'PostgreSQL RLS policies & privilege-escalation guards active',
    },
    {
      label: 'Therapist License Verification Gate',
      ready: true,
      detail: 'Admin RPC & therapist verification status enforcement active',
    },
  ]

  const platformActivityRows = [
    {
      label: 'Exercise Library',
      value: activity.exercises,
      detail: `${activity.publishedExercises} published`,
      icon: Dumbbell,
      to: ROUTES.ADMIN_CLINICS,
    },
    {
      label: 'Care Relationships',
      value: activity.patientTherapists,
      detail: `${activity.activePatientTherapists} active in patient_therapists`,
      icon: Link2,
      to: ROUTES.ADMIN_USERS,
    },
    {
      label: 'Exercise Assignments',
      value: activity.exerciseAssignments,
      detail: `${activity.completedAssignments} completed`,
      icon: ClipboardList,
      to: ROUTES.ADMIN_USERS,
    },
    {
      label: 'Logged Exercise Sessions',
      value: activity.exerciseSessions,
      detail: `${activity.completedSessions} completed sessions`,
      icon: Activity,
      to: ROUTES.ADMIN_CLINICS,
    },
    {
      label: 'Appointments',
      value: activity.appointments,
      detail: 'Telehealth & in-clinic visits',
      icon: CalendarClock,
      to: ROUTES.ADMIN_USERS,
    },
  ]

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Platform Governance & Admin Console"
        subtitle="Verify occupational therapist credentials, assign care relationships, govern the exercise library, and monitor platform activity."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={isConfigured ? 'emerald' : 'amber'}>
              Supabase Auth &amp; RLS: {isConfigured ? 'Active' : 'Pending .env'}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={loadAdminData}
              disabled={loading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Data
            </Button>
          </div>
        }
      />

      <IntegrationBanner
        mode="supabase"
        title={
          isConfigured
            ? 'Live Platform Governance — Supabase Auth & RLS Active'
            : 'Supabase Configuration Pending — Preview Mode'
        }
        description={
          isConfigured
            ? 'User counts, therapist license applications, Phase 3 exercise & assignment activity, appointments, and notifications below are loaded directly from Supabase.'
            : 'Connect your Supabase project in .env to manage live therapist verifications, patient-therapist assignments, and exercise library governance.'
        }
      />

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={loadAdminData}>
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{actionError}</span>
        </div>
      )}

      {actionSuccess && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Primary KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Registered Users"
          value={loading ? '...' : counts.totalUsers}
          helper={`${counts.patients} Patients • ${counts.therapists} Therapists • ${counts.admins} Admins`}
          icon={Users}
          accent="blue"
        />
        <StatCard
          label="Pending Verifications"
          value={loading ? '...' : counts.pendingVerifications}
          helper={`${counts.verifiedTherapists} verified OT${
            counts.verifiedTherapists === 1 ? '' : 's'
          } active`}
          icon={ShieldAlert}
          accent="amber"
          badge={
            <Badge tone={counts.pendingVerifications > 0 ? 'amber' : 'emerald'}>
              {counts.pendingVerifications > 0 ? 'Action Needed' : 'Queue Clear'}
            </Badge>
          }
        />
        <StatCard
          label="Active Care Relationships"
          value={loading ? '...' : activity.activePatientTherapists}
          helper={`${activity.exerciseAssignments} assignments • ${activity.exerciseSessions} sessions`}
          icon={Link2}
          accent="teal"
        />
        <StatCard
          label="Published Exercises"
          value={loading ? '...' : activity.publishedExercises}
          helper={`${activity.exercises} total in library • ${activity.appointments} appointments`}
          icon={Dumbbell}
          accent="emerald"
          badge={
            <Badge tone={isConfigured ? 'emerald' : 'amber'}>
              {isConfigured ? 'RLS Active' : 'Pending .env'}
            </Badge>
          }
        />
      </div>

      {/* Phase 3 Platform Activity Summary */}
      <Card>
        <CardHeader
          title="Phase 3 Clinical Activity Summary"
          subtitle="Live counts across exercises, patient-therapist relationships, assignments, sessions, and appointments"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Link to={ROUTES.ADMIN_USERS}>
                <Button variant="secondary" size="sm">
                  Assign Patients &amp; Therapists
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
              <Link to={ROUTES.ADMIN_CLINICS}>
                <Button variant="primary" size="sm">
                  Govern Exercise Library
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          }
        />
        <CardBody>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {platformActivityRows.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className="group rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 transition-colors hover:border-sky-300 hover:bg-sky-50/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600 group-hover:text-sky-800">
                      {item.label}
                    </span>
                    <Icon className="h-4 w-4 text-sky-600" />
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                    {loading ? '...' : item.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{item.detail}</p>
                </Link>
              )
            })}
          </div>
        </CardBody>
      </Card>

      {/* Therapist License Verification Queue */}
      <Card>
        <CardHeader
          title="Therapist License Verification Queue"
          subtitle="Review occupational therapist credentials and persist approval decisions in Supabase."
          action={
            <div className="flex flex-wrap gap-1.5">
              {VERIFICATION_FILTERS.map((filter) => {
                const active = statusFilter === filter.value
                return (
                  <button
                    key={filter.value}
                    type="button"
                    onClick={() => setStatusFilter(filter.value)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {filter.label}
                  </button>
                )
              })}
            </div>
          }
        />
        <CardBody>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              Loading therapist verification queue...
            </div>
          ) : filteredTherapists.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              {therapists.length === 0
                ? 'No therapist profiles have been registered yet.'
                : `No therapist applications in the "${statusFilter}" filter.`}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTherapists.map((item) => {
                const isUpdating = updatingTherapistId === item.user_id
                const currentStatus = item.verification_status || VERIFICATION_STATUS.PENDING
                return (
                  <div
                    key={item.user_id}
                    className="flex flex-col gap-4 rounded-xl border border-slate-200/80 p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {item.full_name || 'Unnamed Therapist'}
                        </p>
                        {item.qualification && (
                          <span className="text-xs font-medium text-slate-600">
                            ({item.qualification})
                          </span>
                        )}
                        <Badge tone={STATUS_TONE[currentStatus] || 'slate'}>
                          {currentStatus}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        {item.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3.5 w-3.5 text-slate-400" />
                            {item.email}
                          </span>
                        )}
                        {item.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5 text-slate-400" />
                            {item.phone}
                          </span>
                        )}
                        <span>
                          <strong className="text-slate-800">Experience:</strong>{' '}
                          {item.experience_years ?? 0} yr
                          {item.experience_years === 1 ? '' : 's'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span>
                          <strong className="text-slate-800">License #:</strong>{' '}
                          <span className="font-mono">
                            {item.license_number || 'Not provided'}
                          </span>
                        </span>
                        <span>
                          <strong className="text-slate-800">State:</strong>{' '}
                          {item.licensing_state || 'N/A'}
                        </span>
                        <span>
                          <strong className="text-slate-800">Specialty:</strong>{' '}
                          {item.specialization || 'Not specified'}
                        </span>
                        <span>
                          <strong className="text-slate-800">Clinic:</strong>{' '}
                          {item.clinic_name || 'Not specified'}
                        </span>
                      </div>

                      <p className="text-xs text-slate-400">
                        Registered {formatDateTime(item.created_at)}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {currentStatus !== VERIFICATION_STATUS.VERIFIED && (
                        <Button
                          variant="teal"
                          size="sm"
                          disabled={isUpdating}
                          onClick={() =>
                            handleUpdateVerification(item, VERIFICATION_STATUS.VERIFIED)
                          }
                        >
                          {isUpdating ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          ) : null}
                          Verify Therapist
                        </Button>
                      )}
                      {currentStatus !== VERIFICATION_STATUS.NEEDS_INFO && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isUpdating}
                          onClick={() =>
                            handleUpdateVerification(item, VERIFICATION_STATUS.NEEDS_INFO)
                          }
                        >
                          Needs Info
                        </Button>
                      )}
                      {currentStatus !== VERIFICATION_STATUS.REJECTED && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isUpdating}
                          className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                          onClick={() =>
                            handleUpdateVerification(item, VERIFICATION_STATUS.REJECTED)
                          }
                        >
                          Reject
                        </Button>
                      )}
                      {currentStatus !== VERIFICATION_STATUS.PENDING && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isUpdating}
                          onClick={() =>
                            handleUpdateVerification(item, VERIFICATION_STATUS.PENDING)
                          }
                        >
                          Reset Pending
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* User Role Distribution & Registered Clinic Network */}
        <Card className="lg:col-span-7">
          <CardHeader
            title="User Role Distribution & Clinic Coverage"
            subtitle="Live counts from Supabase profiles and registered therapist clinics"
          />
          <CardBody className="space-y-6">
            <div className="space-y-3">
              {roleDistribution.map((row) => (
                <div key={row.role} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{row.role}</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {row.count} ({row.share}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                      style={{ width: `${row.share}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-100 pt-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Registered Partner Clinics
              </p>
              {registeredClinics.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                  Clinic coverage will populate automatically as therapists register with their
                  practice name.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {registeredClinics.map((clinic) => (
                    <div
                      key={clinic.name}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-4 py-3"
                    >
                      <div className="flex items-center gap-2.5">
                        <Building2 className="h-4 w-4 text-sky-600" />
                        <p className="text-sm font-semibold text-slate-900">{clinic.name}</p>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-600">
                        <span>{clinic.totalTherapists} Registered OT(s)</span>
                        <Badge tone={clinic.verifiedTherapists > 0 ? 'emerald' : 'amber'}>
                          {clinic.verifiedTherapists} Verified
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardBody>
        </Card>

        {/* Right column: Admin Notifications + Security Readiness */}
        <div className="space-y-6 lg:col-span-5">
          <NotificationsCard
            notifications={notifications}
            loading={loading}
            onMarkAsRead={handleMarkAsRead}
            markingReadId={markingReadId}
            onRefresh={isConfigured ? loadAdminData : undefined}
            title="Admin Notifications"
            subtitle="Platform alerts and verification audit events"
            emptyMessage="No admin notifications"
          />

          <Card>
            <CardHeader
              title="Supabase & Security Readiness"
              subtitle="Backend integration and governance checklist"
              action={<Lock className="h-4 w-4 text-slate-400" />}
            />
            <CardBody className="space-y-3">
              {securityReadiness.map((check) => (
                <div
                  key={check.label}
                  className="flex items-start gap-3 rounded-xl border border-slate-200/80 p-3.5"
                >
                  {check.ready ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{check.label}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{check.detail}</p>
                  </div>
                </div>
              ))}

              <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
                <div className="flex items-center gap-2 font-semibold text-slate-800">
                  <Database className="h-3.5 w-3.5 text-sky-600" />
                  Zero Hardcoded Credentials
                </div>
                <p className="mt-1 leading-relaxed">
                  All runtime keys rely strictly on <code className="font-mono">VITE_SUPABASE_URL</code>{' '}
                  and <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>.
                </p>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <IntegrationBanner
        mode="ai"
        title="AI Governance & Audit Monitoring — Pending Integration"
        description="Model usage audit trails, prompt safety guardrails, and clinical AI enablement toggles will be managed from this console once the AI backend service is connected."
      />
    </div>
  )
}

export default AdminDashboard
