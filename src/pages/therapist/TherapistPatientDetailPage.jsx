import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  Loader2,
  Lock,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Save,
  TrendingUp,
  User,
  X,
  XCircle,
} from 'lucide-react'
import { ProgressChartsPanel } from '../../components/rehab/ProgressChartsPanel'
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
  ASSIGNMENT_STATUSES,
  REHAB_FOCUS_AREAS,
  ROUTES,
  VERIFICATION_STATUS,
} from '../../lib/constants'
import { formatDate, formatDateTime } from '../../lib/formatters'
import { listExercises } from '../../services/exerciseService'
import {
  cancelExerciseAssignment,
  createExerciseAssignment,
  getPatientClinicalSummaryForTherapist,
  updateExerciseAssignment,
  updatePatientClinicalNotes,
} from '../../services/patientManagementService'

const ASSIGNMENT_STATUS_TONES = {
  Assigned: 'blue',
  'In Progress': 'teal',
  Completed: 'emerald',
  Missed: 'amber',
  Cancelled: 'slate',
}

const SESSION_STATUS_TONES = {
  Completed: 'emerald',
  'In Progress': 'blue',
  'Stopped Early': 'amber',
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

export function TherapistPatientDetailPage() {
  const { patientId } = useParams()
  const { user, verificationStatus, isConfigured } = useAuth()

  const [summary, setSummary] = useState(null)
  const [publishedExercises, setPublishedExercises] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Clinical notes editor state (rehabilitation_notes & rehab_focus only)
  const [rehabFocus, setRehabFocus] = useState('')
  const [rehabNotes, setRehabNotes] = useState('')
  const [savingNotes, setSavingNotes] = useState(false)
  const [notesError, setNotesError] = useState('')
  const [notesSuccess, setNotesSuccess] = useState('')

  // Quick assign exercise state
  const [assignForm, setAssignForm] = useState({
    exercise_id: '',
    target_repetitions: '10',
    target_duration: '10',
    scheduled_date: getTodayDateString(),
    instructions: '',
  })
  const [assigning, setAssigning] = useState(false)
  const [assignError, setAssignError] = useState('')
  const [assignSuccess, setAssignSuccess] = useState('')

  // Inline assignment editing state
  const [editingAssignmentId, setEditingAssignmentId] = useState(null)
  const [editForm, setEditForm] = useState({
    target_repetitions: '',
    target_duration: '',
    scheduled_date: '',
    status: 'Assigned',
    instructions: '',
  })
  const [updatingAssignmentId, setUpdatingAssignmentId] = useState(null)
  const [assignmentActionError, setAssignmentActionError] = useState('')

  const resolvedStatus = verificationStatus || VERIFICATION_STATUS.PENDING
  const isVerified = !isConfigured || resolvedStatus === VERIFICATION_STATUS.VERIFIED

  const loadPatientDetail = useCallback(async () => {
    if (!isConfigured || !user?.id || !patientId || !isVerified) {
      setSummary(null)
      return
    }

    setLoading(true)
    setError('')
    try {
      const [clinicalData, exercisesData] = await Promise.all([
        getPatientClinicalSummaryForTherapist(patientId, user.id),
        listExercises({ includeUnpublished: false }),
      ])

      setSummary(clinicalData)
      setPublishedExercises(exercisesData)

      setRehabFocus(clinicalData.patientProfile?.rehab_focus || '')
      setRehabNotes(clinicalData.patientProfile?.rehabilitation_notes || '')

      if (exercisesData.length > 0) {
        setAssignForm((prev) => {
          if (prev.exercise_id && exercisesData.some((ex) => ex.id === prev.exercise_id)) {
            return prev
          }
          const first = exercisesData[0]
          return {
            ...prev,
            exercise_id: first.id,
            target_repetitions: String(first.repetitions ?? 10),
            target_duration: String(first.duration_minutes ?? 10),
          }
        })
      }
    } catch (err) {
      setError(
        err?.message ||
          'Unable to load patient clinical summary. Ensure you have an active care relationship with this patient.'
      )
    } finally {
      setLoading(false)
    }
  }, [isConfigured, user?.id, patientId, isVerified])

  useEffect(() => {
    loadPatientDetail()
  }, [loadPatientDetail])

  const focusOptions = useMemo(() => {
    const base = ['', ...REHAB_FOCUS_AREAS]
    if (rehabFocus && !base.includes(rehabFocus)) {
      return [...base, rehabFocus]
    }
    return base
  }, [rehabFocus])

  function handleSelectAssignExercise(exerciseId) {
    const chosen = publishedExercises.find((ex) => ex.id === exerciseId)
    setAssignForm((prev) => ({
      ...prev,
      exercise_id: exerciseId,
      target_repetitions: chosen ? String(chosen.repetitions) : prev.target_repetitions,
      target_duration: chosen ? String(chosen.duration_minutes) : prev.target_duration,
    }))
    setAssignError('')
    setAssignSuccess('')
  }

  async function handleSaveClinicalNotes(event) {
    event.preventDefault()
    if (!patientId || savingNotes) return

    if (!canWriteClinical) {
      setNotesError(
        'Clinical notes are read-only because this care relationship is not active and has no scheduled appointment.'
      )
      return
    }
    if (!clinicalProfile) {
      setNotesError(
        'This patient does not have an initialized clinical profile record yet.'
      )
      return
    }

    setSavingNotes(true)
    setNotesError('')
    setNotesSuccess('')
    try {
      const updated = await updatePatientClinicalNotes(patientId, {
        rehab_focus: rehabFocus,
        rehabilitation_notes: rehabNotes,
      })
      setSummary((prev) => (prev ? { ...prev, patientProfile: updated } : prev))
      setNotesSuccess('Updated patient rehabilitation focus and clinical notes.')
    } catch (err) {
      setNotesError(err?.message || 'Unable to update patient clinical notes.')
    } finally {
      setSavingNotes(false)
    }
  }

  async function handleQuickAssign(event) {
    event.preventDefault()
    if (!user?.id || !patientId || assigning) return

    if (!canWriteClinical) {
      setAssignError(
        'Exercise prescribing is locked because this patient does not have an active care relationship or scheduled appointment.'
      )
      return
    }

    const reps = Number(assignForm.target_repetitions)
    const duration = Number(assignForm.target_duration)
    if (!assignForm.exercise_id) {
      setAssignError('Please select a published exercise.')
      return
    }
    if (!Number.isFinite(reps) || reps <= 0 || reps > 500) {
      setAssignError('Target repetitions must be between 1 and 500.')
      return
    }
    if (!Number.isFinite(duration) || duration <= 0 || duration > 180) {
      setAssignError('Target duration must be between 1 and 180 minutes.')
      return
    }
    if (!isValidDateString(assignForm.scheduled_date)) {
      setAssignError('Please choose a valid scheduled date.')
      return
    }

    setAssigning(true)
    setAssignError('')
    setAssignSuccess('')
    try {
      await createExerciseAssignment({
        patient_id: patientId,
        therapist_id: user.id,
        exercise_id: assignForm.exercise_id,
        target_repetitions: Math.round(reps),
        target_duration: Math.round(duration),
        scheduled_date: assignForm.scheduled_date,
        instructions: assignForm.instructions,
      })
      setAssignForm((prev) => ({ ...prev, instructions: '' }))
      setAssignSuccess('Exercise assigned to patient care plan.')
      await loadPatientDetail()
    } catch (err) {
      setAssignError(err?.message || 'Unable to create exercise assignment.')
    } finally {
      setAssigning(false)
    }
  }

  function startEditingAssignment(assignment) {
    if (!canWriteClinical) return
    setEditingAssignmentId(assignment.id)
    setAssignmentActionError('')
    setEditForm({
      target_repetitions: String(assignment.target_repetitions ?? 10),
      target_duration: String(assignment.target_duration ?? 10),
      scheduled_date: assignment.scheduled_date || getTodayDateString(),
      status: assignment.status || 'Assigned',
      instructions: assignment.instructions || '',
    })
  }

  async function handleSaveAssignmentEdit(assignmentId) {
    if (!assignmentId || updatingAssignmentId || !canWriteClinical) return

    const reps = Number(editForm.target_repetitions)
    const duration = Number(editForm.target_duration)
    if (!Number.isFinite(reps) || reps <= 0 || reps > 500) {
      setAssignmentActionError('Target repetitions must be between 1 and 500.')
      return
    }
    if (!Number.isFinite(duration) || duration <= 0 || duration > 180) {
      setAssignmentActionError('Target duration must be between 1 and 180 minutes.')
      return
    }
    if (!isValidDateString(editForm.scheduled_date)) {
      setAssignmentActionError('Please enter a valid scheduled date.')
      return
    }

    setUpdatingAssignmentId(assignmentId)
    setAssignmentActionError('')
    try {
      await updateExerciseAssignment(assignmentId, {
        target_repetitions: Math.round(reps),
        target_duration: Math.round(duration),
        scheduled_date: editForm.scheduled_date,
        status: editForm.status,
        instructions: editForm.instructions,
      })
      setEditingAssignmentId(null)
      await loadPatientDetail()
    } catch (err) {
      setAssignmentActionError(err?.message || 'Unable to update assignment.')
    } finally {
      setUpdatingAssignmentId(null)
    }
  }

  async function handleQuickStatusChange(assignmentId, nextStatus) {
    if (!assignmentId || updatingAssignmentId || !canWriteClinical) return
    setUpdatingAssignmentId(assignmentId)
    setAssignmentActionError('')
    try {
      if (nextStatus === 'Cancelled') {
        await cancelExerciseAssignment(assignmentId)
      } else {
        await updateExerciseAssignment(assignmentId, { status: nextStatus })
      }
      await loadPatientDetail()
    } catch (err) {
      setAssignmentActionError(err?.message || 'Unable to update assignment status.')
    } finally {
      setUpdatingAssignmentId(null)
    }
  }

  if (isConfigured && !isVerified) {
    return (
      <div className="space-y-6">
        <Link
          to={ROUTES.THERAPIST_DASHBOARD}
          className="inline-flex items-center gap-2 text-sm font-medium text-sky-700 hover:text-sky-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Therapist Overview
        </Link>
        <Card className="border-slate-200/90 bg-slate-50/50">
          <CardBody className="flex flex-col items-center justify-center py-12 text-center">
            <Lock className="h-7 w-7 text-slate-500" />
            <h3 className="mt-3 font-display text-lg font-semibold text-slate-900">
              Patient Chart Locked Until License Verification
            </h3>
            <p className="mt-1 max-w-md text-xs text-slate-600">
              Verified therapist status is required before viewing individual patient records.
            </p>
          </CardBody>
        </Card>
      </div>
    )
  }

  if (!isConfigured) {
    return (
      <div className="space-y-6">
        <Link
          to={ROUTES.THERAPIST_PATIENTS}
          className="inline-flex items-center gap-2 text-sm font-medium text-sky-700 hover:text-sky-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Assigned Patients
        </Link>
        <IntegrationBanner
          mode="supabase"
          title="Supabase Not Configured"
          description="Connect VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to view patient clinical charts and assign exercises."
        />
      </div>
    )
  }

  const patientProfile = summary?.profile
  const clinicalProfile = summary?.patientProfile
  const relationshipStatus = summary?.relationshipStatus ?? null
  const canWriteClinical = summary?.canWriteClinical ?? false
  const assignments = summary?.assignments ?? []
  const sessions = summary?.sessions ?? []
  const progressRows = summary?.progress ?? []
  const metrics = summary?.metrics

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={ROUTES.THERAPIST_PATIENTS}
          className="inline-flex items-center gap-2 text-sm font-medium text-sky-700 hover:text-sky-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Assigned Patients
        </Link>

        <Button variant="secondary" size="sm" onClick={loadPatientDetail} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Chart
        </Button>
      </div>

      {error && (
        <AlertBanner variant="error" message={error} onRetry={loadPatientDetail} />
      )}

      {loading && !summary ? (
        <div className="flex min-h-64 items-center justify-center gap-2.5 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-sky-600" />
          Loading patient clinical chart...
        </div>
      ) : !patientProfile ? (
        <Card>
          <CardBody className="py-12 text-center">
            <User className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-base font-semibold text-slate-900">
              {relationshipStatus === 'paused' || relationshipStatus === 'completed'
                ? `Patient chart restricted (${relationshipStatus} relationship)`
                : 'Patient profile unavailable'}
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              {relationshipStatus === 'paused' || relationshipStatus === 'completed'
                ? `This care relationship is marked "${relationshipStatus}" with no active or completed appointment granting chart access.`
                : 'You may not have an active care relationship or appointment with this patient.'}
            </p>
          </CardBody>
        </Card>
      ) : (
        <>
          <SectionHeader
            title={patientProfile.full_name || 'Assigned Patient'}
            subtitle={clinicalProfile?.rehab_focus || 'Occupational Therapy Rehabilitation Patient'}
            action={
              <div className="flex flex-wrap items-center gap-2">
                {canWriteClinical ? (
                  <Badge tone={relationshipStatus === 'active' ? 'teal' : 'blue'}>
                    {relationshipStatus === 'active'
                      ? 'Active Care Plan'
                      : 'Appointment-Scoped Access'}
                  </Badge>
                ) : (
                  <Badge tone="amber">
                    <Lock className="h-3 w-3" />
                    Read-Only ({relationshipStatus || 'historical'})
                  </Badge>
                )}
                {canWriteClinical && (
                  <Link to={`${ROUTES.THERAPIST_PLANS}?patientId=${patientId}`}>
                    <Button variant="primary" size="md">
                      <ClipboardList className="h-4 w-4" />
                      Full Care Plan Library
                    </Button>
                  </Link>
                )}
              </div>
            }
          />

          {!canWriteClinical && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs leading-relaxed text-amber-950"
            >
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>
                <strong>Historical Read-Only View:</strong> This care relationship is{' '}
                <strong>{relationshipStatus || 'inactive'}</strong> and has no scheduled or
                rescheduled appointment. Clinical notes, new prescriptions, and assignment updates
                are disabled.
              </span>
            </div>
          )}

          {/* KPI Summary */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Assigned Exercises"
              value={metrics?.totalAssignments ?? 0}
              helper={`${metrics?.pendingAssignmentsCount ?? 0} active / pending`}
              icon={ClipboardList}
              accent="blue"
            />
            <StatCard
              label="Completed Tasks"
              value={metrics?.completedAssignmentsCount ?? 0}
              helper={`${metrics?.weeklyCompletionRate ?? 0}% weekly completion`}
              icon={CheckCircle2}
              accent="emerald"
            />
            <StatCard
              label="Logged Sessions"
              value={metrics?.totalSessions ?? 0}
              helper={`${metrics?.totalMinutesCompleted ?? 0} total minutes logged`}
              icon={Activity}
              accent="teal"
            />
            <StatCard
              label="Avg Progress Score"
              value={`${metrics?.averageProgressPercentage ?? 0}%`}
              helper="From patient_progress logs"
              icon={TrendingUp}
              accent="amber"
            />
          </div>

          {/* Patient Profile + Clinical Notes Editor & Quick Assign */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader
                title="Patient Demographics & Clinical Focus"
                subtitle="Authorized clinicians may update rehabilitation focus and clinical notes"
              />
              <CardBody className="space-y-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Contact
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-800">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      {patientProfile.email || 'No email'}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {patientProfile.phone || 'No phone listed'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Date of Birth &amp; Emergency
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-800">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      DOB: {formatDate(clinicalProfile?.date_of_birth, 'Not provided')}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Emergency: {clinicalProfile?.emergency_contact || 'Not listed'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:col-span-2">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Referring Clinic
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-800">
                      <Building2 className="h-3.5 w-3.5 text-slate-400" />
                      {clinicalProfile?.referring_clinic || 'Not specified'}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={handleSaveClinicalNotes}
                  className="space-y-4 border-t border-slate-100 pt-4"
                >
                  {canWriteClinical && !clinicalProfile && (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      This patient has not initialized their patient profile record yet. Clinical
                      notes cannot be saved until the patient profile exists.
                    </p>
                  )}

                  <InputField
                    id="therapist-patient-rehab-focus"
                    as="select"
                    label="Primary Rehabilitation Focus"
                    value={rehabFocus}
                    onChange={(e) => {
                      setRehabFocus(e.target.value)
                      setNotesSuccess('')
                    }}
                    disabled={!canWriteClinical || !clinicalProfile || savingNotes}
                    options={focusOptions.map((area) => ({
                      value: area,
                      label: area || 'Select focus area...',
                    }))}
                  />

                  <InputField
                    id="therapist-patient-rehab-notes"
                    as="textarea"
                    label="Clinical Rehabilitation Notes"
                    value={rehabNotes}
                    onChange={(e) => {
                      setRehabNotes(e.target.value)
                      setNotesSuccess('')
                    }}
                    disabled={!canWriteClinical || !clinicalProfile || savingNotes}
                    placeholder="Document rehabilitation goals, precautions, and home program adjustments..."
                    helper="Therapist updates are scoped strictly to rehab_focus and rehabilitation_notes."
                  />

                  {notesError && (
                    <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {notesError}
                    </p>
                  )}
                  {notesSuccess && (
                    <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                      {notesSuccess}
                    </p>
                  )}

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      disabled={!canWriteClinical || !clinicalProfile || savingNotes}
                    >
                      {savingNotes ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      {savingNotes ? 'Saving Notes...' : 'Save Clinical Notes'}
                    </Button>
                  </div>
                </form>
              </CardBody>
            </Card>

            {/* Quick Assign Exercise Panel */}
            <Card className="lg:col-span-5">
              <CardHeader
                title="Quick Assign Exercise"
                subtitle="Prescribe a published exercise directly to this patient"
              />
              <CardBody>
                {!canWriteClinical ? (
                  <div className="rounded-xl border border-dashed border-amber-200 bg-amber-50/50 px-4 py-8 text-center">
                    <Lock className="mx-auto h-6 w-6 text-amber-600" />
                    <p className="mt-2 text-sm font-medium text-amber-950">
                      Exercise Prescriptions Locked
                    </p>
                    <p className="mt-1 text-xs text-amber-800">
                      Prescribing new exercises requires an active care relationship or a scheduled
                      appointment with this patient.
                    </p>
                  </div>
                ) : publishedExercises.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
                    <p className="text-sm font-medium text-slate-700">
                      No published exercises available
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Create and publish an exercise in Care Plans first.
                    </p>
                    <Link to={ROUTES.THERAPIST_PLANS} className="mt-3 inline-block">
                      <Button variant="secondary" size="sm">
                        Go to Exercise Library
                      </Button>
                    </Link>
                  </div>
                ) : (
                  <form onSubmit={handleQuickAssign} className="space-y-4">
                    <InputField
                      id="quick-assign-exercise"
                      as="select"
                      label="Published Exercise *"
                      value={assignForm.exercise_id}
                      onChange={(e) => handleSelectAssignExercise(e.target.value)}
                      options={publishedExercises.map((ex) => ({
                        value: ex.id,
                        label: `${ex.title} (${ex.category})`,
                      }))}
                    />

                    <div className="grid grid-cols-2 gap-3">
                      <InputField
                        id="quick-assign-reps"
                        type="number"
                        min={1}
                        max={500}
                        label="Target Reps *"
                        value={assignForm.target_repetitions}
                        onChange={(e) =>
                          setAssignForm((prev) => ({
                            ...prev,
                            target_repetitions: e.target.value,
                          }))
                        }
                        required
                      />
                      <InputField
                        id="quick-assign-duration"
                        type="number"
                        min={1}
                        max={180}
                        label="Duration (min) *"
                        value={assignForm.target_duration}
                        onChange={(e) =>
                          setAssignForm((prev) => ({
                            ...prev,
                            target_duration: e.target.value,
                          }))
                        }
                        required
                      />
                    </div>

                    <InputField
                      id="quick-assign-date"
                      type="date"
                      label="Scheduled Date *"
                      value={assignForm.scheduled_date}
                      onChange={(e) =>
                        setAssignForm((prev) => ({
                          ...prev,
                          scheduled_date: e.target.value,
                        }))
                      }
                      required
                    />

                    <InputField
                      id="quick-assign-instructions"
                      as="textarea"
                      label="Personalized Therapist Instructions"
                      placeholder="Add patient-specific pacing, grip cues, or comfort limits..."
                      value={assignForm.instructions}
                      onChange={(e) =>
                        setAssignForm((prev) => ({
                          ...prev,
                          instructions: e.target.value,
                        }))
                      }
                    />

                    {assignError && (
                      <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                        {assignError}
                      </p>
                    )}
                    {assignSuccess && (
                      <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                        {assignSuccess}
                      </p>
                    )}

                    <Button
                      type="submit"
                      variant="teal"
                      size="md"
                      className="w-full"
                      disabled={assigning}
                    >
                      {assigning ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      {assigning ? 'Assigning...' : 'Assign Exercise to Patient'}
                    </Button>
                  </form>
                )}
              </CardBody>
            </Card>
          </div>

          {/* Progress Charts Panel */}
          <ProgressChartsPanel
            metrics={metrics}
            assignments={assignments}
            sessions={sessions}
            progressRows={progressRows}
            title={`${patientProfile.full_name}'s Rehabilitation Progress`}
          />

          {/* Exercise Assignments with Status & Edit/Cancel Controls */}
          <Card>
            <CardHeader
              title="Prescribed Exercise Assignments"
              subtitle="Edit targets, update status, or cancel prescribed exercises"
              action={<Badge tone="blue">{assignments.length} Total</Badge>}
            />
            <CardBody className="space-y-4">
              {assignmentActionError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {assignmentActionError}
                </div>
              )}

              {assignments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
                  No exercises have been assigned to this patient yet. Use the Quick Assign panel
                  above to prescribe an exercise.
                </div>
              ) : (
                <div className="space-y-3">
                  {assignments.map((item) => {
                    const isEditing = editingAssignmentId === item.id
                    const isUpdating = updatingAssignmentId === item.id

                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200/80 p-4"
                      >
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                to={`/therapist/exercises/${item.exercise_id}`}
                                className="text-sm font-semibold text-slate-900 hover:text-sky-700 hover:underline"
                              >
                                {item.exercise?.title || 'Rehabilitation Exercise'}
                              </Link>
                              <Badge tone={ASSIGNMENT_STATUS_TONES[item.status] || 'slate'}>
                                {item.status}
                              </Badge>
                              {item.exercise?.category && (
                                <Badge tone="slate">{item.exercise.category}</Badge>
                              )}
                            </div>

                            <p className="text-xs text-slate-600">
                              Target: <strong>{item.target_repetitions} reps</strong> •{' '}
                              <strong>{item.target_duration} min</strong> • Scheduled{' '}
                              <strong>{formatDate(item.scheduled_date)}</strong>
                            </p>

                            {item.instructions && (
                              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                                <strong>Instructions:</strong> {item.instructions}
                              </p>
                            )}
                          </div>

                          {canWriteClinical && (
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
                                  onClick={() => handleQuickStatusChange(item.id, 'Completed')}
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
                                  onClick={() => handleQuickStatusChange(item.id, 'Cancelled')}
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Cancel
                                </Button>
                              )}
                            </div>
                          )}
                        </div>

                        {isEditing && (
                          <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                              <InputField
                                id={`edit-reps-${item.id}`}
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
                                id={`edit-duration-${item.id}`}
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
                                id={`edit-date-${item.id}`}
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
                                id={`edit-status-${item.id}`}
                                as="select"
                                label="Status"
                                value={editForm.status}
                                onChange={(e) =>
                                  setEditForm((prev) => ({
                                    ...prev,
                                    status: e.target.value,
                                  }))
                                }
                                options={ASSIGNMENT_STATUSES}
                              />
                            </div>

                            <InputField
                              id={`edit-instructions-${item.id}`}
                              as="textarea"
                              label="Personalized Instructions"
                              value={editForm.instructions}
                              onChange={(e) =>
                                setEditForm((prev) => ({
                                  ...prev,
                                  instructions: e.target.value,
                                }))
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
                                Discard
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
                                Save Assignment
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

          {/* Exercise Session History with Patient Notes */}
          <Card>
            <CardHeader
              title="Exercise Session History"
              subtitle="Self-reported sessions and feedback notes logged by the patient"
              action={<Badge tone="teal">{sessions.length} Sessions</Badge>}
            />
            <CardBody>
              {sessions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
                  No exercise sessions have been logged by this patient yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {sessions.map((session) => (
                    <div
                      key={session.id}
                      className="rounded-xl border border-slate-200/80 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {session.exercise?.title || 'Rehabilitation Exercise'}
                          </p>
                          <p className="text-xs text-slate-500">
                            {session.exercise?.category || 'General'} • Logged{' '}
                            {formatDateTime(session.completed_at, 'Unknown')}
                          </p>
                        </div>
                        <Badge tone={SESSION_STATUS_TONES[session.completion_status] || 'slate'}>
                          {session.completion_status}
                        </Badge>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-slate-700">
                        <span>
                          <strong>{session.completed_repetitions}</strong> repetitions completed
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          <strong>{session.completed_duration}</strong> min
                        </span>
                      </div>

                      {session.patient_notes ? (
                        <p className="mt-2.5 rounded-lg bg-sky-50/70 px-3 py-2 text-xs text-slate-700">
                          <strong>Patient Note:</strong> {session.patient_notes}
                        </p>
                      ) : (
                        <p className="mt-2 text-xs italic text-slate-400">
                          No patient notes submitted for this session.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </>
      )}
    </div>
  )
}

export default TherapistPatientDetailPage
