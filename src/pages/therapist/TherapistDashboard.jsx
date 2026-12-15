import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Edit3,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Stethoscope,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { AppointmentsCard } from '../../components/rehab/AppointmentsCard'
import { NotificationsCard } from '../../components/rehab/NotificationsCard'
import { AlertBanner } from '../../components/ui/AlertBanner'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { InputField } from '../../components/ui/InputField'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { StatCard } from '../../components/ui/StatCard'
import { useAuth } from '../../context/AuthContext'
import {
  ROLES,
  ROUTES,
  THERAPIST_SPECIALTIES,
  VERIFICATION_STATUS,
} from '../../lib/constants'
import { formatDate } from '../../lib/formatters'
import {
  getAssignedPatientsForTherapist,
  getAssignmentsForTherapist,
  updateAppointment,
} from '../../services/patientManagementService'
import { profileService } from '../../services/profileService'

const VERIFICATION_META = {
  [VERIFICATION_STATUS.VERIFIED]: {
    label: 'Verified Clinician',
    tone: 'emerald',
    bannerClass: 'border-emerald-200 bg-emerald-50/70 text-emerald-950',
    title: 'OT License Verified',
    description:
      'Your credentials are approved. Full clinical appointments, assigned patient caseload, and exercise prescriptions are active.',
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

const ASSIGNMENT_STATUS_TONES = {
  Assigned: 'blue',
  'In Progress': 'teal',
  Completed: 'emerald',
  Missed: 'amber',
  Cancelled: 'slate',
}

function isSameLocalDay(dateString, referenceDate = new Date()) {
  if (!dateString) return false
  const dt = new Date(dateString)
  if (Number.isNaN(dt.getTime())) return false
  return (
    dt.getFullYear() === referenceDate.getFullYear() &&
    dt.getMonth() === referenceDate.getMonth() &&
    dt.getDate() === referenceDate.getDate()
  )
}

export function TherapistDashboard() {
  const navigate = useNavigate()
  const {
    user,
    profile,
    roleProfile,
    role,
    verificationStatus,
    profileError,
    profileLoading,
    refreshProfile,
    isConfigured,
  } = useAuth()
  const outletContext = useOutletContext()

  const [localSearchQuery, setLocalSearchQuery] = useState('')
  const searchQuery = outletContext?.caseloadQuery ?? localSearchQuery
  const setSearchQuery = outletContext?.setCaseloadQuery ?? setLocalSearchQuery

  const [assignedPatients, setAssignedPatients] = useState([])
  const [assignments, setAssignments] = useState([])
  const [appointments, setAppointments] = useState([])
  const [notifications, setNotifications] = useState([])
  const [dataLoading, setDataLoading] = useState(false)
  const [fetchError, setFetchError] = useState('')
  const [markingReadId, setMarkingReadId] = useState(null)
  const [notifActionLoading, setNotifActionLoading] = useState(false)
  const [notificationError, setNotificationError] = useState('')
  const [updatingAppointmentId, setUpdatingAppointmentId] = useState(null)
  const [appointmentError, setAppointmentError] = useState('')

  // Clinician profile & credential editing state
  const [editingProfile, setEditingProfile] = useState(false)
  const [profileForm, setProfileForm] = useState({
    full_name: '',
    phone: '',
    qualification: '',
    specialization: THERAPIST_SPECIALTIES[0],
    experience_years: '0',
    license_number: '',
    licensing_state: '',
    clinic_name: '',
  })
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileSaveError, setProfileSaveError] = useState('')
  const [profileSaveSuccess, setProfileSaveSuccess] = useState('')

  const resolvedStatus = verificationStatus || VERIFICATION_STATUS.PENDING
  const isVerified =
    !isConfigured || (!profileError && resolvedStatus === VERIFICATION_STATUS.VERIFIED)
  const verificationMeta =
    VERIFICATION_META[resolvedStatus] || VERIFICATION_META[VERIFICATION_STATUS.PENDING]

  const therapistName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Occupational Therapist'

  const loadDashboardData = useCallback(async () => {
    if (!isConfigured || !user?.id) {
      setAssignedPatients([])
      setAssignments([])
      setAppointments([])
      setNotifications([])
      return
    }

    setDataLoading(true)
    setFetchError('')
    try {
      const notifPromise = profileService.getNotificationsForUser(user.id)

      if (!isVerified) {
        const notifs = await notifPromise
        setNotifications(notifs)
        setAssignedPatients([])
        setAssignments([])
        setAppointments([])
        return
      }

      const [patientsData, assignmentsData, apptsData, notifsData] = await Promise.all([
        getAssignedPatientsForTherapist(user.id),
        getAssignmentsForTherapist(user.id),
        profileService.getAppointmentsForUser({ userId: user.id, role: role || ROLES.THERAPIST }),
        notifPromise,
      ])

      setAssignedPatients(patientsData)
      setAssignments(assignmentsData)
      setAppointments(apptsData)
      setNotifications(notifsData)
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

  useEffect(() => {
    if (editingProfile) return
    setProfileForm({
      full_name: profile?.full_name || '',
      phone: profile?.phone || '',
      qualification: roleProfile?.qualification || '',
      specialization: roleProfile?.specialization || THERAPIST_SPECIALTIES[0],
      experience_years:
        roleProfile?.experience_years !== undefined && roleProfile?.experience_years !== null
          ? String(roleProfile.experience_years)
          : '0',
      license_number: roleProfile?.license_number || '',
      licensing_state: roleProfile?.licensing_state || '',
      clinic_name: roleProfile?.clinic_name || '',
    })
  }, [profile, roleProfile, editingProfile])

  const specialtyOptions = useMemo(() => {
    const base = [...THERAPIST_SPECIALTIES]
    if (profileForm.specialization && !base.includes(profileForm.specialization)) {
      return [profileForm.specialization, ...base]
    }
    return base
  }, [profileForm.specialization])

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return assignedPatients
    return assignedPatients.filter((patient) => {
      const haystack = [
        patient.full_name,
        patient.email,
        patient.rehab_focus,
        patient.referring_clinic,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [assignedPatients, searchQuery])

  const kpis = useMemo(() => {
    const activeAssignments = assignments.filter(
      (item) => item.status === 'Assigned' || item.status === 'In Progress'
    ).length
    const completedExercises = assignments.filter(
      (item) => item.status === 'Completed'
    ).length
    const missedAssignments = assignments.filter((item) => item.status === 'Missed').length
    const nonCancelledAssignments = assignments.filter((item) => item.status !== 'Cancelled')
    const adherenceRate =
      nonCancelledAssignments.length > 0
        ? Math.round((completedExercises / nonCancelledAssignments.length) * 100)
        : 0
    const todayAppointments = appointments.filter(
      (item) =>
        (item.status === 'scheduled' || item.status === 'rescheduled') &&
        isSameLocalDay(item.appointment_date)
    ).length
    const activeAppointments = appointments.filter(
      (item) => item.status === 'scheduled' || item.status === 'rescheduled'
    )
    const telehealthCount = activeAppointments.filter(
      (item) => item.session_mode === 'telehealth'
    ).length
    const inClinicCount = activeAppointments.length - telehealthCount
    const pendingReviews = assignments.filter(
      (item) => item.status === 'In Progress' || item.status === 'Missed'
    ).length

    return {
      assignedPatientsCount: assignedPatients.length,
      activeAssignments,
      completedExercises,
      missedAssignments,
      adherenceRate,
      todayAppointments,
      activeAppointmentsCount: activeAppointments.length,
      telehealthCount,
      inClinicCount,
      pendingReviews,
    }
  }, [assignedPatients.length, assignments, appointments])

  const recentAssignments = useMemo(() => assignments.slice(0, 8), [assignments])
  const unreadNotifCount = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications]
  )
  const readNotifCount = notifications.length - unreadNotifCount

  async function handleSaveClinicianProfile(event) {
    event.preventDefault()
    if (!user?.id || savingProfile) return

    setProfileSaveError('')
    setProfileSaveSuccess('')

    const fullName = profileForm.full_name.trim()
    const phone = profileForm.phone.trim()
    const qualification = profileForm.qualification.trim()
    const specialization = profileForm.specialization.trim()
    const licenseNumber = profileForm.license_number.trim()
    const expStr = String(profileForm.experience_years ?? '').trim()

    if (!fullName) {
      setProfileSaveError('Full name is required.')
      return
    }
    if (phone) {
      const digits = phone.replace(/\D/g, '')
      if (digits.length < 7 || digits.length > 15) {
        setProfileSaveError('Phone number must contain between 7 and 15 digits.')
        return
      }
    }
    if (!qualification) {
      setProfileSaveError('Clinical qualification is required.')
      return
    }
    if (!specialization) {
      setProfileSaveError('Clinical specialization is required.')
      return
    }
    if (!/^\d+$/.test(expStr)) {
      setProfileSaveError('Clinical experience years must be a whole number between 0 and 70.')
      return
    }
    const expNum = Number(expStr)
    if (!Number.isInteger(expNum) || expNum < 0 || expNum > 70) {
      setProfileSaveError('Clinical experience years must be between 0 and 70.')
      return
    }
    if (!licenseNumber) {
      setProfileSaveError('OT license number is required.')
      return
    }

    setSavingProfile(true)
    try {
      await Promise.all([
        profileService.updateMyProfile(user.id, {
          full_name: fullName,
          phone: phone || null,
        }),
        profileService.updateMyTherapistProfile(user.id, {
          qualification,
          specialization,
          experience_years: expNum,
          license_number: licenseNumber,
          licensing_state: profileForm.licensing_state,
          clinic_name: profileForm.clinic_name,
        }),
      ])
      await refreshProfile(user.id)
      setEditingProfile(false)
      setProfileSaveSuccess(
        resolvedStatus === VERIFICATION_STATUS.NEEDS_INFO ||
          resolvedStatus === VERIFICATION_STATUS.PENDING
          ? 'Updated clinician credentials saved. Administrators review updated submissions during verification.'
          : 'Clinician profile and credentials updated.'
      )
    } catch (err) {
      setProfileSaveError(err?.message || 'Unable to update clinician profile.')
    } finally {
      setSavingProfile(false)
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
    if (!user?.id || notifActionLoading || unreadNotifCount === 0) return
    setNotifActionLoading(true)
    setNotificationError('')
    try {
      await profileService.markAllNotificationsAsRead(user.id)
      setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })))
    } catch (err) {
      setNotificationError(err?.message || 'Unable to mark all notifications as read.')
    } finally {
      setNotifActionLoading(false)
    }
  }

  async function handleClearReadNotifications() {
    if (!user?.id || notifActionLoading || readNotifCount === 0) return
    setNotifActionLoading(true)
    setNotificationError('')
    try {
      await profileService.deleteReadNotifications(user.id)
      setNotifications((prev) => prev.filter((item) => !item.is_read))
    } catch (err) {
      setNotificationError(err?.message || 'Unable to clear read notifications.')
    } finally {
      setNotifActionLoading(false)
    }
  }

  async function handleUpdateAppointmentStatus(appointmentId, nextStatus) {
    if (!appointmentId || updatingAppointmentId) return
    setUpdatingAppointmentId(appointmentId)
    setAppointmentError('')
    try {
      const updated = await updateAppointment(appointmentId, { status: nextStatus })
      setAppointments((prev) =>
        prev.map((item) => (item.id === appointmentId ? { ...item, ...updated } : item))
      )
    } catch (err) {
      setAppointmentError(err?.message || 'Unable to update appointment status.')
    } finally {
      setUpdatingAppointmentId(null)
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
            {isVerified && isConfigured && (
              <>
                <Link to={ROUTES.THERAPIST_PLANS}>
                  <Button variant="primary" size="md">
                    <Plus className="h-4 w-4" />
                    Assign Exercise
                  </Button>
                </Link>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={loadDashboardData}
                  disabled={dataLoading}
                >
                  <RefreshCw className={`h-4 w-4 ${dataLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
              </>
            )}
          </div>
        }
      />

      {!isConfigured && (
        <IntegrationBanner
          mode="supabase"
          title="Supabase Configuration Pending — Preview Mode"
          description="Connect VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to load your verified therapist caseload, exercise assignments, appointments, and notifications."
        />
      )}

      {isConfigured && profileError && (
        <AlertBanner
          variant="warning"
          message={`Unable to verify your clinician profile details (${profileError}). Caseload access is paused until your profile reloads.`}
          onRetry={() => refreshProfile(user?.id)}
          retryLabel="Retry Profile Load"
          retrying={profileLoading}
        />
      )}

      {/* Clinical Verification Status Gate Banner */}
      {isConfigured && !profileError && !isVerified && (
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
        <AlertBanner variant="error" message={fetchError} onRetry={loadDashboardData} />
      )}

      {/* Clinician Credential Summary & Notifications (Always Accessible) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader
            title="Clinician Profile & License Status"
            subtitle="Update your OT credentials, license details, and clinic information"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={verificationMeta.tone}>
                  <Stethoscope className="h-3 w-3" />
                  {resolvedStatus}
                </Badge>
                {isConfigured && user?.id && (
                  <Button
                    variant={editingProfile ? 'ghost' : 'secondary'}
                    size="sm"
                    onClick={() => {
                      setEditingProfile((prev) => !prev)
                      setProfileSaveError('')
                      setProfileSaveSuccess('')
                    }}
                  >
                    {editingProfile ? (
                      <>
                        <X className="h-3.5 w-3.5" />
                        Cancel
                      </>
                    ) : (
                      <>
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit Credentials
                      </>
                    )}
                  </Button>
                )}
              </div>
            }
          />
          <CardBody className="space-y-4">
            {profileSaveSuccess && (
              <AlertBanner
                variant="success"
                compact
                message={profileSaveSuccess}
                onDismiss={() => setProfileSaveSuccess('')}
              />
            )}
            {profileSaveError && (
              <AlertBanner
                variant="error"
                compact
                message={profileSaveError}
                onDismiss={() => setProfileSaveError('')}
              />
            )}

            {editingProfile ? (
              <form onSubmit={handleSaveClinicianProfile} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <InputField
                    id="therapist-edit-name"
                    label="Full Name *"
                    value={profileForm.full_name}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, full_name: e.target.value }))
                    }
                    required
                  />
                  <InputField
                    id="therapist-edit-phone"
                    type="tel"
                    label="Phone Number"
                    placeholder="e.g. +1 555 234 5678"
                    value={profileForm.phone}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, phone: e.target.value }))
                    }
                  />
                  <InputField
                    id="therapist-edit-qualification"
                    label="Qualification *"
                    placeholder="e.g. MOT, OTR/L"
                    value={profileForm.qualification}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, qualification: e.target.value }))
                    }
                    required
                  />
                  <InputField
                    id="therapist-edit-experience"
                    type="number"
                    min={0}
                    max={70}
                    step={1}
                    label="Clinical Experience (Years) *"
                    value={profileForm.experience_years}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, experience_years: e.target.value }))
                    }
                    required
                  />
                  <InputField
                    id="therapist-edit-specialization"
                    as="select"
                    label="Clinical Specialization *"
                    value={profileForm.specialization}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, specialization: e.target.value }))
                    }
                    options={specialtyOptions}
                  />
                  <InputField
                    id="therapist-edit-license"
                    label="OT License Number *"
                    value={profileForm.license_number}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, license_number: e.target.value }))
                    }
                    required
                  />
                  <InputField
                    id="therapist-edit-state"
                    label="Licensing State / Region"
                    placeholder="e.g. CA, NY"
                    value={profileForm.licensing_state}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, licensing_state: e.target.value }))
                    }
                  />
                  <InputField
                    id="therapist-edit-clinic"
                    label="Clinic / Practice Name"
                    placeholder="Independent or Hospital Name"
                    value={profileForm.clinic_name}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, clinic_name: e.target.value }))
                    }
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <p className="text-[11px] text-slate-500">
                    License verification status is managed solely by platform administrators.
                  </p>
                  <Button type="submit" variant="primary" size="sm" disabled={savingProfile}>
                    {savingProfile ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    {savingProfile ? 'Saving...' : 'Save Credentials'}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Clinician Name
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{therapistName}</p>
                  {profile?.email && (
                    <p className="mt-0.5 text-xs text-slate-500">{profile.email}</p>
                  )}
                  {profile?.phone && (
                    <p className="mt-0.5 text-xs text-slate-500">{profile.phone}</p>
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
            )}
          </CardBody>
        </Card>

        <div className="space-y-3 lg:col-span-5">
          <NotificationsCard
            notifications={notifications}
            loading={dataLoading}
            error={notificationError}
            onRetry={isConfigured ? loadDashboardData : undefined}
            onMarkAsRead={handleMarkAsRead}
            markingReadId={markingReadId}
            onRefresh={isConfigured ? loadDashboardData : undefined}
            title="Clinician Notifications"
            subtitle="Credential updates and care alerts"
            emptyMessage="No notifications yet"
          />
          {notifications.length > 0 && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {unreadNotifCount > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleMarkAllRead}
                  disabled={notifActionLoading}
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark All Read ({unreadNotifCount})
                </Button>
              )}
              {readNotifCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleClearReadNotifications}
                  disabled={notifActionLoading}
                  className="text-slate-600 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear Read ({readNotifCount})
                </Button>
              )}
            </div>
          )}
        </div>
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
              appointment, exercise assignment, and patient profile access until an Admin sets your
              therapist profile to <code className="font-mono font-semibold">verified</code>.
            </p>
          </CardBody>
        </Card>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Assigned Patients"
              value={dataLoading ? '...' : kpis.assignedPatientsCount}
              helper="Active care relationships"
              icon={Users}
              accent="blue"
            />
            <StatCard
              label="Active Assignments"
              value={dataLoading ? '...' : kpis.activeAssignments}
              helper="Assigned or in progress"
              icon={ClipboardList}
              accent="teal"
            />
            <StatCard
              label="Completed Exercises"
              value={dataLoading ? '...' : kpis.completedExercises}
              helper="Completed prescribed tasks"
              icon={CheckCircle2}
              accent="emerald"
            />
            <StatCard
              label="Today's Appointments"
              value={dataLoading ? '...' : kpis.todayAppointments}
              helper={`${kpis.pendingReviews} assignment${
                kpis.pendingReviews === 1 ? '' : 's'
              } pending review`}
              icon={CalendarClock}
              accent="amber"
            />
          </div>

          {/* Assigned Patients Quick List & Appointments */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader
                title="Assigned Patients"
                subtitle="Active patients assigned to your clinical caseload via Supabase"
                action={
                  <Link to={ROUTES.THERAPIST_PATIENTS}>
                    <Button variant="secondary" size="sm">
                      View All Patients
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                }
              />
              <CardBody className="space-y-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter assigned patients by name or rehab focus..."
                    aria-label="Filter assigned patients"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>

                {dataLoading ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                    Loading assigned patients...
                  </div>
                ) : filteredPatients.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center">
                    <Users className="mx-auto h-6 w-6 text-slate-300" />
                    <p className="mt-2 text-sm font-medium text-slate-700">
                      {assignedPatients.length === 0
                        ? 'No patients assigned yet'
                        : 'No patients match your search'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {assignedPatients.length === 0
                        ? 'An administrator can assign registered patients to your caseload from the Admin Console.'
                        : 'Try clearing the caseload search filter.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredPatients.slice(0, 6).map((patient) => (
                      <Link
                        key={patient.id}
                        to={`/therapist/patients/${patient.patient_id}`}
                        className="flex flex-col gap-2 rounded-xl border border-slate-200/80 p-3.5 transition-colors hover:border-sky-300 hover:bg-sky-50/40 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-900">
                              {patient.full_name}
                            </p>
                            <Badge tone="teal">{patient.status}</Badge>
                          </div>
                          <p className="text-xs text-slate-600">
                            {patient.rehab_focus || 'Rehabilitation focus not specified'}
                          </p>
                          {patient.email && (
                            <p className="text-[11px] text-slate-400">{patient.email}</p>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-2 text-xs font-semibold text-sky-700">
                          <span>Open Chart</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>

            <div className="lg:col-span-5">
              <AppointmentsCard
                appointments={appointments}
                loading={dataLoading}
                error={appointmentError}
                onRetry={isConfigured ? loadDashboardData : undefined}
                role={ROLES.THERAPIST}
                onRefresh={isConfigured ? loadDashboardData : undefined}
                onUpdateStatus={handleUpdateAppointmentStatus}
                onReschedule={(appt) =>
                  navigate(`${ROUTES.THERAPIST_SCHEDULE}?appointmentId=${appt.id}`)
                }
                updatingId={updatingAppointmentId}
                title="Scheduled Appointments"
                subtitle="Telehealth and in-clinic visits with assigned patients"
                emptyMessage="No appointments scheduled yet."
                action={
                  <Link to={ROUTES.THERAPIST_SCHEDULE}>
                    <Button variant="secondary" size="sm">
                      Schedule
                    </Button>
                  </Link>
                }
              />
            </div>
          </div>

          {/* Recent Assignments & Completions */}
          <Card>
            <CardHeader
              title="Recent Exercise Assignments & Completions"
              subtitle="Live prescribed exercise status and patient completion progress"
              action={
                <Link to={ROUTES.THERAPIST_PLANS}>
                  <Button variant="secondary" size="sm">
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    Manage Care Plans
                  </Button>
                </Link>
              }
            />
            <CardBody>
              {dataLoading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                  Loading recent assignments...
                </div>
              ) : recentAssignments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center">
                  <ClipboardList className="mx-auto h-6 w-6 text-slate-300" />
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    No exercise assignments created yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Browse the 7-category Exercise Library in Care Plans to prescribe exercises to
                    your assigned patients.
                  </p>
                  <Link to={ROUTES.THERAPIST_PLANS} className="mt-4 inline-block">
                    <Button variant="primary" size="sm">
                      Open Exercise Library
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 pr-4">Patient</th>
                        <th className="py-3 px-4">Exercise</th>
                        <th className="py-3 px-4">Target</th>
                        <th className="py-3 px-4">Scheduled</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 pl-4 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recentAssignments.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="py-3 pr-4 font-semibold text-slate-900">
                            <Link
                              to={`/therapist/patients/${item.patient_id}`}
                              className="hover:text-sky-700 hover:underline"
                            >
                              {item.patient_name || 'Assigned Patient'}
                            </Link>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-800">
                              {item.exercise?.title || 'Rehab Exercise'}
                            </p>
                            {item.exercise?.category && (
                              <p className="text-xs text-slate-500">{item.exercise.category}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                            {item.target_repetitions} reps • {item.target_duration} min
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {formatDate(item.scheduled_date, 'Date TBD')}
                          </td>
                          <td className="py-3 px-4">
                            <Badge tone={ASSIGNMENT_STATUS_TONES[item.status] || 'slate'}>
                              {item.status}
                            </Badge>
                          </td>
                          <td className="py-3 pl-4 text-right">
                            <Link to={`/therapist/patients/${item.patient_id}`}>
                              <Button variant="secondary" size="sm">
                                Review
                              </Button>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>
          {/* Live Clinical Caseload & Adherence Insights */}
          <Card>
            <CardHeader
              title="Clinical Caseload & Adherence Insights"
              subtitle="Live adherence summary computed from your assigned patients, prescribed tasks, and visits"
              action={
                <Badge tone="teal">
                  <Activity className="h-3 w-3" />
                  Live Caseload Metrics
                </Badge>
              }
            />
            <CardBody className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Prescribed Task Completion
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold text-teal-700 tabular-nums">
                    {dataLoading ? '...' : `${kpis.adherenceRate}%`}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {kpis.completedExercises} completed across non-cancelled assignments
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Follow-Up Attention
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold text-amber-700 tabular-nums">
                    {dataLoading ? '...' : kpis.missedAssignments}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Missed tasks requiring clinical check-in ({kpis.pendingReviews} total in
                    review)
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Active Visit Mix
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold text-sky-700 tabular-nums">
                    {dataLoading ? '...' : kpis.activeAppointmentsCount}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {kpis.telehealthCount} telehealth &bull; {kpis.inClinicCount} in-clinic
                  </p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-slate-500">
                Patient-facing guided coaching in the exercise library provides safety red-flag
                reminders only; all clinical evaluations, care-plan changes, and progression
                decisions remain solely with the licensed occupational therapist.
              </p>
            </CardBody>
          </Card>
        </>
      )}
    </div>
  )
}

export default TherapistDashboard
