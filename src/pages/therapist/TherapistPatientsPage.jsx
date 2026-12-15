import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import {
  ArrowRight,
  Building2,
  ClipboardList,
  Loader2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react'
import { AlertBanner } from '../../components/ui/AlertBanner'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { useAuth } from '../../context/AuthContext'
import {
  PATIENT_THERAPIST_STATUSES,
  REHAB_FOCUS_AREAS,
  ROUTES,
  VERIFICATION_STATUS,
} from '../../lib/constants'
import { formatDate } from '../../lib/formatters'
import {
  getAssignedPatientsForTherapist,
  getAssignmentsForTherapist,
} from '../../services/patientManagementService'

const RELATION_TONES = {
  active: 'emerald',
  paused: 'amber',
  completed: 'slate',
}

export function TherapistPatientsPage() {
  const { user, verificationStatus, isConfigured } = useAuth()
  const outletContext = useOutletContext()

  const [localSearchQuery, setLocalSearchQuery] = useState('')
  const searchQuery = outletContext?.caseloadQuery ?? localSearchQuery
  const setSearchQuery = outletContext?.setCaseloadQuery ?? setLocalSearchQuery

  const [statusFilter, setStatusFilter] = useState('active')
  const [focusFilter, setFocusFilter] = useState('All')

  const [patients, setPatients] = useState([])
  const [assignments, setAssignments] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const resolvedStatus = verificationStatus || VERIFICATION_STATUS.PENDING
  const isVerified = !isConfigured || resolvedStatus === VERIFICATION_STATUS.VERIFIED

  const loadPatients = useCallback(async () => {
    if (!isConfigured || !user?.id || !isVerified) {
      setPatients([])
      setAssignments([])
      return
    }

    setLoading(true)
    setError('')
    try {
      const [patientRows, assignmentRows] = await Promise.all([
        getAssignedPatientsForTherapist(user.id, { includeInactive: true }),
        getAssignmentsForTherapist(user.id),
      ])
      setPatients(patientRows)
      setAssignments(assignmentRows)
    } catch (err) {
      setError(err?.message || 'Unable to load your assigned patients.')
    } finally {
      setLoading(false)
    }
  }, [isConfigured, user?.id, isVerified])

  useEffect(() => {
    loadPatients()
  }, [loadPatients])

  const assignmentStatsByPatient = useMemo(() => {
    const map = new Map()
    for (const item of assignments) {
      const current = map.get(item.patient_id) || { active: 0, completed: 0, total: 0 }
      current.total += 1
      if (item.status === 'Assigned' || item.status === 'In Progress') {
        current.active += 1
      } else if (item.status === 'Completed') {
        current.completed += 1
      }
      map.set(item.patient_id, current)
    }
    return map
  }, [assignments])

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return patients.filter((patient) => {
      if (statusFilter !== 'All' && patient.status !== statusFilter) return false
      if (focusFilter !== 'All' && patient.rehab_focus !== focusFilter) return false
      if (!q) return true

      const haystack = [
        patient.full_name,
        patient.email,
        patient.phone,
        patient.rehab_focus,
        patient.referring_clinic,
        patient.rehabilitation_notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [patients, statusFilter, focusFilter, searchQuery])

  if (isConfigured && !isVerified) {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="Assigned Patient Caseload"
          subtitle="Manage patients linked to your occupational therapy care team"
        />
        <Card className="border-slate-200/90 bg-slate-50/50">
          <CardBody className="flex flex-col items-center justify-center py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-200/70 text-slate-600">
              <Lock className="h-6 w-6" />
            </div>
            <h3 className="mt-4 font-display text-lg font-semibold text-slate-900">
              Verification Required to Access Patient Records
            </h3>
            <p className="mt-1.5 max-w-lg text-sm text-slate-600">
              Your therapist license status is currently <strong>{resolvedStatus}</strong>. Patient
              caseload access unlocks once an administrator marks your account verified.
            </p>
            <Link to={ROUTES.THERAPIST_DASHBOARD} className="mt-4">
              <Button variant="secondary" size="md">
                Return to Overview
              </Button>
            </Link>
          </CardBody>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Assigned Patient Caseload"
        subtitle="Search and filter patients assigned to you in patient_therapists, and open individual clinical charts."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link to={ROUTES.THERAPIST_PLANS}>
              <Button variant="primary" size="md">
                <ClipboardList className="h-4 w-4" />
                Care Plans &amp; Assignments
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="md"
              onClick={loadPatients}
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
          description="Connect VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to view and manage your assigned patients."
        />
      )}

      {error && (
        <AlertBanner variant="error" message={error} onRetry={loadPatients} />
      )}

      <Card>
        <CardHeader
          title="Caseload Directory"
          subtitle={`${filteredPatients.length} of ${patients.length} assigned patient${
            patients.length === 1 ? '' : 's'
          }`}
        />
        <CardBody className="space-y-5">
          {/* Search & Filters */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="relative lg:col-span-5">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by patient name, email, focus area, or clinic..."
                aria-label="Search assigned patients"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>

            <div className="lg:col-span-4">
              <select
                value={focusFilter}
                onChange={(e) => setFocusFilter(e.target.value)}
                aria-label="Filter by rehabilitation focus"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              >
                <option value="All">All Rehabilitation Focus Areas</option>
                {REHAB_FOCUS_AREAS.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 lg:col-span-3 lg:justify-end">
              {['All', ...PATIENT_THERAPIST_STATUSES].map((status) => {
                const active = statusFilter === status
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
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

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-sky-600" />
              Loading assigned patients...
            </div>
          ) : filteredPatients.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 px-6 py-12 text-center">
              <Users className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                {patients.length === 0
                  ? 'No patients are currently assigned to your care team'
                  : statusFilter === 'active'
                    ? 'No active patient relationships match your filters'
                    : 'No assigned patients match your filters'}
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                {patients.length === 0
                  ? 'Ask a platform administrator to create an active patient-therapist assignment in Admin Console -> Users.'
                  : 'Clear or adjust your search query, status, or focus filter to see all patients.'}
              </p>
              {patients.length > 0 && statusFilter !== 'All' && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-4"
                  onClick={() => setStatusFilter('All')}
                >
                  Show All Relationships ({patients.length})
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredPatients.map((patient) => {
                const stats = assignmentStatsByPatient.get(patient.patient_id) || {
                  active: 0,
                  completed: 0,
                  total: 0,
                }
                const isActive = patient.is_active_relationship ?? patient.status === 'active'
                const hasProfileAccess = patient.has_profile_access ?? Boolean(patient.patient)

                if (!isActive && !hasProfileAccess) {
                  return (
                    <div
                      key={patient.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="font-display text-base font-semibold text-slate-700">
                              {patient.full_name}
                            </h3>
                            <p className="mt-0.5 text-xs font-medium text-slate-500">
                              Care relationship is {patient.status}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone="slate">
                              <Lock className="h-3 w-3" />
                              Restricted
                            </Badge>
                            <Badge tone={RELATION_TONES[patient.status] || 'slate'}>
                              {patient.status}
                            </Badge>
                          </div>
                        </div>
                        <p className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-xs leading-relaxed text-slate-600">
                          Clinical chart access is restricted under security policy because this
                          care relationship is <strong>{patient.status}</strong> with no active or
                          historical appointment record.
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 text-xs text-slate-500">
                        <span>Assigned {formatDate(patient.assigned_at, 'Not listed')}</span>
                        <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                          <Lock className="h-3.5 w-3.5" />
                          Chart Unavailable
                        </span>
                      </div>
                    </div>
                  )
                }

                return (
                  <Link
                    key={patient.id}
                    to={`/therapist/patients/${patient.patient_id}`}
                    className={`group flex flex-col justify-between rounded-2xl border p-5 shadow-xs transition-all hover:shadow-md ${
                      isActive
                        ? 'border-slate-200/80 bg-white hover:border-sky-300'
                        : 'border-amber-200/80 bg-amber-50/20 hover:border-amber-300'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-base font-semibold text-slate-900 group-hover:text-sky-700">
                            {patient.full_name}
                          </h3>
                          <p className="mt-0.5 text-xs font-medium text-teal-700">
                            {patient.rehab_focus || 'General Occupational Therapy'}
                          </p>
                        </div>
                        <Badge tone={RELATION_TONES[patient.status] || 'slate'}>
                          {patient.status}
                        </Badge>
                      </div>

                      {!isActive && (
                        <p className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-1.5 text-[11px] font-medium text-amber-900">
                          {patient.status === 'paused'
                            ? 'Paused care link — historical or appointment-scoped view'
                            : 'Completed care link — historical or appointment-scoped view'}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        {patient.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3.5 w-3.5 text-slate-400" />
                            {patient.email}
                          </span>
                        )}
                        {patient.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5 text-slate-400" />
                            {patient.phone}
                          </span>
                        )}
                        {patient.referring_clinic && (
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="h-3.5 w-3.5 text-slate-400" />
                            {patient.referring_clinic}
                          </span>
                        )}
                      </div>

                      {patient.rehabilitation_notes && (
                        <p className="line-clamp-2 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
                          {patient.rehabilitation_notes}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                      <div className="flex items-center gap-3 text-slate-600">
                        <span>
                          <strong className="text-slate-900">{stats.active}</strong> Active
                        </span>
                        <span>
                          <strong className="text-emerald-700">{stats.completed}</strong> Completed
                        </span>
                        <span className="text-slate-400">
                          Assigned {formatDate(patient.assigned_at, 'Not listed')}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 font-semibold text-sky-700 group-hover:translate-x-0.5 transition-transform">
                        {isActive ? 'Open Patient Detail' : 'Open Historical Chart'}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}

export default TherapistPatientsPage
