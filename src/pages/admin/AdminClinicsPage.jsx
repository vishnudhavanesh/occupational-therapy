import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Building2,
  Dumbbell,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { ExerciseCard } from '../../components/rehab/ExerciseCard'
import { ExerciseFormModal } from '../../components/rehab/ExerciseFormModal'
import { AlertBanner } from '../../components/ui/AlertBanner'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { StatCard } from '../../components/ui/StatCard'
import { useAuth } from '../../context/AuthContext'
import {
  EXERCISE_CATEGORIES,
  EXERCISE_DIFFICULTIES,
  VERIFICATION_STATUS,
} from '../../lib/constants'
import {
  createExercise,
  deleteExercise,
  listExercises,
  toggleExercisePublished,
  updateExercise,
} from '../../services/exerciseService'
import { profileService } from '../../services/profileService'

const PUBLISH_FILTERS = [
  { id: 'all', label: 'All Exercises' },
  { id: 'published', label: 'Published' },
  { id: 'draft', label: 'Drafts' },
]

export function AdminClinicsPage() {
  const { user, isConfigured } = useAuth()

  const [exercises, setExercises] = useState([])
  const [therapists, setTherapists] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')

  // Exercise library governance filters
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [difficultyFilter, setDifficultyFilter] = useState('All')
  const [publishFilter, setPublishFilter] = useState('all')

  // Create/Edit Exercise modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [editingExercise, setEditingExercise] = useState(null)
  const [modalError, setModalError] = useState('')
  const [togglingId, setTogglingId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [pendingDeleteExercise, setPendingDeleteExercise] = useState(null)

  useEffect(() => {
    if (!pendingDeleteExercise) return undefined
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !deletingId) {
        setPendingDeleteExercise(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [pendingDeleteExercise, deletingId])

  const loadGovernanceData = useCallback(async () => {
    if (!isConfigured || !user?.id) {
      setExercises([])
      setTherapists([])
      return
    }

    setLoading(true)
    setError('')
    setActionError('')
    try {
      const [exerciseRows, overviewData] = await Promise.all([
        listExercises({ includeUnpublished: true }),
        profileService.getAdminOverviewData(),
      ])
      setExercises(exerciseRows)
      setTherapists(overviewData.therapists ?? [])
    } catch (err) {
      setError(err?.message || 'Unable to load exercise governance and clinic coverage.')
    } finally {
      setLoading(false)
    }
  }, [isConfigured, user?.id])

  useEffect(() => {
    loadGovernanceData()
  }, [loadGovernanceData])

  const exerciseStats = useMemo(() => {
    const published = exercises.filter((e) => e.is_published).length
    const drafts = exercises.length - published
    return { total: exercises.length, published, drafts }
  }, [exercises])

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase()
    return exercises.filter((ex) => {
      if (categoryFilter !== 'All' && ex.category !== categoryFilter) return false
      if (difficultyFilter !== 'All' && ex.difficulty !== difficultyFilter) return false
      if (publishFilter === 'published' && !ex.is_published) return false
      if (publishFilter === 'draft' && ex.is_published) return false
      if (!q) return true

      const haystack = [ex.title, ex.description, ex.category, ex.difficulty]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [exercises, search, categoryFilter, difficultyFilter, publishFilter])

  const clinicCoverage = useMemo(() => {
    const map = new Map()
    for (const therapist of therapists) {
      const clinicName = therapist.clinic_name?.trim() || 'Independent / Unassigned Practice'
      const entry = map.get(clinicName) || {
        name: clinicName,
        total: 0,
        verified: 0,
        pending: 0,
        specialties: new Set(),
        states: new Set(),
      }
      entry.total += 1
      if (therapist.verification_status === VERIFICATION_STATUS.VERIFIED) {
        entry.verified += 1
      } else if (
        therapist.verification_status === VERIFICATION_STATUS.PENDING ||
        therapist.verification_status === VERIFICATION_STATUS.NEEDS_INFO
      ) {
        entry.pending += 1
      }
      if (therapist.specialization) entry.specialties.add(therapist.specialization)
      if (therapist.licensing_state) entry.states.add(therapist.licensing_state)
      map.set(clinicName, entry)
    }

    return Array.from(map.values()).map((c) => ({
      ...c,
      specialties: Array.from(c.specialties),
      states: Array.from(c.states),
    }))
  }, [therapists])

  function openCreateModal() {
    setEditingExercise(null)
    setModalError('')
    setActionError('')
    setActionSuccess('')
    setModalOpen(true)
  }

  function openEditModal(exercise) {
    setEditingExercise(exercise)
    setModalError('')
    setActionError('')
    setActionSuccess('')
    setModalOpen(true)
  }

  async function handleSaveExercise(payload) {
    setModalError('')
    setActionError('')
    setActionSuccess('')
    try {
      if (editingExercise?.id) {
        await updateExercise(editingExercise.id, payload)
        setActionSuccess(`Updated exercise "${payload.title}".`)
      } else {
        await createExercise(payload)
        setActionSuccess(
          payload.is_published
            ? `Created and published "${payload.title}" to the Exercise Library.`
            : `Saved "${payload.title}" as an unpublished draft.`
        )
      }
      setModalOpen(false)
      setEditingExercise(null)
      await loadGovernanceData()
    } catch (err) {
      setModalError(err?.message || 'Unable to save exercise.')
      throw err
    }
  }

  async function handleTogglePublish(exercise) {
    if (!exercise?.id || togglingId || deletingId) return
    setTogglingId(exercise.id)
    setActionError('')
    setActionSuccess('')
    try {
      const nextPublished = !exercise.is_published
      await toggleExercisePublished(exercise.id, nextPublished)
      setActionSuccess(
        `"${exercise.title}" is now ${nextPublished ? 'published' : 'unpublished (draft)'}.`
      )
      await loadGovernanceData()
    } catch (err) {
      setActionError(err?.message || 'Unable to toggle publication status.')
    } finally {
      setTogglingId(null)
    }
  }

  function requestDeleteExercise(exercise) {
    if (!exercise?.id || deletingId) return
    setActionError('')
    setActionSuccess('')
    setPendingDeleteExercise(exercise)
  }

  async function confirmDeleteExercise() {
    if (!pendingDeleteExercise?.id || deletingId) return
    const target = pendingDeleteExercise
    setDeletingId(target.id)
    setActionError('')
    setActionSuccess('')
    try {
      await deleteExercise(target.id)
      setPendingDeleteExercise(null)
      setActionSuccess(`Deleted exercise "${target.title}" from the library.`)
      await loadGovernanceData()
    } catch (err) {
      setPendingDeleteExercise(null)
      setActionError(
        err?.message ||
          'Unable to delete exercise. If it is already assigned or logged by patients, unpublish it instead.'
      )
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Exercise Library Governance & Clinics"
        subtitle="Manage platform-wide published and draft exercises, and oversee registered occupational therapy clinic coverage."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="teal"
              size="md"
              disabled={!isConfigured}
              onClick={openCreateModal}
            >
              <Plus className="h-4 w-4" />
              Create Exercise
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={loadGovernanceData}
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
          description="Connect VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to govern exercises and view registered clinic coverage."
        />
      )}

      {error && (
        <AlertBanner
          variant="error"
          message={error}
          onRetry={loadGovernanceData}
          retrying={loading}
        />
      )}

      {actionError && (
        <AlertBanner
          variant="error"
          message={actionError}
          onDismiss={() => setActionError('')}
        />
      )}

      {actionSuccess && (
        <AlertBanner
          variant="success"
          message={actionSuccess}
          onDismiss={() => setActionSuccess('')}
        />
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Exercises"
          value={loading ? '...' : exerciseStats.total}
          helper="Across 7 clinical categories"
          icon={Dumbbell}
          accent="blue"
        />
        <StatCard
          label="Published Exercises"
          value={loading ? '...' : exerciseStats.published}
          helper="Visible to patients & therapists"
          icon={Eye}
          accent="emerald"
        />
        <StatCard
          label="Unpublished Drafts"
          value={loading ? '...' : exerciseStats.drafts}
          helper="Hidden from patient library"
          icon={EyeOff}
          accent="amber"
        />
        <StatCard
          label="Registered Clinics"
          value={loading ? '...' : clinicCoverage.length}
          helper={`${therapists.length} therapist profile${therapists.length === 1 ? '' : 's'}`}
          icon={Building2}
          accent="teal"
        />
      </div>

      {/* Platform Exercise Library Governance */}
      <Card>
        <CardHeader
          title="Platform Exercise Library Governance"
          subtitle="Review all published and draft exercises, edit safety precautions or steps, and publish or unpublish content."
          action={<Badge tone="blue">{filteredExercises.length} Exercises</Badge>}
        />
        <CardBody className="space-y-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search exercises by title, description, or category..."
                aria-label="Search platform exercises"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value)}
                aria-label="Filter by difficulty"
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              >
                <option value="All">All Difficulties</option>
                {EXERCISE_DIFFICULTIES.map((diff) => (
                  <option key={diff} value={diff}>
                    {diff.charAt(0).toUpperCase() + diff.slice(1)}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
                {PUBLISH_FILTERS.map((tab) => {
                  const active = publishFilter === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPublishFilter(tab.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['All', ...EXERCISE_CATEGORIES].map((cat) => {
              const active = categoryFilter === cat
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              )
            })}
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-sky-600" />
              Loading platform exercise library...
            </div>
          ) : filteredExercises.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 px-6 py-12 text-center">
              <Dumbbell className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                No exercises match your current filters
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Adjust the category, difficulty, or publication filter, or create a new exercise.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredExercises.map((exercise) => (
                <ExerciseCard
                  key={exercise.id}
                  exercise={exercise}
                  showPublishStatus
                  onEdit={openEditModal}
                  onTogglePublish={handleTogglePublish}
                  publishLoading={togglingId === exercise.id}
                  onDelete={requestDeleteExercise}
                  deleteLoading={deletingId === exercise.id}
                />
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Clinic Network Coverage Overview */}
      <Card>
        <CardHeader
          title="Clinic Network & Clinician Coverage"
          subtitle="Summary aggregated from registered therapist_profiles records"
          action={<Badge tone="teal">{clinicCoverage.length} Practices</Badge>}
        />
        <CardBody>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              Loading clinic coverage...
            </div>
          ) : clinicCoverage.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center">
              <Building2 className="mx-auto h-6 w-6 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No clinic practices registered yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Clinic coverage summaries appear automatically as occupational therapists register.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {clinicCoverage.map((clinic) => (
                <div
                  key={clinic.name}
                  className="rounded-2xl border border-slate-200/80 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-sky-600" />
                      <h3 className="font-display text-sm font-semibold text-slate-900">
                        {clinic.name}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge tone={clinic.verified > 0 ? 'emerald' : 'amber'}>
                        <ShieldCheck className="h-3 w-3" />
                        {clinic.verified} Verified
                      </Badge>
                      {clinic.pending > 0 && (
                        <Badge tone="amber">{clinic.pending} Pending</Badge>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-600">
                    <strong>Total Registered Clinicians:</strong> {clinic.total}
                    {clinic.states.length > 0 && ` • States: ${clinic.states.join(', ')}`}
                  </p>

                  {clinic.specialties.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {clinic.specialties.map((spec) => (
                        <Badge key={spec} tone="slate">
                          {spec}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <ExerciseFormModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditingExercise(null)
        }}
        onSubmit={handleSaveExercise}
        initialValues={editingExercise}
        error={modalError}
      />

      {pendingDeleteExercise && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-exercise-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingId) {
              setPendingDeleteExercise(null)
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
                  id="delete-exercise-modal-title"
                  className="font-display text-base font-semibold text-slate-900"
                >
                  Delete Exercise
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Are you sure you want to permanently delete{' '}
                  <strong className="text-slate-900">{pendingDeleteExercise.title}</strong>? If
                  patients already have assignments, sessions, or progress logs referencing this
                  exercise, deletion will be blocked and you should unpublish it instead.
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={Boolean(deletingId)}
                onClick={() => setPendingDeleteExercise(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="bg-rose-600 hover:bg-rose-700"
                disabled={Boolean(deletingId)}
                onClick={confirmDeleteExercise}
              >
                {deletingId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Delete Exercise
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminClinicsPage
