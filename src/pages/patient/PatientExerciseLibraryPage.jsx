import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Bookmark,
  Calendar,
  ClipboardList,
  Clock,
  Dumbbell,
  Filter,
  Loader2,
  PlayCircle,
  RefreshCw,
  Repeat,
  Search,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react'
import { ExerciseCard } from '../../components/rehab/ExerciseCard'
import { SafetyPrecautionsBanner } from '../../components/rehab/SafetyPrecautionsBanner'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody } from '../../components/ui/Card'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { useAuth } from '../../context/AuthContext'
import {
  ASSIGNMENT_STATUSES,
  EXERCISE_CATEGORIES,
  EXERCISE_DIFFICULTIES,
} from '../../lib/constants'
import {
  getMyBookmarkedExerciseIds,
  listExercises,
  toggleBookmark,
} from '../../services/exerciseService'
import { getAssignmentsForPatient } from '../../services/patientManagementService'

const ASSIGNMENT_STATUS_TONE = {
  Completed: 'emerald',
  'In Progress': 'blue',
  Assigned: 'teal',
  Missed: 'amber',
  Cancelled: 'slate',
}

const DIFFICULTY_TONE = {
  beginner: 'teal',
  moderate: 'amber',
  advanced: 'rose',
}

function formatDate(dateString) {
  if (!dateString) return 'Flexible date'
  const date =
    typeof dateString === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateString)
      ? (() => {
          const [y, m, d] = dateString.split('-').map(Number)
          return new Date(y, m - 1, d)
        })()
      : new Date(dateString)
  if (Number.isNaN(date.getTime())) return dateString
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

function formatDifficulty(value) {
  if (!value) return 'Beginner'
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function PatientExerciseLibraryPage() {
  const { user, isConfigured } = useAuth()

  const [activeTab, setActiveTab] = useState('assigned')
  const [assignments, setAssignments] = useState([])
  const [exercises, setExercises] = useState([])
  const [bookmarkedIds, setBookmarkedIds] = useState(() => new Set())

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [bookmarkingId, setBookmarkingId] = useState(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedDifficulty, setSelectedDifficulty] = useState('All')
  const [selectedAssignmentStatus, setSelectedAssignmentStatus] = useState('All')
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false)

  const loadProgramData = useCallback(async () => {
    if (!isConfigured || !user?.id) {
      setAssignments([])
      setExercises([])
      setBookmarkedIds(new Set())
      return
    }

    setLoading(true)
    setError('')
    try {
      const [patientAssignments, publishedExercises, bookmarks] = await Promise.all([
        getAssignmentsForPatient(user.id),
        listExercises({ includeUnpublished: false }),
        getMyBookmarkedExerciseIds(user.id),
      ])

      setAssignments(patientAssignments)
      setExercises(publishedExercises)
      setBookmarkedIds(new Set(bookmarks))
    } catch (err) {
      setError(err?.message || 'Unable to load your exercise program and library.')
    } finally {
      setLoading(false)
    }
  }, [isConfigured, user?.id])

  useEffect(() => {
    loadProgramData()
  }, [loadProgramData])

  async function handleToggleBookmark(exercise) {
    if (!user?.id || !exercise?.id || bookmarkingId) return
    const currentlyBookmarked = bookmarkedIds.has(exercise.id)
    setBookmarkingId(exercise.id)
    setError('')
    try {
      const nextBookmarked = await toggleBookmark(user.id, exercise.id, currentlyBookmarked)
      setBookmarkedIds((prev) => {
        const next = new Set(prev)
        if (nextBookmarked) {
          next.add(exercise.id)
        } else {
          next.delete(exercise.id)
        }
        return next
      })
    } catch (err) {
      setError(err?.message || 'Unable to update your bookmark.')
    } finally {
      setBookmarkingId(null)
    }
  }

  function resetFilters() {
    setSearchQuery('')
    setSelectedCategory('All')
    setSelectedDifficulty('All')
    setSelectedAssignmentStatus('All')
    setBookmarkedOnly(false)
  }

  const normalizedTerm = searchQuery.trim().toLowerCase()

  const filteredAssignments = useMemo(() => {
    return assignments.filter((assignment) => {
      const ex = assignment.exercise
      if (selectedAssignmentStatus !== 'All' && assignment.status !== selectedAssignmentStatus) {
        return false
      }
      if (selectedCategory !== 'All' && ex?.category !== selectedCategory) {
        return false
      }
      if (selectedDifficulty !== 'All' && ex?.difficulty !== selectedDifficulty) {
        return false
      }
      if (bookmarkedOnly && !bookmarkedIds.has(assignment.exercise_id)) {
        return false
      }
      if (normalizedTerm) {
        const haystack = [
          ex?.title,
          ex?.description,
          ex?.category,
          assignment.instructions,
          assignment.therapist_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(normalizedTerm)) return false
      }
      return true
    })
  }, [
    assignments,
    selectedAssignmentStatus,
    selectedCategory,
    selectedDifficulty,
    bookmarkedOnly,
    bookmarkedIds,
    normalizedTerm,
  ])

  const filteredLibraryExercises = useMemo(() => {
    return exercises.filter((exercise) => {
      if (selectedCategory !== 'All' && exercise.category !== selectedCategory) {
        return false
      }
      if (selectedDifficulty !== 'All' && exercise.difficulty !== selectedDifficulty) {
        return false
      }
      if (bookmarkedOnly && !bookmarkedIds.has(exercise.id)) {
        return false
      }
      if (normalizedTerm) {
        const haystack = [
          exercise.title,
          exercise.description,
          exercise.category,
          exercise.difficulty,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(normalizedTerm)) return false
      }
      return true
    })
  }, [exercises, selectedCategory, selectedDifficulty, bookmarkedOnly, bookmarkedIds, normalizedTerm])

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedCategory !== 'All' ||
    selectedDifficulty !== 'All' ||
    selectedAssignmentStatus !== 'All' ||
    bookmarkedOnly

  const activeAssignedCount = useMemo(
    () =>
      assignments.filter((a) => a.status === 'Assigned' || a.status === 'In Progress').length,
    [assignments]
  )

  return (
    <div className="space-y-6">
      <SectionHeader
        title="My Rehabilitation Program"
        subtitle="Complete your therapist-assigned exercises or browse educational occupational therapy demonstrations."
        action={
          <Button
            variant="secondary"
            size="lg"
            onClick={loadProgramData}
            disabled={loading || !isConfigured}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh Program
          </Button>
        }
      />

      {!isConfigured && (
        <IntegrationBanner
          mode="supabase"
          title="Supabase Configuration Pending"
          description="Connect your Supabase project in .env to view personalized therapist assignments, educational exercises, and saved bookmarks."
        />
      )}

      <SafetyPrecautionsBanner />

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="md" onClick={loadProgramData}>
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </div>
      )}

      {/* Accessible Section Tabs */}
      <div
        role="tablist"
        aria-label="Program sections"
        className="flex flex-wrap gap-2 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'assigned'}
          onClick={() => setActiveTab('assigned')}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors sm:flex-none ${
            activeTab === 'assigned'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <ClipboardList className="h-4 w-4" />
          Assigned Exercises
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${
              activeTab === 'assigned'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {assignments.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'library'}
          onClick={() => setActiveTab('library')}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors sm:flex-none ${
            activeTab === 'library'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Dumbbell className="h-4 w-4" />
          Educational Exercise Library
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${
              activeTab === 'library'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {exercises.length}
          </span>
        </button>
      </div>

      {/* Search & Filters */}
      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search exercises by title, body area, or therapist instructions..."
                aria-label="Search exercises"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-slate-400" />
                <select
                  value={selectedDifficulty}
                  onChange={(e) => setSelectedDifficulty(e.target.value)}
                  aria-label="Filter by difficulty"
                  className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="All">All Difficulties</option>
                  {EXERCISE_DIFFICULTIES.map((diff) => (
                    <option key={diff} value={diff}>
                      {formatDifficulty(diff)}
                    </option>
                  ))}
                </select>
              </div>

              {activeTab === 'assigned' && (
                <select
                  value={selectedAssignmentStatus}
                  onChange={(e) => setSelectedAssignmentStatus(e.target.value)}
                  aria-label="Filter by assignment status"
                  className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="All">All Statuses</option>
                  {ASSIGNMENT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                aria-pressed={bookmarkedOnly}
                onClick={() => setBookmarkedOnly((prev) => !prev)}
                className={`inline-flex h-11 items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                  bookmarkedOnly
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Bookmark className={`h-4 w-4 ${bookmarkedOnly ? 'fill-current' : ''}`} />
                Bookmarked Only ({bookmarkedIds.size})
              </button>

              {hasActiveFilters && (
                <Button variant="ghost" size="md" onClick={resetFilters}>
                  <X className="h-4 w-4" />
                  Clear
                </Button>
              )}
            </div>
          </div>

          {/* 7-Category Filter Chips */}
          <div className="flex flex-wrap gap-2" role="group" aria-label="Exercise categories">
            {['All', ...EXERCISE_CATEGORIES].map((category) => {
              const active = selectedCategory === category
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`min-h-9 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                    active
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  {category}
                </button>
              )
            })}
          </div>
        </CardBody>
      </Card>

      {/* Tab Content */}
      {loading ? (
        <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white py-16 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
          Loading your rehabilitation exercises...
        </div>
      ) : activeTab === 'assigned' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-600">
              Showing <span className="font-semibold text-slate-900">{filteredAssignments.length}</span>{' '}
              assigned exercise{filteredAssignments.length === 1 ? '' : 's'}
              {activeAssignedCount > 0 ? ` (${activeAssignedCount} active)` : ''}
            </p>
          </div>

          {filteredAssignments.length === 0 ? (
            <Card>
              <CardBody className="py-12 text-center">
                <ClipboardList className="mx-auto h-9 w-9 text-slate-300" />
                <h3 className="mt-3 font-display text-lg font-semibold text-slate-900">
                  {assignments.length === 0
                    ? 'No therapist-assigned exercises yet'
                    : 'No assigned exercises match your filters'}
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
                  {assignments.length === 0
                    ? 'Once your occupational therapist assigns personalized exercises, they will appear here with target reps, duration, and clinical instructions.'
                    : 'Try clearing your search or category filters to see all assigned exercises.'}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  {hasActiveFilters && (
                    <Button variant="secondary" size="lg" onClick={resetFilters}>
                      Reset Filters
                    </Button>
                  )}
                  <Button
                    variant="teal"
                    size="lg"
                    onClick={() => setActiveTab('library')}
                  >
                    <Sparkles className="h-4 w-4" />
                    Browse Educational Library
                  </Button>
                </div>
              </CardBody>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredAssignments.map((assignment) => {
                const exercise = assignment.exercise
                const isBookmarked = bookmarkedIds.has(assignment.exercise_id)
                const isCancelled = assignment.status === 'Cancelled'
                const isCompleted = assignment.status === 'Completed'

                return (
                  <Card key={assignment.id} hover className="flex h-full flex-col">
                    <CardBody className="flex flex-1 flex-col space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={ASSIGNMENT_STATUS_TONE[assignment.status] || 'slate'}>
                              {assignment.status}
                            </Badge>
                            {exercise?.difficulty && (
                              <Badge tone={DIFFICULTY_TONE[exercise.difficulty] || 'slate'}>
                                {formatDifficulty(exercise.difficulty)}
                              </Badge>
                            )}
                            {exercise?.category && <Badge tone="slate">{exercise.category}</Badge>}
                          </div>
                          <h3 className="font-display text-lg font-semibold text-slate-900">
                            {exercise?.title || 'Assigned Rehabilitation Exercise'}
                          </h3>
                        </div>

                        {exercise && (
                          <button
                            type="button"
                            onClick={() => handleToggleBookmark(exercise)}
                            disabled={bookmarkingId === exercise.id}
                            aria-pressed={isBookmarked}
                            aria-label={
                              isBookmarked
                                ? `Remove ${exercise.title} from bookmarks`
                                : `Bookmark ${exercise.title}`
                            }
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                              isBookmarked
                                ? 'border-teal-300 bg-teal-600 text-white'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-teal-200 hover:text-teal-700'
                            }`}
                          >
                            {bookmarkingId === exercise.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
                            )}
                          </button>
                        )}
                      </div>

                      {exercise?.description && (
                        <p className="text-sm leading-relaxed text-slate-600">
                          {exercise.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 font-semibold text-slate-700">
                          <Repeat className="h-3.5 w-3.5 text-teal-600" />
                          {assignment.target_repetitions} target reps
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 font-semibold text-slate-700">
                          <Clock className="h-3.5 w-3.5 text-sky-600" />
                          {assignment.target_duration} min target
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 font-medium text-slate-600">
                          <Calendar className="h-3.5 w-3.5 text-slate-500" />
                          Scheduled: {formatDate(assignment.scheduled_date)}
                        </span>
                      </div>

                      {assignment.therapist_name && (
                        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                          <UserCheck className="h-3.5 w-3.5 text-teal-600" />
                          Prescribed by {assignment.therapist_name}
                        </p>
                      )}

                      {assignment.instructions && (
                        <div className="rounded-xl border border-sky-100 bg-sky-50/60 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
                          <span className="font-semibold text-sky-900">
                            Personalized Instructions:{' '}
                          </span>
                          {assignment.instructions}
                        </div>
                      )}

                      <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-2">
                        <Link
                          to={`/patient/exercises/${assignment.exercise_id}?assignmentId=${assignment.id}`}
                          className="flex-1"
                        >
                          <Button
                            variant={isCompleted || isCancelled ? 'secondary' : 'teal'}
                            size="lg"
                            className="w-full"
                          >
                            <PlayCircle className="h-4 w-4" />
                            {isCompleted ? 'Practice Again' : 'Start Session'}
                          </Button>
                        </Link>
                      </div>
                    </CardBody>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-600">
              Showing{' '}
              <span className="font-semibold text-slate-900">
                {filteredLibraryExercises.length}
              </span>{' '}
              published educational exercise{filteredLibraryExercises.length === 1 ? '' : 's'}
            </p>
          </div>

          {filteredLibraryExercises.length === 0 ? (
            <Card>
              <CardBody className="py-12 text-center">
                <Dumbbell className="mx-auto h-9 w-9 text-slate-300" />
                <h3 className="mt-3 font-display text-lg font-semibold text-slate-900">
                  No exercises match your filters
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
                  {bookmarkedOnly
                    ? 'You have not bookmarked any exercises matching these filters yet.'
                    : 'Try selecting a different category, difficulty level, or search term.'}
                </p>
                {hasActiveFilters && (
                  <div className="mt-5">
                    <Button variant="secondary" size="lg" onClick={resetFilters}>
                      Reset All Filters
                    </Button>
                  </div>
                )}
              </CardBody>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {filteredLibraryExercises.map((exercise) => (
                <ExerciseCard
                  key={exercise.id}
                  exercise={exercise}
                  bookmarked={bookmarkedIds.has(exercise.id)}
                  onToggleBookmark={handleToggleBookmark}
                  bookmarkLoading={bookmarkingId === exercise.id}
                  detailTo={`/patient/exercises/${exercise.id}`}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default PatientExerciseLibraryPage
