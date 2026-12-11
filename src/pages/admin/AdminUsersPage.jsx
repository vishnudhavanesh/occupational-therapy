import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  Link2,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react'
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
  ROUTES,
  VERIFICATION_STATUS,
} from '../../lib/constants'
import {
  adminAssignPatientTherapist,
  adminGetPlatformAssignments,
  adminUpdatePatientTherapistStatus,
} from '../../services/patientManagementService'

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

function formatDate(dateString) {
  if (!dateString) return 'Unknown'
  const dt = new Date(dateString)
  if (Number.isNaN(dt.getTime())) return dateString
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(dt)
}

export function AdminUsersPage() {
  const { user, isConfigured } = useAuth()

  const [data, setData] = useState({
    assignments: [],
    patients: [],
    therapists: [],
    verifiedTherapists: [],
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

  // Users directory filters
  const [userRoleTab, setUserRoleTab] = useState('all')
  const [userSearch, setUserSearch] = useState('')

  const loadData = useCallback(async () => {
    if (!isConfigured || !user?.id) {
      setData({
        assignments: [],
        patients: [],
        therapists: [],
        verifiedTherapists: [],
      })
      return
    }

    setLoading(true)
    setError('')
    try {
      const result = await adminGetPlatformAssignments()
      setData(result)

      setSelectedPatientId((prev) =>
        prev && result.patients.some((p) => p.id === prev)
          ? prev
          : result.patients[0]?.id || ''
      )
      setSelectedTherapistId((prev) =>
        prev && result.verifiedTherapists.some((t) => t.id === prev)
          ? prev
          : result.verifiedTherapists[0]?.id || ''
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
      directoryRole: 'patient',
    }))
    const therapistRows = data.therapists.map((t) => ({
      ...t,
      directoryRole: 'therapist',
    }))

    const pool =
      userRoleTab === 'patients'
        ? patientRows
        : userRoleTab === 'therapists'
          ? therapistRows
          : [...patientRows, ...therapistRows]

    const q = userSearch.trim().toLowerCase()
    if (!q) return pool
    return pool.filter((item) => {
      const haystack = [
        item.full_name,
        item.email,
        item.phone,
        item.specialization,
        item.clinic_name,
        item.verification_status,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [data.patients, data.therapists, userRoleTab, userSearch])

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
    if (!relationId || updatingRelId) return
    setUpdatingRelId(relationId)
    setAssignError('')
    try {
      await adminUpdatePatientTherapistStatus(relationId, nextStatus)
      await loadData()
    } catch (err) {
      setAssignError(err?.message || 'Unable to update care relationship status.')
    } finally {
      setUpdatingRelId(null)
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
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={loadData}>
            Retry
          </Button>
        </div>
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
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{assignError}</span>
            </div>
          )}

          {assignSuccess && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{assignSuccess}</span>
            </div>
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
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={relSearch}
                onChange={(e) => setRelSearch(e.target.value)}
                placeholder="Search by patient, therapist, or clinic..."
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
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Patient</th>
                    <th className="py-3 px-4">Assigned Therapist</th>
                    <th className="py-3 px-4">Assigned Date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 pl-4 text-right">Update Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRelationships.map((rel) => {
                    const isUpdating = updatingRelId === rel.id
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
                                  disabled={isUpdating}
                                  onClick={() => handleUpdateRelationStatus(rel.id, nextStatus)}
                                >
                                  Set {nextStatus}
                                </Button>
                              )
                            )}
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

      {/* Registered Patients & Therapists Directory */}
      <Card>
        <CardHeader
          title="Registered Patients & Therapists Directory"
          subtitle="All registered accounts with role and therapist verification status"
          action={<Badge tone="blue">{combinedDirectory.length} Accounts</Badge>}
        />
        <CardBody className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users by name, email, clinic, or status..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: `All (${data.patients.length + data.therapists.length})` },
                { id: 'patients', label: `Patients (${data.patients.length})` },
                { id: 'therapists', label: `Therapists (${data.therapists.length})` },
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
              No registered patients or therapists match your search.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {combinedDirectory.map((account) => {
                const isTherapist = account.directoryRole === 'therapist'
                return (
                  <div
                    key={account.id}
                    className="rounded-xl border border-slate-200/80 p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {account.full_name || 'Unnamed User'}
                        </p>
                        <p className="text-xs text-slate-500">
                          Joined {formatDate(account.created_at)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={isTherapist ? 'blue' : 'teal'}>
                          {isTherapist ? 'Therapist' : 'Patient'}
                        </Badge>
                        {isTherapist && (
                          <Badge tone={VERIFICATION_TONES[account.verification_status] || 'slate'}>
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
                      <p className="text-xs text-slate-600">
                        <strong className="text-slate-800">Specialty:</strong>{' '}
                        {account.specialization || 'General OT'} &bull;{' '}
                        <strong className="text-slate-800">Clinic:</strong>{' '}
                        {account.clinic_name || 'Not specified'}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}

export default AdminUsersPage
