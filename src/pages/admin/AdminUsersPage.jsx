import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  CalendarClock,
  Link2,
  Loader2,
  Lock,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCog,
  UserPlus,
  Users,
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
import {
  PATIENT_THERAPIST_STATUSES,
  ROLES,
  ROUTES,
  VERIFICATION_STATUS,
} from '../../lib/constants'
import { formatDate, formatDateTime } from '../../lib/formatters'
import { requireSupabase } from '../../lib/supabase'
import {
  adminAssignPatientTherapist,
  adminDeleteAppointment,
  adminDeletePatientTherapist,
  adminGetPlatformAssignments,
  adminUpdatePatientTherapistStatus,
  createAppointment,
  updateAppointment,
} from '../../services/patientManagementService'
import { profileService } from '../../services/profileService'

const VERIFICATION_TONES = {
  [VERIFICATION_STATUS.VERIFIED]: 'emerald',
  [VERIFICATION_STATUS.PENDING]: 'amber',
  [VERIFICATION_STATUS.NEEDS_INFO]: 'blue',
  [VERIFICATION_STATUS.REJECTED]: 'rose',
}

const RELATION_TONES = {
  active: 'emerald',
  paused: 'amber',
  completed: 'slate',
}

const ROLE_BADGE_META = {
  [ROLES.PATIENT]: { label: 'Patient', tone: 'teal' },
  [ROLES.THERAPIST]: { label: 'Therapist', tone: 'blue' },
  [ROLES.ADMIN]: { label: 'Admin', tone: 'amber' },
}

const ROLE_IMPACT_DESCRIPTIONS = {
  [ROLES.PATIENT]:
    'Grants Patient Portal access and provisions a patient_profiles record if one does not already exist.',
  [ROLES.THERAPIST]:
    'Grants Therapist Portal access and ensures a therapist_profiles record exists with status "pending" (admin verification is still required before caseload access unlocks).',
  [ROLES.ADMIN]:
    'Grants full platform administrator governance access, including verification, assignments, and role management.',
}

const APPOINTMENT_STATUS_FILTERS = ['All', 'scheduled', 'rescheduled', 'completed', 'cancelled']

function toDateTimeLocalInput(dateInput) {
  if (!dateInput) return ''
  const dt = new Date(dateInput)
  if (Number.isNaN(dt.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(
    dt.getHours()
  )}:${pad(dt.getMinutes())}`
}

function parseDateTimeInputSafe(value) {
  if (!value) return null
  const dt = new Date(value)
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString()
}

export function AdminUsersPage() {
  const { user, isConfigured } = useAuth()
  const { hash } = useLocation()

  const [data, setData] = useState({
    assignments: [],
    patients: [],
    therapists: [],
    verifiedTherapists: [],
    admins: [],
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Assignment creator form
  const [selectedPatientId, setSelectedPatientId] = useState('')
  const [selectedTherapistId, setSelectedTherapistId] = useState('')
  const [initialStatus, setInitialStatus] = useState('active')
  const [assigning, setAssigning] = useState(false)
  const [assignError, setAssignError] = useState('')
  const [assignSuccess, setAssignSuccess] = useState('')

  // Relationships filters & status update
  const [relStatusFilter, setRelStatusFilter] = useState('All')
  const [relSearch, setRelSearch] = useState('')
  const [updatingRelId, setUpdatingRelId] = useState(null)
  const [deletingRelId, setDeletingRelId] = useState(null)
  const [pendingDeleteRel, setPendingDeleteRel] = useState(null)
  const [relError, setRelError] = useState('')
  const [relSuccess, setRelSuccess] = useState('')

  // Platform appointments overview & management
  const [appointments, setAppointments] = useState([])
  const [apptStatusFilter, setApptStatusFilter] = useState('All')
  const [apptModeFilter, setApptModeFilter] = useState('All')
  const [apptSearch, setApptSearch] = useState('')
  const [updatingApptId, setUpdatingApptId] = useState(null)
  const [apptError, setApptError] = useState('')
  const [apptSuccess, setApptSuccess] = useState('')
  const [showCreateAppt, setShowCreateAppt] = useState(false)
  const [creatingAppt, setCreatingAppt] = useState(false)
  const [createApptForm, setCreateApptForm] = useState({
    patient_id: '',
    therapist_id: '',
    appointment_date: '',
    session_mode: 'telehealth',
    notes: '',
  })
  const [rescheduleTarget, setRescheduleTarget] = useState(null)
  const [rescheduleForm, setRescheduleForm] = useState({
    appointment_date: '',
    session_mode: 'telehealth',
    notes: '',
  })
  const [savingReschedule, setSavingReschedule] = useState(false)
  const [deleteApptId, setDeleteApptId] = useState('')
  const [pendingDeleteAppt, setPendingDeleteAppt] = useState(null)
  const [deletingApptId, setDeletingApptId] = useState(null)

  // Users directory filters & role management
  const [userRoleTab, setUserRoleTab] = useState('all')
  const [userSearch, setUserSearch] = useState('')
  const [roleDrafts, setRoleDrafts] = useState({})
  const [pendingRoleChange, setPendingRoleChange] = useState(null)
  const [updatingRoleId, setUpdatingRoleId] = useState(null)
  const [roleError, setRoleError] = useState('')
  const [roleSuccess, setRoleSuccess] = useState('')

  const loadData = useCallback(async () => {
    if (!isConfigured || !user?.id) {
      setData({
        assignments: [],
        patients: [],
        therapists: [],
        verifiedTherapists: [],
        admins: [],
      })
      setAppointments([])
      setRoleDrafts({})
      return
    }

    setLoading(true)
    setError('')
    try {
      const [result, appointmentRows] = await Promise.all([
        adminGetPlatformAssignments(),
        profileService.getAppointmentsForUser({ userId: user.id, role: ROLES.ADMIN }),
      ])

      const patientProfileMap = new Map()
      const patientIds = (result.patients ?? []).map((p) => p.id).filter(Boolean)
      if (patientIds.length > 0) {
        try {
          const client = requireSupabase()
          const { data: ppRows, error: ppError } = await client
            .from('patient_profiles')
            .select('user_id, date_of_birth, rehab_focus, referring_clinic')
            .in('user_id', patientIds)
          if (!ppError && ppRows) {
            for (const row of ppRows) {
              patientProfileMap.set(row.user_id, row)
            }
          }
        } catch {
          // Keep base patient directory intact if patient_profiles enrichment fails.
        }
      }

      const enrichedPatients = (result.patients ?? []).map((p) => ({
        ...p,
        patient_profile: patientProfileMap.get(p.id) ?? null,
      }))

      const normalized = {
        assignments: result.assignments ?? [],
        patients: enrichedPatients,
        therapists: result.therapists ?? [],
        verifiedTherapists: result.verifiedTherapists ?? [],
        admins: result.admins ?? [],
      }
      setData(normalized)
      setAppointments(appointmentRows ?? [])

      const nextDrafts = {}
      for (const item of normalized.patients) nextDrafts[item.id] = ROLES.PATIENT
      for (const item of normalized.therapists) nextDrafts[item.id] = ROLES.THERAPIST
      for (const item of normalized.admins) nextDrafts[item.id] = ROLES.ADMIN
      setRoleDrafts(nextDrafts)

      const defaultPatientId = normalized.patients[0]?.id || ''
      const defaultTherapistId = normalized.verifiedTherapists[0]?.id || ''

      setSelectedPatientId((prev) =>
        prev && normalized.patients.some((p) => p.id === prev) ? prev : defaultPatientId
      )
      setSelectedTherapistId((prev) =>
        prev && normalized.verifiedTherapists.some((t) => t.id === prev) ? prev : defaultTherapistId
      )
      setCreateApptForm((prev) => ({
        ...prev,
        patient_id:
          prev.patient_id && normalized.patients.some((p) => p.id === prev.patient_id)
            ? prev.patient_id
            : defaultPatientId,
        therapist_id:
          prev.therapist_id &&
          normalized.verifiedTherapists.some((t) => t.id === prev.therapist_id)
            ? prev.therapist_id
            : defaultTherapistId,
      }))
      setDeleteApptId((prev) =>
        prev && (appointmentRows ?? []).some((a) => a.id === prev)
          ? prev
          : appointmentRows?.[0]?.id || ''
      )
    } catch (err) {
      setError(err?.message || 'Unable to load platform users and care relationships.')
    } finally {
      setLoading(false)
    }
  }, [isConfigured, user?.id])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    if (hash === '#appointments') {
      const target = document.getElementById('appointments')
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [hash])

  useEffect(() => {
    if (!pendingRoleChange && !pendingDeleteRel && !pendingDeleteAppt) return undefined
    function handleKeyDown(event) {
      if (event.key !== 'Escape') return
      if (pendingRoleChange && !updatingRoleId) setPendingRoleChange(null)
      if (pendingDeleteRel && !deletingRelId) setPendingDeleteRel(null)
      if (pendingDeleteAppt && !deletingApptId) setPendingDeleteAppt(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    pendingRoleChange,
    updatingRoleId,
    pendingDeleteRel,
    deletingRelId,
    pendingDeleteAppt,
    deletingApptId,
  ])

  const filteredRelationships = useMemo(() => {
    const q = relSearch.trim().toLowerCase()
    return data.assignments.filter((rel) => {
      if (relStatusFilter !== 'All' && rel.status !== relStatusFilter) return false
      if (!q) return true
      const haystack = [
        rel.patient_name,
        rel.therapist_name,
        rel.patient?.email,
        rel.therapist?.email,
        rel.therapist_profile?.clinic_name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [data.assignments, relStatusFilter, relSearch])

  const combinedDirectory = useMemo(() => {
    const patientRows = data.patients.map((p) => ({
      ...p,
      directoryRole: ROLES.PATIENT,
    }))
    const therapistRows = data.therapists.map((t) => ({
      ...t,
      directoryRole: ROLES.THERAPIST,
    }))
    const adminRows = data.admins.map((a) => ({
      ...a,
      directoryRole: ROLES.ADMIN,
    }))

    const pool =
      userRoleTab === 'patients'
        ? patientRows
        : userRoleTab === 'therapists'
          ? therapistRows
          : userRoleTab === 'admins'
            ? adminRows
            : [...patientRows, ...therapistRows, ...adminRows]

    const q = userSearch.trim().toLowerCase()
    if (!q) return pool
    return pool.filter((item) => {
      const haystack = [
        item.full_name,
        item.email,
        item.phone,
        item.directoryRole,
        item.specialization,
        item.clinic_name,
        item.therapist_profile?.qualification,
        item.therapist_profile?.license_number,
        item.therapist_profile?.licensing_state,
        item.patient_profile?.rehab_focus,
        item.patient_profile?.referring_clinic,
        item.verification_status,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [data.patients, data.therapists, data.admins, userRoleTab, userSearch])

  const filteredAppointments = useMemo(() => {
    const q = apptSearch.trim().toLowerCase()
    return appointments.filter((appt) => {
      if (apptStatusFilter !== 'All' && appt.status !== apptStatusFilter) return false
      if (apptModeFilter !== 'All' && appt.session_mode !== apptModeFilter) return false
      if (!q) return true
      const haystack = [
        appt.patient_name,
        appt.therapist_name,
        appt.status,
        appt.session_mode,
        appt.notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [appointments, apptStatusFilter, apptModeFilter, apptSearch])

  async function handleAssignSubmit(event) {
    event.preventDefault()
    if (assigning) return

    setAssigning(true)
    setAssignError('')
    setAssignSuccess('')
    try {
      await adminAssignPatientTherapist({
        patientId: selectedPatientId,
        therapistId: selectedTherapistId,
        status: initialStatus,
      })
      setAssignSuccess(
        'Saved patient-therapist care relationship in Supabase. Verified therapists with an active link can now access this patient and assign exercises.'
      )
      await loadData()
    } catch (err) {
      setAssignError(err?.message || 'Unable to assign patient-therapist relationship.')
    } finally {
      setAssigning(false)
    }
  }

  async function handleUpdateRelationStatus(relationId, nextStatus) {
    if (!relationId || updatingRelId || deletingRelId) return
    setUpdatingRelId(relationId)
    setRelError('')
    setRelSuccess('')
    try {
      await adminUpdatePatientTherapistStatus(relationId, nextStatus)
      setRelSuccess(`Updated care relationship status to "${nextStatus}".`)
      await loadData()
    } catch (err) {
      setRelError(err?.message || 'Unable to update care relationship status.')
    } finally {
      setUpdatingRelId(null)
    }
  }

  async function confirmDeleteRelationship() {
    if (!pendingDeleteRel?.id || deletingRelId) return
    const target = pendingDeleteRel
    setDeletingRelId(target.id)
    setRelError('')
    setRelSuccess('')
    try {
      await adminDeletePatientTherapist(target.id)
      setPendingDeleteRel(null)
      setRelSuccess(
        `Removed care relationship between ${target.patient_name} and ${target.therapist_name}.`
      )
      await loadData()
    } catch (err) {
      setPendingDeleteRel(null)
      setRelError(err?.message || 'Unable to remove care relationship.')
    } finally {
      setDeletingRelId(null)
    }
  }

  async function handleAppointmentStatusUpdate(appointmentId, nextStatus) {
    if (!appointmentId || updatingApptId || deletingApptId) return
    setUpdatingApptId(appointmentId)
    setApptError('')
    setApptSuccess('')
    try {
      await updateAppointment(appointmentId, { status: nextStatus })
      setApptSuccess(`Updated appointment status to "${nextStatus}".`)
      if (rescheduleTarget?.id === appointmentId) {
        setRescheduleTarget(null)
      }
      await loadData()
    } catch (err) {
      setApptError(err?.message || 'Unable to update appointment status.')
    } finally {
      setUpdatingApptId(null)
    }
  }

  function openRescheduleAppointment(appointment) {
    if (!appointment?.id) return
    setApptError('')
    setApptSuccess('')
    setShowCreateAppt(false)
    setRescheduleTarget(appointment)
    setRescheduleForm({
      appointment_date: toDateTimeLocalInput(appointment.appointment_date),
      session_mode: appointment.session_mode || 'telehealth',
      notes: appointment.notes || '',
    })
  }

  async function handleRescheduleSubmit(event) {
    event.preventDefault()
    if (!rescheduleTarget?.id || savingReschedule) return

    setApptError('')
    setApptSuccess('')
    const parsedIso = parseDateTimeInputSafe(rescheduleForm.appointment_date)
    if (!parsedIso) {
      setApptError('Please enter a valid reschedule date and time.')
      return
    }

    setSavingReschedule(true)
    try {
      await updateAppointment(rescheduleTarget.id, {
        appointment_date: parsedIso,
        session_mode: rescheduleForm.session_mode,
        notes: rescheduleForm.notes,
        status: 'rescheduled',
      })
      setRescheduleTarget(null)
      setApptSuccess('Rescheduled platform appointment.')
      await loadData()
    } catch (err) {
      setApptError(err?.message || 'Unable to reschedule appointment.')
    } finally {
      setSavingReschedule(false)
    }
  }

  async function handleCreateAppointmentSubmit(event) {
    event.preventDefault()
    if (creatingAppt) return

    setApptError('')
    setApptSuccess('')
    if (!createApptForm.patient_id) {
      setApptError('Please select a patient.')
      return
    }
    if (!createApptForm.therapist_id) {
      setApptError('Please select a verified therapist.')
      return
    }
    const parsedIso = parseDateTimeInputSafe(createApptForm.appointment_date)
    if (!parsedIso) {
      setApptError('Please provide a valid appointment date and time.')
      return
    }

    setCreatingAppt(true)
    try {
      await createAppointment({
        patient_id: createApptForm.patient_id,
        therapist_id: createApptForm.therapist_id,
        appointment_date: parsedIso,
        session_mode: createApptForm.session_mode,
        notes: createApptForm.notes,
        status: 'scheduled',
      })
      setShowCreateAppt(false)
      setCreateApptForm((prev) => ({ ...prev, appointment_date: '', notes: '' }))
      setApptSuccess('Scheduled new platform appointment.')
      await loadData()
    } catch (err) {
      setApptError(err?.message || 'Unable to schedule appointment.')
    } finally {
      setCreatingAppt(false)
    }
  }

  async function confirmDeleteAppointment() {
    if (!pendingDeleteAppt?.id || deletingApptId) return
    const target = pendingDeleteAppt
    setDeletingApptId(target.id)
    setApptError('')
    setApptSuccess('')
    try {
      await adminDeleteAppointment(target.id)
      setPendingDeleteAppt(null)
      if (rescheduleTarget?.id === target.id) {
        setRescheduleTarget(null)
      }
      setApptSuccess('Deleted appointment record.')
      await loadData()
    } catch (err) {
      setPendingDeleteAppt(null)
      setApptError(err?.message || 'Unable to delete appointment.')
    } finally {
      setDeletingApptId(null)
    }
  }

  function handleRoleDraftChange(accountId, nextRole) {
    setRoleError('')
    setRoleSuccess('')
    setRoleDrafts((prev) => ({
      ...prev,
      [accountId]: nextRole,
    }))
  }

  function requestRoleChange(account) {
    if (!account?.id || updatingRoleId) return
    const nextRole = roleDrafts[account.id] || account.directoryRole
    if (nextRole === account.directoryRole) return

    setRoleError('')
    setRoleSuccess('')

    if (account.id === user?.id && nextRole !== ROLES.ADMIN) {
      setRoleError('Administrators cannot demote their own account.')
      setRoleDrafts((prev) => ({ ...prev, [account.id]: ROLES.ADMIN }))
      return
    }

    setPendingRoleChange({ account, nextRole })
  }

  async function confirmRoleChange() {
    if (!pendingRoleChange || updatingRoleId) return
    const { account, nextRole } = pendingRoleChange

    setUpdatingRoleId(account.id)
    setRoleError('')
    setRoleSuccess('')
    try {
      await profileService.setUserRole({
        targetUserId: account.id,
        nextRole,
        currentUserId: user?.id,
      })
      setPendingRoleChange(null)
      await loadData()
      setRoleSuccess(
        nextRole === ROLES.THERAPIST
          ? `Updated ${account.full_name || account.email} to therapist (verification status set to pending until reviewed).`
          : `Updated ${account.full_name || account.email} role to "${nextRole}".`
      )
    } catch (err) {
      setRoleError(err?.message || 'Unable to update user role.')
      setPendingRoleChange(null)
    } finally {
      setUpdatingRoleId(null)
    }
  }

  const activeRelationshipCount = useMemo(
    () => data.assignments.filter((rel) => rel.status === 'active').length,
    [data.assignments]
  )

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Users & Patient-Therapist Assignments"
        subtitle="Manage registered patients, therapist verification status, and active clinical care team relationships."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link to={ROUTES.ADMIN_VERIFICATIONS}>
              <Button variant="secondary" size="md">
                <ShieldCheck className="h-4 w-4" />
                Verification Queue
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="md"
              onClick={loadData}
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
          title="Supabase Not Configured"
          description="Connect VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to view registered users and manage patient-therapist care relationships."
        />
      )}

      {error && (
        <AlertBanner
          variant="error"
          message={error}
          onRetry={loadData}
          retrying={loading}
        />
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Registered Patients"
          value={loading ? '...' : data.patients.length}
          helper="Patient portal accounts"
          icon={Users}
          accent="teal"
        />
        <StatCard
          label="Registered Therapists"
          value={loading ? '...' : data.therapists.length}
          helper={`${data.verifiedTherapists.length} verified clinicians`}
          icon={ShieldCheck}
          accent="blue"
        />
        <StatCard
          label="Active Care Links"
          value={loading ? '...' : activeRelationshipCount}
          helper={`${data.assignments.length} total relationships`}
          icon={Link2}
          accent="emerald"
        />
        <StatCard
          label="Pending / Unverified OTs"
          value={loading ? '...' : data.therapists.length - data.verifiedTherapists.length}
          helper="Must be verified before assignment"
          icon={UserPlus}
          accent="amber"
        />
      </div>

      {/* Create / Update Patient-Therapist Assignment */}
      <Card className="border-sky-200/80">
        <CardHeader
          title="Assign Patient to Verified Therapist"
          subtitle="Creates or updates a row in patient_therapists so the therapist can view the patient chart and prescribe exercises under RLS."
        />
        <CardBody>
          {assignError && (
            <AlertBanner
              variant="error"
              compact
              message={assignError}
              onDismiss={() => setAssignError('')}
              className="mb-4"
            />
          )}

          {assignSuccess && (
            <AlertBanner
              variant="success"
              compact
              message={assignSuccess}
              onDismiss={() => setAssignSuccess('')}
              className="mb-4"
            />
          )}

          {data.patients.length === 0 || data.verifiedTherapists.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center">
              <p className="text-sm font-medium text-slate-700">
                {data.patients.length === 0
                  ? 'No registered patients available yet.'
                  : 'No verified therapists available yet.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Both a registered patient and a verified occupational therapist are required to
                establish an active care relationship.
              </p>
            </div>
          ) : (
            <form
              onSubmit={handleAssignSubmit}
              className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end"
            >
              <InputField
                id="admin-assign-patient"
                as="select"
                label="Patient *"
                value={selectedPatientId}
                onChange={(e) => setSelectedPatientId(e.target.value)}
                className="md:col-span-4"
                options={data.patients.map((p) => ({
                  value: p.id,
                  label: `${p.full_name || 'Patient'} (${p.email})`,
                }))}
              />

              <InputField
                id="admin-assign-therapist"
                as="select"
                label="Verified Therapist *"
                value={selectedTherapistId}
                onChange={(e) => setSelectedTherapistId(e.target.value)}
                className="md:col-span-4"
                options={data.verifiedTherapists.map((t) => ({
                  value: t.id,
                  label: `${t.full_name || 'Therapist'}${
                    t.clinic_name ? ` • ${t.clinic_name}` : ''
                  }`,
                }))}
              />

              <InputField
                id="admin-assign-status"
                as="select"
                label="Relationship Status *"
                value={initialStatus}
                onChange={(e) => setInitialStatus(e.target.value)}
                className="md:col-span-2"
                options={PATIENT_THERAPIST_STATUSES.map((s) => ({
                  value: s,
                  label: s.charAt(0).toUpperCase() + s.slice(1),
                }))}
              />

              <div className="md:col-span-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  className="w-full"
                  disabled={assigning || !isConfigured}
                >
                  {assigning ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Link2 className="h-4 w-4" />
                  )}
                  {assigning ? 'Saving...' : 'Save Link'}
                </Button>
              </div>
            </form>
          )}
        </CardBody>
      </Card>

      {/* Care Relationships Table */}
      <Card>
        <CardHeader
          title="Patient-Therapist Care Relationships"
          subtitle="Manage active, paused, or completed therapist-patient assignments"
          action={<Badge tone="teal">{filteredRelationships.length} Relationships</Badge>}
        />
        <CardBody className="space-y-4">
          {relError && (
            <AlertBanner
              variant="error"
              compact
              message={relError}
              onDismiss={() => setRelError('')}
            />
          )}

          {relSuccess && (
            <AlertBanner
              variant="success"
              compact
              message={relSuccess}
              onDismiss={() => setRelSuccess('')}
            />
          )}

          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={relSearch}
                onChange={(e) => setRelSearch(e.target.value)}
                placeholder="Search by patient, therapist, or clinic..."
                aria-label="Search care relationships"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['All', ...PATIENT_THERAPIST_STATUSES].map((status) => {
                const active = relStatusFilter === status
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setRelStatusFilter(status)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {status}
                  </button>
                )
              })}
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              Loading care relationships...
            </div>
          ) : filteredRelationships.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">
              No patient-therapist relationships match this filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[640px] w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Patient</th>
                    <th className="py-3 px-4">Assigned Therapist</th>
                    <th className="py-3 px-4">Assigned Date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 pl-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRelationships.map((rel) => {
                    const isUpdating = updatingRelId === rel.id
                    const isDeleting = deletingRelId === rel.id
                    return (
                      <tr key={rel.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-slate-900">{rel.patient_name}</p>
                          {rel.patient?.email && (
                            <p className="text-xs text-slate-500">{rel.patient.email}</p>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{rel.therapist_name}</p>
                          <p className="text-xs text-slate-500">
                            {rel.therapist_profile?.clinic_name || rel.therapist?.email || ''}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {formatDate(rel.assigned_at)}
                        </td>
                        <td className="py-3 px-4">
                          <Badge tone={RELATION_TONES[rel.status] || 'slate'}>
                            {rel.status}
                          </Badge>
                        </td>
                        <td className="py-3 pl-4 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {PATIENT_THERAPIST_STATUSES.filter((s) => s !== rel.status).map(
                              (nextStatus) => (
                                <Button
                                  key={nextStatus}
                                  variant="secondary"
                                  size="sm"
                                  disabled={isUpdating || isDeleting}
                                  onClick={() => handleUpdateRelationStatus(rel.id, nextStatus)}
                                >
                                  Set {nextStatus}
                                </Button>
                              )
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={isUpdating || isDeleting}
                              aria-label={`Remove care relationship between ${rel.patient_name} and ${rel.therapist_name}`}
                              className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                              onClick={() => {
                                setRelError('')
                                setRelSuccess('')
                                setPendingDeleteRel(rel)
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Platform Appointments Overview & Management */}
      <section id="appointments" className="scroll-mt-6 space-y-4">
        <Card className="border-teal-200/80">
          <CardHeader
            title="Platform Appointments Overview & Management"
            subtitle="Monitor, schedule, reschedule, complete, cancel, or remove telehealth and in-clinic appointments across RehabCare"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="blue">{filteredAppointments.length} Shown</Badge>
                <Button
                  type="button"
                  variant={showCreateAppt ? 'secondary' : 'teal'}
                  size="sm"
                  disabled={!isConfigured || data.patients.length === 0 || data.verifiedTherapists.length === 0}
                  onClick={() => {
                    setApptError('')
                    setApptSuccess('')
                    setRescheduleTarget(null)
                    setShowCreateAppt((prev) => !prev)
                  }}
                >
                  {showCreateAppt ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  {showCreateAppt ? 'Close Form' : 'Schedule Appointment'}
                </Button>
              </div>
            }
          />
          <CardBody className="space-y-4">
            {apptError && (
              <AlertBanner
                variant="error"
                compact
                message={apptError}
                onDismiss={() => setApptError('')}
              />
            )}

            {apptSuccess && (
              <AlertBanner
                variant="success"
                compact
                message={apptSuccess}
                onDismiss={() => setApptSuccess('')}
              />
            )}

            {showCreateAppt && (
              <form
                onSubmit={handleCreateAppointmentSubmit}
                className="space-y-4 rounded-2xl border border-teal-200/80 bg-teal-50/40 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Schedule New Platform Appointment
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                  <InputField
                    id="admin-appt-patient"
                    as="select"
                    label="Patient *"
                    value={createApptForm.patient_id}
                    onChange={(e) =>
                      setCreateApptForm((prev) => ({ ...prev, patient_id: e.target.value }))
                    }
                    options={data.patients.map((p) => ({
                      value: p.id,
                      label: `${p.full_name || 'Patient'} (${p.email})`,
                    }))}
                  />
                  <InputField
                    id="admin-appt-therapist"
                    as="select"
                    label="Verified Therapist *"
                    value={createApptForm.therapist_id}
                    onChange={(e) =>
                      setCreateApptForm((prev) => ({ ...prev, therapist_id: e.target.value }))
                    }
                    options={data.verifiedTherapists.map((t) => ({
                      value: t.id,
                      label: `${t.full_name || 'Therapist'}${
                        t.clinic_name ? ` • ${t.clinic_name}` : ''
                      }`,
                    }))}
                  />
                  <InputField
                    id="admin-appt-date"
                    type="datetime-local"
                    label="Date & Time *"
                    value={createApptForm.appointment_date}
                    onChange={(e) =>
                      setCreateApptForm((prev) => ({
                        ...prev,
                        appointment_date: e.target.value,
                      }))
                    }
                    required
                  />
                  <InputField
                    id="admin-appt-mode"
                    as="select"
                    label="Session Mode *"
                    value={createApptForm.session_mode}
                    onChange={(e) =>
                      setCreateApptForm((prev) => ({ ...prev, session_mode: e.target.value }))
                    }
                    options={[
                      { value: 'telehealth', label: 'Telehealth' },
                      { value: 'in_person', label: 'In-Clinic' },
                    ]}
                  />
                </div>
                <InputField
                  id="admin-appt-notes"
                  label="Notes (Optional)"
                  placeholder="Optional administrative scheduling notes..."
                  value={createApptForm.notes}
                  onChange={(e) =>
                    setCreateApptForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                />
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={creatingAppt}
                    onClick={() => setShowCreateAppt(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="teal" size="sm" disabled={creatingAppt}>
                    {creatingAppt ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    Create Appointment
                  </Button>
                </div>
              </form>
            )}

            {rescheduleTarget && (
              <form
                onSubmit={handleRescheduleSubmit}
                className="space-y-4 rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      Reschedule Appointment
                    </h3>
                    <p className="text-xs text-slate-600">
                      {rescheduleTarget.patient_name || 'Patient'} &bull;{' '}
                      {rescheduleTarget.therapist_name || 'Therapist'}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={savingReschedule}
                    onClick={() => setRescheduleTarget(null)}
                    aria-label="Close reschedule form"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <InputField
                    id="admin-reschedule-date"
                    type="datetime-local"
                    label="New Date & Time *"
                    value={rescheduleForm.appointment_date}
                    onChange={(e) =>
                      setRescheduleForm((prev) => ({
                        ...prev,
                        appointment_date: e.target.value,
                      }))
                    }
                    required
                  />
                  <InputField
                    id="admin-reschedule-mode"
                    as="select"
                    label="Session Mode *"
                    value={rescheduleForm.session_mode}
                    onChange={(e) =>
                      setRescheduleForm((prev) => ({ ...prev, session_mode: e.target.value }))
                    }
                    options={[
                      { value: 'telehealth', label: 'Telehealth' },
                      { value: 'in_person', label: 'In-Clinic' },
                    ]}
                  />
                  <InputField
                    id="admin-reschedule-notes"
                    label="Notes"
                    value={rescheduleForm.notes}
                    onChange={(e) =>
                      setRescheduleForm((prev) => ({ ...prev, notes: e.target.value }))
                    }
                  />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={savingReschedule}
                    onClick={() => setRescheduleTarget(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" disabled={savingReschedule}>
                    {savingReschedule ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    Save Reschedule
                  </Button>
                </div>
              </form>
            )}

            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative w-full lg:max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={apptSearch}
                  onChange={(e) => setApptSearch(e.target.value)}
                  placeholder="Search by patient, therapist, or notes..."
                  aria-label="Search platform appointments"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={apptModeFilter}
                  onChange={(e) => setApptModeFilter(e.target.value)}
                  aria-label="Filter appointments by session mode"
                  className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                >
                  <option value="All">All Modes</option>
                  <option value="telehealth">Telehealth</option>
                  <option value="in_person">In-Clinic</option>
                </select>

                <div className="flex flex-wrap gap-1.5">
                  {APPOINTMENT_STATUS_FILTERS.map((status) => {
                    const active = apptStatusFilter === status
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setApptStatusFilter(status)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                        }`}
                      >
                        {status}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <AppointmentsCard
              appointments={filteredAppointments}
              loading={loading}
              role={ROLES.ADMIN}
              onRefresh={isConfigured ? loadData : undefined}
              onUpdateStatus={handleAppointmentStatusUpdate}
              onReschedule={openRescheduleAppointment}
              updatingId={updatingApptId}
              title="All Platform Appointments"
              subtitle={`${appointments.length} total appointments across patients and clinicians`}
              emptyMessage="No platform appointments match the selected filters."
            />

            {appointments.length > 0 && (
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0 flex-1 space-y-1">
                  <label
                    htmlFor="admin-delete-appt-select"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                  >
                    <CalendarClock className="h-3.5 w-3.5 text-slate-500" />
                    Remove Erroneous or Cancelled Appointment Record
                  </label>
                  <select
                    id="admin-delete-appt-select"
                    value={deleteApptId}
                    onChange={(e) => setDeleteApptId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  >
                    {appointments.map((appt) => (
                      <option key={appt.id} value={appt.id}>
                        {formatDateTime(appt.appointment_date)} •{' '}
                        {appt.patient_name || 'Patient'} with {appt.therapist_name || 'Therapist'} (
                        {appt.status})
                      </option>
                    ))}
                  </select>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!deleteApptId || Boolean(deletingApptId) || !isConfigured}
                  className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                  onClick={() => {
                    const match = appointments.find((a) => a.id === deleteApptId)
                    if (match) {
                      setApptError('')
                      setApptSuccess('')
                      setPendingDeleteAppt(match)
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Appointment
                </Button>
              </div>
            )}
          </CardBody>
        </Card>
      </section>

      {/* Platform Users Directory & Role Management */}
      <Card>
        <CardHeader
          title="Platform Users Directory & Role Management"
          subtitle="All registered patient, therapist, and administrator accounts with role governance and verification status"
          action={<Badge tone="blue">{combinedDirectory.length} Accounts</Badge>}
        />
        <CardBody className="space-y-4">
          {roleError && (
            <AlertBanner
              variant="error"
              compact
              message={roleError}
              onDismiss={() => setRoleError('')}
            />
          )}

          {roleSuccess && (
            <AlertBanner
              variant="success"
              compact
              message={roleSuccess}
              onDismiss={() => setRoleSuccess('')}
            />
          )}

          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users by name, email, role, clinic, or status..."
                aria-label="Search platform users"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                {
                  id: 'all',
                  label: `All (${data.patients.length + data.therapists.length + data.admins.length})`,
                },
                { id: 'patients', label: `Patients (${data.patients.length})` },
                { id: 'therapists', label: `Therapists (${data.therapists.length})` },
                { id: 'admins', label: `Admins (${data.admins.length})` },
              ].map((tab) => {
                const active = userRoleTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setUserRoleTab(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              Loading registered users...
            </div>
          ) : combinedDirectory.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">
              No registered users match your search.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {combinedDirectory.map((account) => {
                const isTherapist = account.directoryRole === ROLES.THERAPIST
                const isSelf = account.id === user?.id
                const roleBadge = ROLE_BADGE_META[account.directoryRole] || {
                  label: account.directoryRole,
                  tone: 'slate',
                }
                const draftRole = roleDrafts[account.id] || account.directoryRole
                const hasRoleChange = draftRole !== account.directoryRole
                const isUpdatingRole = updatingRoleId === account.id

                return (
                  <div
                    key={account.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 p-4"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-semibold text-slate-900">
                              {account.full_name || 'Unnamed User'}
                            </p>
                            {isSelf && <Badge tone="slate">You</Badge>}
                          </div>
                          <p className="text-xs text-slate-500">
                            Joined {formatDate(account.created_at)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={roleBadge.tone}>{roleBadge.label}</Badge>
                          {isTherapist && (
                            <Badge
                              tone={VERIFICATION_TONES[account.verification_status] || 'slate'}
                            >
                              {account.verification_status}
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        {account.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3.5 w-3.5 text-slate-400" />
                            {account.email}
                          </span>
                        )}
                        {account.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5 text-slate-400" />
                            {account.phone}
                          </span>
                        )}
                      </div>

                      {isTherapist && (
                        <div className="space-y-1 text-xs text-slate-600">
                          <p>
                            <strong className="text-slate-800">Qualification:</strong>{' '}
                            {account.therapist_profile?.qualification || 'Not provided'} &bull;{' '}
                            <strong className="text-slate-800">Experience:</strong>{' '}
                            {account.therapist_profile?.experience_years ?? 0} yr
                            {account.therapist_profile?.experience_years === 1 ? '' : 's'}
                          </p>
                          <p>
                            <strong className="text-slate-800">License #:</strong>{' '}
                            <span className="font-mono">
                              {account.therapist_profile?.license_number || 'Not provided'}
                            </span>{' '}
                            &bull; <strong className="text-slate-800">State:</strong>{' '}
                            {account.therapist_profile?.licensing_state || 'N/A'}
                          </p>
                          <p>
                            <strong className="text-slate-800">Specialty:</strong>{' '}
                            {account.specialization || 'General OT'} &bull;{' '}
                            <strong className="text-slate-800">Clinic:</strong>{' '}
                            {account.clinic_name || 'Not specified'}
                          </p>
                        </div>
                      )}

                      {account.directoryRole === ROLES.PATIENT && account.patient_profile && (
                        <div className="space-y-1 text-xs text-slate-600">
                          <p>
                            <strong className="text-slate-800">Rehab Focus:</strong>{' '}
                            {account.patient_profile.rehab_focus || 'Not specified'} &bull;{' '}
                            <strong className="text-slate-800">Referring Clinic:</strong>{' '}
                            {account.patient_profile.referring_clinic || 'Not specified'}
                          </p>
                          {account.patient_profile.date_of_birth && (
                            <p>
                              <strong className="text-slate-800">DOB:</strong>{' '}
                              {formatDate(account.patient_profile.date_of_birth, 'Not provided')}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="border-t border-slate-100 pt-3">
                      {isSelf ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                            <Lock className="h-3.5 w-3.5 text-amber-600" />
                            Self-demotion blocked
                          </span>
                          <span>Administrators cannot change their own role.</span>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor={`role-select-${account.id}`}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600"
                          >
                            <UserCog className="h-3.5 w-3.5 text-slate-400" />
                            Role
                          </label>
                          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
                            <select
                              id={`role-select-${account.id}`}
                              value={draftRole}
                              disabled={Boolean(updatingRoleId) || !isConfigured}
                              onChange={(e) =>
                                handleRoleDraftChange(account.id, e.target.value)
                              }
                              aria-label={`Select role for ${account.full_name || account.email || 'user'}`}
                              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 disabled:bg-slate-50 disabled:text-slate-400"
                            >
                              <option value={ROLES.PATIENT}>Patient</option>
                              <option value={ROLES.THERAPIST}>Therapist</option>
                              <option value={ROLES.ADMIN}>Admin</option>
                            </select>
                            <Button
                              type="button"
                              variant={hasRoleChange ? 'primary' : 'secondary'}
                              size="sm"
                              disabled={!hasRoleChange || Boolean(updatingRoleId) || !isConfigured}
                              onClick={() => requestRoleChange(account)}
                            >
                              {isUpdatingRole ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : null}
                              Update Role
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardBody>
      </Card>

      {pendingRoleChange && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="role-change-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="role-change-modal-title"
                  className="font-display text-base font-semibold text-slate-900"
                >
                  Confirm User Role Change
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  You are changing the platform role for{' '}
                  <strong className="text-slate-900">
                    {pendingRoleChange.account.full_name ||
                      pendingRoleChange.account.email ||
                      'this user'}
                  </strong>
                  {pendingRoleChange.account.email
                    ? ` (${pendingRoleChange.account.email})`
                    : ''}
                  .
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Current Role</span>
                <Badge
                  tone={
                    ROLE_BADGE_META[pendingRoleChange.account.directoryRole]?.tone || 'slate'
                  }
                >
                  {ROLE_BADGE_META[pendingRoleChange.account.directoryRole]?.label ||
                    pendingRoleChange.account.directoryRole}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">New Role</span>
                <Badge tone={ROLE_BADGE_META[pendingRoleChange.nextRole]?.tone || 'slate'}>
                  {ROLE_BADGE_META[pendingRoleChange.nextRole]?.label ||
                    pendingRoleChange.nextRole}
                </Badge>
              </div>
              <p className="border-t border-slate-200/80 pt-2 text-slate-600 leading-relaxed">
                {ROLE_IMPACT_DESCRIPTIONS[pendingRoleChange.nextRole]}
              </p>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={Boolean(updatingRoleId)}
                onClick={() => setPendingRoleChange(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={Boolean(updatingRoleId)}
                onClick={confirmRoleChange}
              >
                {updatingRoleId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Confirm Role Change
              </Button>
            </div>
          </div>
        </div>
      )}

      {pendingDeleteRel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-rel-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingRelId) {
              setPendingDeleteRel(null)
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="delete-rel-modal-title"
                  className="font-display text-base font-semibold text-slate-900"
                >
                  Remove Care Relationship
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Remove the care link between{' '}
                  <strong className="text-slate-900">{pendingDeleteRel.patient_name}</strong> and{' '}
                  <strong className="text-slate-900">{pendingDeleteRel.therapist_name}</strong>?
                  The therapist will lose caseload access unless another active link or scheduled
                  appointment exists.
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={Boolean(deletingRelId)}
                onClick={() => setPendingDeleteRel(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="bg-rose-600 hover:bg-rose-700"
                disabled={Boolean(deletingRelId)}
                onClick={confirmDeleteRelationship}
              >
                {deletingRelId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Remove Link
              </Button>
            </div>
          </div>
        </div>
      )}

      {pendingDeleteAppt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-appt-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingApptId) {
              setPendingDeleteAppt(null)
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="delete-appt-modal-title"
                  className="font-display text-base font-semibold text-slate-900"
                >
                  Delete Appointment
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Permanently delete the{' '}
                  <strong className="text-slate-900">{pendingDeleteAppt.status}</strong>{' '}
                  appointment on{' '}
                  <strong className="text-slate-900">
                    {formatDateTime(pendingDeleteAppt.appointment_date)}
                  </strong>{' '}
                  for {pendingDeleteAppt.patient_name || 'Patient'} with{' '}
                  {pendingDeleteAppt.therapist_name || 'Therapist'}?
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={Boolean(deletingApptId)}
                onClick={() => setPendingDeleteAppt(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="bg-rose-600 hover:bg-rose-700"
                disabled={Boolean(deletingApptId)}
                onClick={confirmDeleteAppointment}
              >
                {deletingApptId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Delete Appointment
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminUsersPage
