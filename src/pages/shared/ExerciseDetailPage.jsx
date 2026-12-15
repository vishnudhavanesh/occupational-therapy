import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  ExternalLink,
  Info,
  Loader2,
  Lock,
  Pause,
  Play,
  PlayCircle,
  Repeat,
  RotateCcw,
} from 'lucide-react'
import { CameraMovementMonitor } from '../../components/rehab/CameraMovementMonitor'
import { RehabAssistantPanel } from '../../components/rehab/RehabAssistantPanel'
import { SafetyPrecautionsBanner } from '../../components/rehab/SafetyPrecautionsBanner'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { InputField } from '../../components/ui/InputField'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { useAuth } from '../../context/AuthContext'
import {
  ROLES,
  ROUTES,
  SESSION_COMPLETION_STATUSES,
  VERIFICATION_STATUS,
} from '../../lib/constants'
import { isSafeHttpUrl } from '../../lib/formatters'
import {
  getExerciseById,
  getMyBookmarkedExerciseIds,
  toggleBookmark,
} from '../../services/exerciseService'
import {
  getAssignmentsForPatient,
  logExerciseSession,
} from '../../services/patientManagementService'

const DIFFICULTY_TONES = {
  beginner: 'teal',
  moderate: 'amber',
  advanced: 'rose',
}

function isDirectVideoFile(url) {
  if (!isSafeHttpUrl(url)) return false
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url)
}

function getSafeVideoEmbedUrl(url) {
  if (!isSafeHttpUrl(url)) return null
  try {
    const parsed = new URL(url.trim())
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase()

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] || ''
      if (/^[A-Za-z0-9_-]{6,20}$/.test(id)) {
        return `https://www.youtube-nocookie.com/embed/${id}`
      }
      return null
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const parts = parsed.pathname.split('/').filter(Boolean)
      let id = ''
      if (parsed.pathname === '/watch') {
        id = parsed.searchParams.get('v') || ''
      } else if (parts[0] === 'embed' || parts[0] === 'shorts') {
        id = parts[1] || ''
      }
      if (/^[A-Za-z0-9_-]{6,20}$/.test(id)) {
        return `https://www.youtube-nocookie.com/embed/${id}`
      }
      return null
    }

    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const parts = parsed.pathname.split('/').filter(Boolean)
      const id = host === 'player.vimeo.com' && parts[0] === 'video' ? parts[1] || '' : parts[0] || ''
      if (/^[0-9]{4,15}$/.test(id)) {
        return `https://player.vimeo.com/video/${id}`
      }
      return null
    }
  } catch {
    return null
  }
  return null
}

function formatTimer(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function ExerciseDetailPage() {
  const { exerciseId } = useParams()
  const [searchParams] = useSearchParams()
  const assignmentId = searchParams.get('assignmentId')
  const { user, role, roleProfile, verificationStatus, isConfigured } = useAuth()
  const resolvedVerificationStatus = verificationStatus || VERIFICATION_STATUS.PENDING
  const isVerifiedTherapist =
    !isConfigured ||
    role !== ROLES.THERAPIST ||
    resolvedVerificationStatus === VERIFICATION_STATUS.VERIFIED

  const [exercise, setExercise] = useState(null)
  const [assignment, setAssignment] = useState(null)
  const [assignmentMismatch, setAssignmentMismatch] = useState('')
  const [bookmarked, setBookmarked] = useState(false)
  const [bookmarkLoading, setBookmarkLoading] = useState(false)
  const [bookmarkError, setBookmarkError] = useState('')
  const [thumbnailError, setThumbnailError] = useState(false)
  const [activeStep, setActiveStep] = useState(0)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Timer state for patient session logging
  const [timerRunning, setTimerRunning] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)

  // Session log form state
  const [completedReps, setCompletedReps] = useState('')
  const [completedDuration, setCompletedDuration] = useState('')
  const [durationManuallyEdited, setDurationManuallyEdited] = useState(false)
  const [completionStatus, setCompletionStatus] = useState('Completed')
  const [patientNotes, setPatientNotes] = useState('')
  const [logging, setLogging] = useState(false)
  const [logError, setLogError] = useState('')
  const [logSuccess, setLogSuccess] = useState('')

  const backRoute = useMemo(() => {
    if (role === ROLES.THERAPIST) {
      return isVerifiedTherapist ? ROUTES.THERAPIST_PLANS : ROUTES.THERAPIST_DASHBOARD
    }
    if (role === ROLES.ADMIN) return ROUTES.ADMIN_CLINICS
    return ROUTES.PATIENT_PROGRAM
  }, [role, isVerifiedTherapist])

  const backLabel = useMemo(() => {
    if (role === ROLES.THERAPIST) {
      return isVerifiedTherapist ? 'Back to Care Plans & Library' : 'Back to Therapist Overview'
    }
    if (role === ROLES.ADMIN) return 'Back to Exercise Governance'
    return 'Back to Exercise Library'
  }, [role, isVerifiedTherapist])

  const loadDetail = useCallback(async () => {
    if (!isConfigured || !exerciseId) {
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')
    setBookmarkError('')
    setAssignmentMismatch('')
    setThumbnailError(false)
    setActiveStep(0)
    try {
      const exerciseData = await getExerciseById(exerciseId)
      setExercise(exerciseData)

      if (role === ROLES.PATIENT && user?.id && exerciseData) {
        const [bookmarkIds, patientAssignments] = await Promise.all([
          getMyBookmarkedExerciseIds(user.id),
          assignmentId ? getAssignmentsForPatient(user.id) : Promise.resolve([]),
        ])

        setBookmarked(bookmarkIds.includes(exerciseData.id))

        let matchedAssignment = null
        if (assignmentId) {
          matchedAssignment =
            patientAssignments.find(
              (item) => item.id === assignmentId && item.exercise_id === exerciseData.id
            ) ?? null

          if (!matchedAssignment) {
            setAssignmentMismatch(
              'The requested assignment link does not match this exercise or is no longer assigned to you. You can still log a self-guided session below.'
            )
          }
        }
        setAssignment(matchedAssignment)

        setCompletedReps(
          String(matchedAssignment?.target_repetitions ?? exerciseData.repetitions ?? 10)
        )
        setCompletedDuration(
          String(matchedAssignment?.target_duration ?? exerciseData.duration_minutes ?? 5)
        )
        setDurationManuallyEdited(false)
      }
    } catch (err) {
      setError(err?.message || 'Unable to load exercise details.')
    } finally {
      setLoading(false)
    }
  }, [isConfigured, exerciseId, role, user?.id, assignmentId])

  useEffect(() => {
    loadDetail()
  }, [loadDetail])

  useEffect(() => {
    if (!timerRunning) return undefined
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1)
    }, 1000)
    return () => window.clearInterval(interval)
  }, [timerRunning])

  const handleToggleTimer = () => {
    if (timerRunning) {
      setTimerRunning(false)
      if (elapsedSeconds > 0 && !durationManuallyEdited) {
        const roundedMinutes = Math.max(1, Math.round(elapsedSeconds / 60))
        setCompletedDuration(String(roundedMinutes))
      }
    } else {
      setTimerRunning(true)
    }
  }

  const handleResetTimer = () => {
    setTimerRunning(false)
    setElapsedSeconds(0)
    setDurationManuallyEdited(false)
    if (assignment?.target_duration ?? exercise?.duration_minutes) {
      setCompletedDuration(String(assignment?.target_duration ?? exercise.duration_minutes))
    }
  }

  const handleToggleBookmark = async () => {
    if (!user?.id || !exercise?.id) return
    setBookmarkLoading(true)
    setBookmarkError('')
    try {
      const next = await toggleBookmark(user.id, exercise.id, bookmarked)
      setBookmarked(next)
    } catch (err) {
      setBookmarkError(err?.message || 'Unable to update bookmark.')
    } finally {
      setBookmarkLoading(false)
    }
  }

  const handleLogSession = async (event) => {
    event.preventDefault()
    if (!user?.id || !exercise?.id) return

    setLogError('')
    setLogSuccess('')

    const repsNum = Number(completedReps)
    const timerMinutes =
      elapsedSeconds > 0 ? Math.max(1, Math.round(elapsedSeconds / 60)) : null

    let durationNum
    if (timerMinutes !== null && (timerRunning || !durationManuallyEdited || completedDuration === '')) {
      durationNum = timerMinutes
      setCompletedDuration(String(timerMinutes))
    } else {
      durationNum = completedDuration !== '' ? Number(completedDuration) : 0
    }

    if (!Number.isFinite(repsNum) || repsNum < 0 || repsNum > 1000) {
      setLogError('Please enter completed repetitions between 0 and 1000.')
      return
    }
    if (!Number.isFinite(durationNum) || durationNum < 0 || durationNum > 240) {
      setLogError('Please enter a duration between 0 and 240 minutes.')
      return
    }
    if (!SESSION_COMPLETION_STATUSES.includes(completionStatus)) {
      setLogError('Please select a valid completion status.')
      return
    }

    const validAssignmentId =
      assignment?.id && assignment.exercise_id === exercise.id ? assignment.id : null

    setLogging(true)
    setTimerRunning(false)
    try {
      await logExerciseSession({
        patient_id: user.id,
        assignment_id: validAssignmentId,
        exercise_id: exercise.id,
        completed_repetitions: Math.round(repsNum),
        completed_duration: Math.round(durationNum),
        completion_status: completionStatus,
        patient_notes: patientNotes,
      })

      setLogSuccess(
        validAssignmentId
          ? 'Session logged to your care record and linked assignment status updated.'
          : 'Exercise session logged to your personal rehabilitation record.'
      )
      setPatientNotes('')
      setElapsedSeconds(0)
      setDurationManuallyEdited(false)
      if (validAssignmentId) {
        await loadDetail()
      }
    } catch (err) {
      setLogError(err?.message || 'Unable to save your exercise session.')
    } finally {
      setLogging(false)
    }
  }

  if (!isConfigured) {
    return (
      <div className="space-y-6">
        <Link
          to={backRoute}
          className="inline-flex items-center gap-2 text-sm font-medium text-sky-700 hover:text-sky-800"
        >
          <ArrowLeft className="h-4 w-4" />
          {backLabel}
        </Link>
        <IntegrationBanner
          title="Supabase Not Configured"
          description="Connect VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file to view exercise details and log sessions."
        />
      </div>
    )
  }

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2.5 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
        Loading exercise guidance...
      </div>
    )
  }

  if (error || !exercise) {
    return (
      <div className="space-y-6">
        <Link
          to={backRoute}
          className="inline-flex items-center gap-2 text-sm font-medium text-sky-700 hover:text-sky-800"
        >
          <ArrowLeft className="h-4 w-4" />
          {backLabel}
        </Link>
        <Card>
          <CardBody className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <AlertCircle className="h-8 w-8 text-rose-500" />
            <p className="text-base font-semibold text-slate-900">
              {error || 'Exercise not found'}
            </p>
            <p className="max-w-md text-xs text-slate-500">
              This exercise may be unpublished or unavailable for your account.
            </p>
            <Link to={backRoute}>
              <Button variant="secondary" size="md">
                {backLabel}
              </Button>
            </Link>
          </CardBody>
        </Card>
      </div>
    )
  }

  const safeVideoUrl = isSafeHttpUrl(exercise.video_url) ? exercise.video_url : null
  const safeVideoEmbedUrl = getSafeVideoEmbedUrl(safeVideoUrl)
  const safeThumbnailUrl =
    !thumbnailError && isSafeHttpUrl(exercise.thumbnail_url) ? exercise.thumbnail_url : null
  const instructionsList = exercise.instructions ?? []
  const clampedStep =
    instructionsList.length > 0 ? Math.min(activeStep, instructionsList.length - 1) : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={backRoute}
          className="inline-flex items-center gap-2 text-sm font-medium text-sky-700 hover:text-sky-800"
        >
          <ArrowLeft className="h-4 w-4" />
          {backLabel}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {role === ROLES.PATIENT && (
            <Button
              variant={bookmarked ? 'teal' : 'secondary'}
              size="md"
              onClick={handleToggleBookmark}
              disabled={bookmarkLoading}
            >
              {bookmarkLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-current' : ''}`} />
              )}
              {bookmarked ? 'Bookmarked' : 'Bookmark Exercise'}
            </Button>
          )}

          {role === ROLES.THERAPIST && isVerifiedTherapist && (
            <Link to={`${ROUTES.THERAPIST_PLANS}?exerciseId=${exercise.id}`}>
              <Button variant="teal" size="md">
                <ClipboardList className="h-4 w-4" />
                Assign in Care Plans
              </Button>
            </Link>
          )}
        </div>
      </div>

      <SectionHeader
        title={exercise.title}
        subtitle={exercise.description}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="teal">{exercise.category}</Badge>
            <Badge tone={DIFFICULTY_TONES[exercise.difficulty] || 'slate'}>
              {exercise.difficulty}
            </Badge>
            {!exercise.is_published && <Badge tone="amber">Draft</Badge>}
          </div>
        }
      />

      {bookmarkError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{bookmarkError}</span>
        </div>
      )}

      {assignmentMismatch && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>{assignmentMismatch}</span>
        </div>
      )}

      {assignment && (
        <Card className="border-teal-200 bg-teal-50/50">
          <CardBody className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="teal">Personalized Therapist Assignment</Badge>
                <Badge tone="blue">{assignment.status}</Badge>
              </div>
              <p className="text-sm font-semibold text-slate-900">
                Target: {assignment.target_repetitions} reps • {assignment.target_duration} min
                {assignment.scheduled_date ? ` • Scheduled ${assignment.scheduled_date}` : ''}
              </p>
              {assignment.instructions && (
                <p className="text-xs leading-relaxed text-slate-700">
                  <strong>Therapist Note:</strong> {assignment.instructions}
                </p>
              )}
            </div>
            {assignment.therapist_name && (
              <p className="text-xs font-medium text-slate-600">
                Assigned by {assignment.therapist_name}
              </p>
            )}
          </CardBody>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Demonstration Media, Instructions & Safety */}
        <div className="space-y-6 lg:col-span-7">
          <Card className="overflow-hidden">
            <CardHeader
              title="Demonstration Guide"
              subtitle={
                safeVideoUrl
                  ? 'Educational movement video & reference'
                  : 'Written Step-by-Step Guide (No Video Attached)'
              }
              action={<Badge tone="slate">Educational Reference</Badge>}
            />
            <CardBody className="space-y-4">
              {safeVideoUrl && isDirectVideoFile(safeVideoUrl) ? (
                <div className="space-y-2">
                  <video
                    controls
                    poster={safeThumbnailUrl || undefined}
                    className="aspect-video w-full rounded-xl bg-slate-900 object-contain"
                    src={safeVideoUrl}
                  >
                    Your browser does not support embedded video playback.
                  </video>
                  <a
                    href={safeVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:underline"
                  >
                    Open video in new tab
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ) : safeVideoEmbedUrl ? (
                <div className="space-y-2">
                  <div className="aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                    <iframe
                      src={safeVideoEmbedUrl}
                      title={`${exercise.title} demonstration video`}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                  </div>
                  <a
                    href={safeVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:underline"
                  >
                    Open demonstration video in new tab
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              ) : safeVideoUrl ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-6 py-10 text-center">
                  {safeThumbnailUrl ? (
                    <img
                      src={safeThumbnailUrl}
                      alt={exercise.title}
                      onError={() => setThumbnailError(true)}
                      className="mb-4 max-h-48 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
                      <PlayCircle className="h-7 w-7" />
                    </div>
                  )}
                  <p className="text-sm font-semibold text-slate-900">
                    External Demonstration Video Available
                  </p>
                  <p className="mt-1 max-w-md text-xs text-slate-500">
                    Review the safety precautions below before opening the external demonstration
                    resource.
                  </p>
                  <a
                    href={safeVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4"
                  >
                    <Button variant="primary" size="md">
                      Open Demonstration Video
                      <ExternalLink className="h-4 w-4" />
                    </Button>
                  </a>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-gradient-to-br from-teal-50/70 via-sky-50/50 to-slate-50 px-6 py-10 text-center">
                  {safeThumbnailUrl ? (
                    <img
                      src={safeThumbnailUrl}
                      alt={exercise.title}
                      onError={() => setThumbnailError(true)}
                      className="mb-4 max-h-52 rounded-xl object-cover shadow-xs"
                    />
                  ) : (
                    <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-teal-700 shadow-xs">
                      <Activity className="h-7 w-7" />
                    </div>
                  )}
                  <Badge tone="slate">Written Clinical Guide</Badge>
                  <p className="mt-2.5 text-sm font-semibold text-slate-900">
                    Step-by-Step Movement Guidance
                  </p>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600">
                    Follow the interactive numbered steps and safety precautions below. You can
                    also enable the optional local Camera Preview below for visual alignment.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
                  <p className="text-[11px] font-medium text-slate-500 uppercase">Duration</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <Clock className="h-4 w-4 text-sky-600" />
                    {exercise.duration_minutes} min
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
                  <p className="text-[11px] font-medium text-slate-500 uppercase">
                    Recommended Reps
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <Repeat className="h-4 w-4 text-teal-600" />
                    {exercise.repetitions} reps
                  </p>
                </div>
                <div className="col-span-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 sm:col-span-1">
                  <p className="text-[11px] font-medium text-slate-500 uppercase">Level</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900 capitalize">
                    {exercise.difficulty}
                  </p>
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Step-by-Step Instructions"
              subtitle="Move gently within a pain-free range of motion"
              action={
                instructionsList.length > 1 ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Previous instruction step"
                      disabled={clampedStep <= 0}
                      onClick={() => setActiveStep((prev) => Math.max(0, prev - 1))}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-xs font-semibold text-slate-600 tabular-nums">
                      Step {clampedStep + 1}/{instructionsList.length}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Next instruction step"
                      disabled={clampedStep >= instructionsList.length - 1}
                      onClick={() =>
                        setActiveStep((prev) => Math.min(instructionsList.length - 1, prev + 1))
                      }
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                ) : null
              }
            />
            <CardBody>
              {instructionsList.length > 0 ? (
                <ol className="space-y-3">
                  {instructionsList.map((step, index) => {
                    const isFocused = index === clampedStep
                    return (
                      <li key={`${index}-${step.slice(0, 20)}`}>
                        <button
                          type="button"
                          onClick={() => setActiveStep(index)}
                          className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                            isFocused
                              ? 'border-teal-300 bg-teal-50/60'
                              : 'border-slate-100 bg-slate-50/60 hover:border-slate-200'
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                              isFocused
                                ? 'bg-teal-600 text-white'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {index + 1}
                          </span>
                          <p className="pt-0.5 text-sm leading-relaxed text-slate-700">{step}</p>
                        </button>
                      </li>
                    )
                  })}
                </ol>
              ) : (
                <p className="text-sm text-slate-500">
                  No step-by-step instructions provided. Follow your therapist’s guidance.
                </p>
              )}
            </CardBody>
          </Card>

          <SafetyPrecautionsBanner precautions={exercise.precautions} />

          {role === ROLES.PATIENT && (
            <CameraMovementMonitor
              exerciseCategory={exercise.category}
              exerciseTitle={exercise.title}
            />
          )}
        </div>

        {/* Right: Patient Interactive Session Logger or Clinician Actions */}
        <div className="space-y-6 lg:col-span-5">
          {role === ROLES.PATIENT ? (
            <>
              <Card>
              <CardHeader
                title="Start & Log Exercise Session"
                subtitle="Track your home practice and share feedback with your therapist"
              />
              <CardBody className="space-y-5">
                {/* Session Timer */}
                <div className="rounded-2xl border border-teal-200/80 bg-teal-50/50 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold tracking-wider text-teal-800 uppercase">
                        Guided Session Timer
                      </p>
                      <p className="font-display mt-1 text-3xl font-bold text-slate-900 tabular-nums">
                        {formatTimer(elapsedSeconds)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant={timerRunning ? 'secondary' : 'teal'}
                        size="lg"
                        onClick={handleToggleTimer}
                      >
                        {timerRunning ? (
                          <>
                            <Pause className="h-4 w-4" />
                            Pause
                          </>
                        ) : (
                          <>
                            <Play className="h-4 w-4" />
                            {elapsedSeconds > 0 ? 'Resume' : 'Start Timer'}
                          </>
                        )}
                      </Button>
                      {elapsedSeconds > 0 && (
                        <Button
                          variant="ghost"
                          size="lg"
                          onClick={handleResetTimer}
                          aria-label="Reset timer"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Self-Reported Disclaimer */}
                <div className="flex items-start gap-2.5 rounded-xl border border-sky-200/80 bg-sky-50/70 px-3.5 py-3 text-xs leading-relaxed text-sky-950">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                  <span>
                    <strong>Self-Reported Log:</strong> Manual exercise logs are self-reported by
                    you and are not AI-verified or automatically posture-scored.
                  </span>
                </div>

                {logError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{logError}</span>
                  </div>
                )}

                {logSuccess && (
                  <div
                    role="status"
                    className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900"
                  >
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <span className="font-medium">{logSuccess}</span>
                    </div>
                    <div className="flex flex-wrap gap-2 pl-6">
                      <Link
                        to={ROUTES.PATIENT_SESSIONS}
                        className="font-semibold text-emerald-800 underline"
                      >
                        View Session History
                      </Link>
                      <Link
                        to={ROUTES.PATIENT_PROGRESS}
                        className="font-semibold text-emerald-800 underline"
                      >
                        View Progress Charts
                      </Link>
                    </div>
                  </div>
                )}

                <form onSubmit={handleLogSession} className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <InputField
                      id="session-completed-reps"
                      type="number"
                      min={0}
                      max={1000}
                      label="Completed Repetitions"
                      value={completedReps}
                      onChange={(e) => {
                        setCompletedReps(e.target.value)
                        setLogError('')
                      }}
                      required
                    />
                    <InputField
                      id="session-completed-duration"
                      type="number"
                      min={0}
                      max={240}
                      label="Duration (minutes)"
                      value={completedDuration}
                      onChange={(e) => {
                        setCompletedDuration(e.target.value)
                        setDurationManuallyEdited(true)
                        setLogError('')
                      }}
                      required
                    />
                  </div>

                  <InputField
                    id="session-completion-status"
                    as="select"
                    label="Completion Status"
                    value={completionStatus}
                    onChange={(e) => setCompletionStatus(e.target.value)}
                    options={SESSION_COMPLETION_STATUSES}
                  />

                  <InputField
                    id="session-patient-notes"
                    as="textarea"
                    label="Personal Feedback Notes (Optional)"
                    placeholder="How did the movement feel? Mention any stiffness, fatigue, or comfort notes..."
                    value={patientNotes}
                    onChange={(e) => setPatientNotes(e.target.value)}
                  />

                  <Button
                    type="submit"
                    variant="teal"
                    size="lg"
                    className="w-full"
                    disabled={logging}
                  >
                    {logging ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving Session...
                      </>
                    ) : (
                      'Log Exercise Session'
                    )}
                  </Button>
                </form>
              </CardBody>
            </Card>

            <RehabAssistantPanel
              title="Exercise Guidance Assistant"
              subtitle="Grounded in this exercise's steps, precautions, and your assignment targets"
              context={{
                exercise,
                assignment,
                rehabFocus: roleProfile?.rehab_focus,
                therapistNames: assignment?.therapist_name ? [assignment.therapist_name] : [],
              }}
            />
          </>
          ) : (
            <Card>
              <CardHeader
                title={
                  role === ROLES.THERAPIST
                    ? 'Clinician Care Plan Workflow'
                    : 'Exercise Governance Details'
                }
                subtitle={
                  role === ROLES.THERAPIST
                    ? 'Assign this exercise to an active patient with custom parameters'
                    : 'Review publication status and safety instructions'
                }
              />
              <CardBody className="space-y-4">
                <p className="text-xs leading-relaxed text-slate-600">
                  {role === ROLES.THERAPIST
                    ? isVerifiedTherapist
                      ? 'Verified occupational therapists can prescribe this exercise to assigned patients with individualized repetitions, duration, scheduled dates, and clinical notes.'
                      : `Your therapist license status is "${resolvedVerificationStatus}". Prescribing exercises to patients unlocks once an administrator verifies your credentials.`
                    : 'Platform administrators can review, publish, or unpublish exercises from the Clinic & Library Governance console.'}
                </p>

                {role === ROLES.THERAPIST && !isVerifiedTherapist && (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950"
                  >
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>
                      <strong>Pending License Verification:</strong> Patient prescribing is locked
                      until admin approval.
                    </span>
                  </div>
                )}

                <div className="flex flex-col gap-2.5">
                  {role === ROLES.THERAPIST && isVerifiedTherapist && (
                    <Link to={`${ROUTES.THERAPIST_PLANS}?exerciseId=${exercise.id}`}>
                      <Button variant="teal" size="lg" className="w-full">
                        <ClipboardList className="h-4 w-4" />
                        Assign Exercise to Patient
                      </Button>
                    </Link>
                  )}
                  <Link to={backRoute}>
                    <Button variant="secondary" size="lg" className="w-full">
                      <ArrowLeft className="h-4 w-4" />
                      {backLabel}
                    </Button>
                  </Link>
                </div>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

export default ExerciseDetailPage
