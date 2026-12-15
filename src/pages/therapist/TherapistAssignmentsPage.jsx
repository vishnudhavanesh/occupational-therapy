import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Dumbbell,
  Edit3,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  X,
  XCircle,
} from 'lucide-react'
import { ExerciseCard } from '../../components/rehab/ExerciseCard'
import { ExerciseFormModal } from '../../components/rehab/ExerciseFormModal'
import { AlertBanner } from '../../components/ui/AlertBanner'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { InputField } from '../../components/ui/InputField'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { useAuth } from '../../context/AuthContext'
import {
  ASSIGNMENT_STATUSES,
  EXERCISE_CATEGORIES,
  EXERCISE_DIFFICULTIES,
  ROUTES,
  VERIFICATION_STATUS,
} from '../../lib/constants'
import { formatDate } from '../../lib/formatters'
import {
  createExercise,
  deleteExercise,
  listExercises,
  toggleExercisePublished,
  updateExercise,
} from '../../services/exerciseService'
import {
  cancelExerciseAssignment,
  createExerciseAssignment,
  getAssignedPatientsForTherapist,
  getAssignmentsForTherapist,
  updateExerciseAssignment,
} from '../../services/patientManagementService'

const ASSIGNMENT_STATUS_TONES = {
  Assigned: 'blue',
  'In Progress': 'teal',
  Completed: 'emerald',
  Missed: 'amber',
  Cancelled: 'slate',
}

function isValidDateString(value) {
  if (!value || typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return (
    !Number.isNaN(dt.getTime()) &&
    dt.getFullYear() === y &&
    dt.getMonth() === m - 1 &&
    dt.getDate() === d
  )
}

function getTodayDateString() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function TherapistAssignmentsPage() {
  const { user, verificationStatus, isConfigured } = useAuth()
  const [searchParams] = useSearchParams()
  const initialExerciseId = searchParams.get('exerciseId') || ''
  const initialPatientId = searchParams.get('patientId') || ''
  const assignPanelRef = useRef(null)

  const [exercises, setExercises] = useState([])
  const [assignedPatients, setAssignedPatients] = useState([])
  const [assignments, setAssignments] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Library filters
  const [librarySearch, setLibrarySearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedDifficulty, setSelectedDifficulty] = useState('All')

  // Create / Edit / Delete Exercise modal & feedback
  const [modalOpen, setModalOpen] = useState(false)
  const [editingExercise, setEditingExercise] = useState(null)
  const [modalError, setModalError] = useState('')
  const [publishingExerciseId, setPublishingExerciseId] = useState(null)
  const [deletingExerciseId, setDeletingExerciseId] = useState(null)
  const [confirmDeleteExercise, setConfirmDeleteExercise] = useState(null)
  const [libraryActionError, setLibraryActionError] = useState('')
  const [libraryActionSuccess, setLibraryActionSuccess] = useState('')

  // Assign Exercise form
  const [assignForm, setAssignForm] = useState({
    patient_id: initialPatientId,
    exercise_id: initialExerciseId,
    target_repetitions: '10',
    target_duration: '10',
    scheduled_date: getTodayDateString(),
    instructions: '',
  })
  const [assignSubmitting, setAssignSubmitting] = useState(false)
  const [assignError, setAssignError] = useState('')
  const [assignSuccess, setAssignSuccess] = useState('')

  // Assignments management table filters & editing
  const [assignmentStatusFilter, setAssignmentStatusFilter] = useState('All')
  const [assignmentSearch, setAssignmentSearch] = useState('')
  const [editingAssignmentId, setEditingAssignmentId] = useState(null)
  const [editForm, setEditForm] = useState({
    target_repetitions: '',
    target_duration: '',
    scheduled_date: '',
    status: 'Assigned',
    instructions: '',
  })
  const [updatingAssignmentId, setUpdatingAssignmentId] = useState(null)
  const [tableError, setTableError] = useState('')

  const resolvedStatus = verificationStatus || VERIFICATION_STATUS.PENDING
  const isVerified = !isConfigured || resolvedStatus === VERIFICATION_STATUS.VERIFIED

  const loadWorkspaceData = useCallback(async () => {
    if (!isConfigured || !user?.id || !isVerified) {
      setExercises([])
      setAssignedPatients([])
      setAssignments([])
      return
    }

    setLoading(true)
    setError('')
    try {
      const [exercisesData, patientsData, assignmentsData] = await Promise.all([
        listExercises({ includeUnpublished: true }),
        getAssignedPatientsForTherapist(user.id),
        getAssignmentsForTherapist(user.id),
      ])

      setExercises(exercisesData)
      setAssignedPatients(patientsData)
      setAssignments(assignmentsData)

      const published = exercisesData.filter((ex) => ex.is_published)

      setAssignForm((prev) => {
        const nextPatientId =
          prev.patient_id && patientsData.some((p) => p.patient_id === prev.patient_id)
            ? prev.patient_id
            : patientsData[0]?.patient_id || ''

        const matchedExercise =
          published.find((ex) => ex.id === (prev.exercise_id || initialExerciseId)) ||
          published[0] ||
          null

        return {
          ...prev,
          patient_id: nextPatientId,
          exercise_id: matchedExercise?.id || '',
          target_repetitions: matchedExercise
            ? String(matchedExercise.repetitions ?? 10)
            : prev.target_repetitions,
          target_duration: matchedExercise
            ? String(matchedExercise.duration_minutes ?? 10)
            : prev.target_duration,
        }
      })
    } catch (err) {
      setError(err?.message || 'Unable to load exercise library and care plan assignments.')
    } finally {
      setLoading(false)
    }
  }, [isConfigured, user?.id, isVerified, initialExerciseId])

  useEffect(() => {
    loadWorkspaceData()
  }, [loadWorkspaceData])

  const publishedExercises = useMemo(
    () => exercises.filter((ex) => ex.is_published),
    [exercises]
  )

  const filteredLibrary = useMemo(() => {
    const q = librarySearch.trim().toLowerCase()
    return exercises.filter((ex) => {
      if (selectedCategory !== 'All' && ex.category !== selectedCategory) return false
      if (selectedDifficulty !== 'All' && ex.difficulty !== selectedDifficulty) return false
      if (!q) return true

      const haystack = [ex.title, ex.description, ex.category, ex.difficulty]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [exercises, librarySearch, selectedCategory, selectedDifficulty])

  const filteredAssignments = useMemo(() => {
    const q = assignmentSearch.trim().toLowerCase()
    return assignments.filter((item) => {
      if (assignmentStatusFilter !== 'All' && item.status !== assignmentStatusFilter) return false
      if (!q) return true

      const haystack = [
        item.patient_name,
        item.exercise?.title,
        item.exercise?.category,
        item.instructions,
        item.status,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [assignments, assignmentStatusFilter, assignmentSearch])

  function handleSelectExerciseForForm(exerciseId) {
    const chosen = publishedExercises.find((ex) => ex.id === exerciseId)
    setAssignForm((prev) => ({
      ...prev,
      exercise_id: exerciseId,
      target_repetitions: chosen ? String(chosen.repetitions ?? 10) : prev.target_repetitions,
      target_duration: chosen ? String(chosen.duration_minutes ?? 10) : prev.target_duration,
    }))
    setAssignError('')
    setAssignSuccess('')
  }

  function handleCardAssignClick(exercise) {
    if (!exercise.is_published) {
      setAssignError(
        `"${exercise.title}" is currently a draft. Publish it before assigning it to a patient.`
      )
      assignPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    handleSelectExerciseForForm(exercise.id)
    assignPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function openCreateExerciseModal() {
    setEditingExercise(null)
    setModalError('')
    setLibraryActionError('')
    setLibraryActionSuccess('')
    setModalOpen(true)
  }

  function openEditExerciseModal(exercise) {
    if (!exercise || exercise.created_by !== user?.id) return
    setEditingExercise(exercise)
    setModalError('')
    setLibraryActionError('')
    setLibraryActionSuccess('')
    setModalOpen(true)
  }

  async function handleSaveExercise(payload) {
    setModalError('')
    setLibraryActionError('')
    setLibraryActionSuccess('')
    try {
      if (editingExercise?.id) {
        const updated = await updateExercise(editingExercise.id, payload)
        setModalOpen(false)
        setEditingExercise(null)
        setLibraryActionSuccess(`Updated exercise "${updated?.title || payload.title}".`)
        await loadWorkspaceData()
      } else {
        const created = await createExercise(payload)
        setModalOpen(false)
        setLibraryActionSuccess(
          created?.is_published
            ? `Created and published "${created.title}" to the Exercise Library.`
            : `Saved "${created?.title || payload.title}" as an unpublished draft.`
        )
        await loadWorkspaceData()
        if (created?.is_published) {
          setAssignForm((prev) => ({
            ...prev,
            exercise_id: created.id,
            target_repetitions: String(created.repetitions ?? 10),
            target_duration: String(created.duration_minutes ?? 10),
          }))
        }
      }
    } catch (err) {
      setModalError(err?.message || 'Unable to save exercise.')
      throw err
    }
  }

  async function handleTogglePublish(exercise) {
    if (!exercise?.id || publishingExerciseId) return
    setPublishingExerciseId(exercise.id)
    setLibraryActionError('')
    setLibraryActionSuccess('')
    try {
      const nextPublished = !exercise.is_published
      await toggleExercisePublished(exercise.id, nextPublished)
      setLibraryActionSuccess(
        `"${exercise.title}" is now ${nextPublished ? 'published' : 'saved as a draft'}.`
      )
      await loadWorkspaceData()
    } catch (err) {
      setLibraryActionError(err?.message || 'Unable to update exercise publication status.')
    } finally {
      setPublishingExerciseId(null)
    }
  }

  async function handleConfirmDeleteExercise() {
    if (!confirmDeleteExercise?.id || deletingExerciseId) return
    const target = confirmDeleteExercise
    setDeletingExerciseId(target.id)
    setLibraryActionError('')
    setLibraryActionSuccess('')
    try {
      await deleteExercise(target.id)
      setConfirmDeleteExercise(null)
      setLibraryActionSuccess(`Deleted "${target.title}" from the Exercise Library.`)
      await loadWorkspaceData()
    } catch (err) {
      setConfirmDeleteExercise(null)
      setLibraryActionError(err?.message || 'Unable to delete exercise.')
    } finally {
      setDeletingExerciseId(null)
    }
  }

  async function handleAssignSubmit(event) {
    event.preventDefault()
    if (!user?.id || assignSubmitting) return

    setAssignError('')
    setAssignSuccess('')

    if (!assignForm.patient_id) {
      setAssignError('Please select an active assigned patient.')
      return
    }
    if (!assignForm.exercise_id) {
      setAssignError('Please select a published exercise.')
      return
    }
    const reps = Number(assignForm.target_repetitions)
    const duration = Number(assignForm.target_duration)
    if (!Number.isFinite(reps) || reps <= 0 || reps > 500) {
      setAssignError('Target repetitions must be between 1 and 500.')
      return
    }
    if (!Number.isFinite(duration) || duration <= 0 || duration > 180) {
      setAssignError('Target duration must be between 1 and 180 minutes.')
      return
    }
    if (!isValidDateString(assignForm.scheduled_date)) {
      setAssignError('Please enter a valid scheduled date.')
      return
    }

    setAssignSubmitting(true)
    try {
      await createExerciseAssignment({
        patient_id: assignForm.patient_id,
        therapist_id: user.id,
        exercise_id: assignForm.exercise_id,
        target_repetitions: Math.round(reps),
        target_duration: Math.round(duration),
        scheduled_date: assignForm.scheduled_date,
        instructions: assignForm.instructions,
      })
      setAssignForm((prev) => ({ ...prev, instructions: '' }))
      setAssignSuccess('Exercise assignment created and added to the patient care plan.')
      await loadWorkspaceData()
    } catch (err) {
      setAssignError(err?.message || 'Unable to assign exercise.')
    } finally {
      setAssignSubmitting(false)
    }
  }

  function startEditingAssignment(item) {
    setEditingAssignmentId(item.id)
    setTableError('')
    setEditForm({
      target_repetitions: String(item.target_repetitions ?? 10),
      target_duration: String(item.target_duration ?? 10),
      scheduled_date: item.scheduled_date || getTodayDateString(),
      status: item.status || 'Assigned',
      instructions: item.instructions || '',
    })
  }

  async function handleSaveAssignmentEdit(assignmentId) {
    if (!assignmentId || updatingAssignmentId) return

    const reps = Number(editForm.target_repetitions)
    const duration = Number(editForm.target_duration)
    if (!Number.isFinite(reps) || reps <= 0 || reps > 500) {
      setTableError('Target repetitions must be between 1 and 500.')
      return
    }
    if (!Number.isFinite(duration) || duration <= 0 || duration > 180) {
      setTableError('Target duration must be between 1 and 180 minutes.')
      return
    }
    if (!isValidDateString(editForm.scheduled_date)) {
      setTableError('Please enter a valid scheduled date.')
      return
    }

    setUpdatingAssignmentId(assignmentId)
    setTableError('')
    try {
      await updateExerciseAssignment(assignmentId, {
        target_repetitions: Math.round(reps),
        target_duration: Math.round(duration),
        scheduled_date: editForm.scheduled_date,
        status: editForm.status,
        instructions: editForm.instructions,
      })
      setEditingAssignmentId(null)
      await loadWorkspaceData()
    } catch (err) {
      setTableError(err?.message || 'Unable to save assignment updates.')
    } finally {
      setUpdatingAssignmentId(null)
    }
  }

  async function handleAssignmentStatus(assignmentId, nextStatus) {
    if (!assignmentId || updatingAssignmentId) return
    setUpdatingAssignmentId(assignmentId)
    setTableError('')
    try {
      if (nextStatus === 'Cancelled') {
        await cancelExerciseAssignment(assignmentId)
      } else {
        await updateExerciseAssignment(assignmentId, { status: nextStatus })
      }
      await loadWorkspaceData()
    } catch (err) {
      setTableError(err?.message || 'Unable to update assignment status.')
    } finally {
      setUpdatingAssignmentId(null)
    }
  }

  if (isConfigured && !isVerified) {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="Care Plans & Exercise Library"
          subtitle="Browse occupational therapy exercises and assign personalized care plans"
        />
        <Card className="border-slate-200/90 bg-slate-50/50">
          <CardBody className="flex flex-col items-center justify-center py-12 text-center">
            <Lock className="h-7 w-7 text-slate-500" />
            <h3 className="mt-3 font-display text-lg font-semibold text-slate-900">
              Care Plan Assignment Locked Until Verified
            </h3>
            <p className="mt-1 max-w-md text-xs text-slate-600">
              Your therapist license status is <strong>{resolvedStatus}</strong>. Exercise
              creation and patient assignment unlock automatically after admin approval.
            </p>
            <Link to={ROUTES.THERAPIST_DASHBOARD} className="mt-4">
              <Button variant="secondary" size="md">
                Back to Overview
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
        title="Exercise Library & Care Plan Assignments"
        subtitle="Browse the 7-category OT library, create custom exercises, prescribe targets to assigned patients, and track completions."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="teal"
              size="md"
              disabled={!isConfigured}
              onClick={openCreateExerciseModal}
            >
              <Plus className="h-4 w-4" />
              Create &amp; Publish Exercise
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={loadWorkspaceData}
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
          description="Connect VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to browse the Exercise Library, create exercises, and assign care plans."
        />
      )}

      {error && (
        <AlertBanner variant="error" message={error} onRetry={loadWorkspaceData} />
      )}

      {/* Assign Exercise Form Panel */}
      <div ref={assignPanelRef}>
        <Card className="border-sky-200/80">
          <CardHeader
            title="Assign Exercise to Assigned Patient"
            subtitle="Set individualized repetitions, duration, scheduled date, and clinical instructions"
            action={<Badge tone="blue">{assignedPatients.length} Active Patients</Badge>}
          />
          <CardBody>
            {assignedPatients.length === 0 ? (
              <div className="rounded-xl border border-dashed border-amber-200 bg-amber-50/50 px-4 py-6 text-center">
                <p className="text-sm font-semibold text-amber-950">
                  No active patients assigned to your account yet
                </p>
                <p className="mt-1 text-xs text-amber-800">
                  Row-Level Security permits exercise assignments only for patients linked to you in{' '}
                  <code className="font-mono">patient_therapists</code>. Ask an Admin to assign a
                  patient in Admin Console &rarr; Users.
                </p>
              </div>
            ) : publishedExercises.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No published exercises available yet.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Use &ldquo;Create &amp; Publish Exercise&rdquo; above to add an exercise to the
                  library.
                </p>
              </div>
            ) : (
              <form onSubmit={handleAssignSubmit} className="space-y-4">
                {assignError && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{assignError}</span>
                  </div>
                )}

                {assignSuccess && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{assignSuccess}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
                  <InputField
                    id="assign-patient"
                    as="select"
                    label="Assigned Patient *"
                    value={assignForm.patient_id}
                    onChange={(e) =>
                      setAssignForm((prev) => ({ ...prev, patient_id: e.target.value }))
                    }
                    options={assignedPatients.map((p) => ({
                      value: p.patient_id,
                      label: `${p.full_name}${p.rehab_focus ? ` — ${p.rehab_focus}` : ''}`,
                    }))}
                  />

                  <InputField
                    id="assign-exercise"
                    as="select"
                    label="Published Exercise *"
                    value={assignForm.exercise_id}
                    onChange={(e) => handleSelectExerciseForForm(e.target.value)}
                    className="lg:col-span-2"
                    options={publishedExercises.map((ex) => ({
                      value: ex.id,
                      label: `${ex.title} (${ex.category})`,
                    }))}
                  />

                  <InputField
                    id="assign-reps"
                    type="number"
                    min={1}
                    max={500}
                    label="Target Repetitions *"
                    value={assignForm.target_repetitions}
                    onChange={(e) =>
                      setAssignForm((prev) => ({ ...prev, target_repetitions: e.target.value }))
                    }
                    required
                  />

                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-2">
                    <InputField
                      id="assign-duration"
                      type="number"
                      min={1}
                      max={180}
                      label="Duration (m) *"
                      value={assignForm.target_duration}
                      onChange={(e) =>
                        setAssignForm((prev) => ({ ...prev, target_duration: e.target.value }))
                      }
                      required
                    />
                    <InputField
                      id="assign-date"
                      type="date"
                      label="Date *"
                      value={assignForm.scheduled_date}
                      onChange={(e) =>
                        setAssignForm((prev) => ({ ...prev, scheduled_date: e.target.value }))
                      }
                      required
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3 md:flex-row md:items-end">
                  <InputField
                    id="assign-instructions"
                    label="Personalized Instructions (Optional)"
                    placeholder="e.g., Perform 2 gentle sets after warm water soak; stop if thumb soreness > 3/10."
                    value={assignForm.instructions}
                    onChange={(e) =>
                      setAssignForm((prev) => ({ ...prev, instructions: e.target.value }))
                    }
                    className="flex-1"
                  />
                  <Button
                    type="submit"
                    variant="teal"
                    size="md"
                    disabled={assignSubmitting}
                    className="shrink-0"
                  >
                    {assignSubmitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    {assignSubmitting ? 'Assigning...' : 'Assign Exercise'}
                  </Button>
                </div>
              </form>
            )}
          </CardBody>
        </Card>
      </div>

      {/* 7-Category Exercise Library */}
      <Card>
        <CardHeader
          title="Occupational Therapy Exercise Library"
          subtitle="Browse 7 clinical categories, inspect demonstrations, or click Assign to prefill a patient prescription."
          action={
            <Badge tone="teal">
              <Dumbbell className="h-3.5 w-3.5" />
              {filteredLibrary.length} Exercises
            </Badge>
          }
        />
        <CardBody className="space-y-5">
          {libraryActionError && (
            <AlertBanner
              variant="error"
              compact
              message={libraryActionError}
              onDismiss={() => setLibraryActionError('')}
            />
          )}
          {libraryActionSuccess && (
            <AlertBanner
              variant="success"
              compact
              message={libraryActionSuccess}
              onDismiss={() => setLibraryActionSuccess('')}
            />
          )}
          {confirmDeleteExercise && (
            <div
              role="alertdialog"
              aria-labelledby="confirm-delete-exercise-title"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-950"
            >
              <div className="space-y-0.5">
                <p id="confirm-delete-exercise-title" className="font-semibold">
                  Delete &ldquo;{confirmDeleteExercise.title}&rdquo;?
                </p>
                <p className="text-rose-800">
                  Only unreferenced exercises can be deleted. If patients have assignments or
                  logged sessions for this exercise, unpublish it instead.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={Boolean(deletingExerciseId)}
                  onClick={() => setConfirmDeleteExercise(null)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  className="bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500"
                  disabled={Boolean(deletingExerciseId)}
                  onClick={handleConfirmDeleteExercise}
                >
                  {deletingExerciseId ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  {deletingExerciseId ? 'Deleting...' : 'Confirm Delete'}
                </Button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                placeholder="Search exercise title, description, or category..."
                aria-label="Search exercise library"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedDifficulty}
                onChange={(e) => setSelectedDifficulty(e.target.value)}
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
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['All', ...EXERCISE_CATEGORIES].map((cat) => {
              const active = selectedCategory === cat
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-sky-600 text-white'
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
              Loading exercise library...
            </div>
          ) : filteredLibrary.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 px-6 py-12 text-center">
              <Dumbbell className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                No exercises match your current filters
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Adjust the category, difficulty, or search filter, or create a new exercise.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredLibrary.map((exercise) => (
                <ExerciseCard
                  key={exercise.id}
                  exercise={exercise}
                  detailTo={`/therapist/exercises/${exercise.id}`}
                  onAssign={handleCardAssignClick}
                  showPublishStatus
                  onTogglePublish={
                    exercise.created_by === user?.id ? handleTogglePublish : undefined
                  }
                  publishLoading={publishingExerciseId === exercise.id}
                  onEdit={
                    exercise.created_by === user?.id ? openEditExerciseModal : undefined
                  }
                  onDelete={
                    exercise.created_by === user?.id
                      ? (ex) => {
                          setLibraryActionError('')
                          setLibraryActionSuccess('')
                          setConfirmDeleteExercise(ex)
                        }
                      : undefined
                  }
                  deleteLoading={deletingExerciseId === exercise.id}
                />
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Assignments Management Table */}
      <Card>
        <CardHeader
          title="Assignments Management"
          subtitle="Filter, review completion status, edit parameters, or cancel prescribed exercises"
          action={<Badge tone="blue">{filteredAssignments.length} Shown</Badge>}
        />
        <CardBody className="space-y-4">
          {tableError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {tableError}
            </div>
          )}

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={assignmentSearch}
                onChange={(e) => setAssignmentSearch(e.target.value)}
                placeholder="Search by patient or exercise..."
                aria-label="Search exercise assignments"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['All', ...ASSIGNMENT_STATUSES].map((status) => {
                const active = assignmentStatusFilter === status
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setAssignmentStatusFilter(status)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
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
              Loading assignments...
            </div>
          ) : filteredAssignments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center">
              <ClipboardList className="mx-auto h-6 w-6 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No assignments found in this view
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Assign an exercise above or switch status filters to review other prescriptions.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAssignments.map((item) => {
                const isEditing = editingAssignmentId === item.id
                const isUpdating = updatingAssignmentId === item.id

                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200/80 p-4 transition-colors hover:border-slate-300"
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/therapist/patients/${item.patient_id}`}
                            className="text-sm font-semibold text-sky-700 hover:underline"
                          >
                            {item.patient_name || 'Assigned Patient'}
                          </Link>
                          <span className="text-slate-300">&bull;</span>
                          <Link
                            to={`/therapist/exercises/${item.exercise_id}`}
                            className="text-sm font-semibold text-slate-900 hover:text-sky-700 hover:underline"
                          >
                            {item.exercise?.title || 'Rehab Exercise'}
                          </Link>
                          <Badge tone={ASSIGNMENT_STATUS_TONES[item.status] || 'slate'}>
                            {item.status}
                          </Badge>
                        </div>

                        <p className="text-xs text-slate-600">
                          {item.exercise?.category || 'General'} &bull; Target:{' '}
                          <strong>{item.target_repetitions} reps</strong>,{' '}
                          <strong>{item.target_duration} min</strong> &bull; Scheduled{' '}
                          <strong>{formatDate(item.scheduled_date)}</strong>
                        </p>

                        {item.instructions && (
                          <p className="text-xs text-slate-500">
                            <strong className="text-slate-700">Note:</strong> {item.instructions}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {!isEditing && (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={isUpdating}
                            onClick={() => startEditingAssignment(item)}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                        )}
                        {item.status !== 'Completed' && item.status !== 'Cancelled' && (
                          <Button
                            variant="soft"
                            size="sm"
                            disabled={isUpdating}
                            onClick={() => handleAssignmentStatus(item.id, 'Completed')}
                          >
                            Mark Completed
                          </Button>
                        )}
                        {item.status !== 'Cancelled' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isUpdating}
                            className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                            onClick={() => handleAssignmentStatus(item.id, 'Cancelled')}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancel
                          </Button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                          <InputField
                            id={`plan-edit-reps-${item.id}`}
                            type="number"
                            min={1}
                            label="Target Reps"
                            value={editForm.target_repetitions}
                            onChange={(e) =>
                              setEditForm((prev) => ({
                                ...prev,
                                target_repetitions: e.target.value,
                              }))
                            }
                          />
                          <InputField
                            id={`plan-edit-duration-${item.id}`}
                            type="number"
                            min={1}
                            label="Duration (min)"
                            value={editForm.target_duration}
                            onChange={(e) =>
                              setEditForm((prev) => ({
                                ...prev,
                                target_duration: e.target.value,
                              }))
                            }
                          />
                          <InputField
                            id={`plan-edit-date-${item.id}`}
                            type="date"
                            label="Scheduled Date"
                            value={editForm.scheduled_date}
                            onChange={(e) =>
                              setEditForm((prev) => ({
                                ...prev,
                                scheduled_date: e.target.value,
                              }))
                            }
                          />
                          <InputField
                            id={`plan-edit-status-${item.id}`}
                            as="select"
                            label="Status"
                            value={editForm.status}
                            onChange={(e) =>
                              setEditForm((prev) => ({ ...prev, status: e.target.value }))
                            }
                            options={ASSIGNMENT_STATUSES}
                          />
                        </div>

                        <InputField
                          id={`plan-edit-instructions-${item.id}`}
                          as="textarea"
                          label="Personalized Instructions"
                          value={editForm.instructions}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, instructions: e.target.value }))
                          }
                        />

                        <div className="flex flex-wrap justify-end gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setEditingAssignmentId(null)}
                            disabled={isUpdating}
                          >
                            <X className="h-3.5 w-3.5" />
                            Cancel Edit
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={isUpdating}
                            onClick={() => handleSaveAssignmentEdit(item.id)}
                          >
                            {isUpdating ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Save className="h-3.5 w-3.5" />
                            )}
                            Save Changes
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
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
    </div>
  )
}

export default TherapistAssignmentsPage
