import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  PlayCircle,
  Repeat,
  Trash2,
} from 'lucide-react'
import { formatDifficulty, isSafeHttpUrl } from '../../lib/formatters'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

const DIFFICULTY_TONES = {
  beginner: 'teal',
  moderate: 'amber',
  advanced: 'rose',
}

const CATEGORY_GRADIENTS = {
  'Hand and Finger Exercises': 'from-teal-500/15 via-sky-500/10 to-slate-50',
  'Wrist Exercises': 'from-sky-500/15 via-teal-500/10 to-slate-50',
  'Elbow Exercises': 'from-indigo-500/15 via-sky-500/10 to-slate-50',
  'Shoulder and Arm Exercises': 'from-cyan-500/15 via-sky-500/10 to-slate-50',
  'Fine Motor Skills': 'from-emerald-500/15 via-teal-500/10 to-slate-50',
  'Activities of Daily Living (ADL)': 'from-sky-600/15 via-emerald-500/10 to-slate-50',
  'General Rehabilitation Exercises': 'from-slate-500/15 via-sky-500/10 to-slate-50',
}

export function ExerciseCard({
  exercise,
  bookmarked = false,
  onToggleBookmark,
  bookmarkLoading = false,
  detailTo,
  onViewDetails,
  onAssign,
  assignmentBadge = null,
  showPublishStatus = false,
  onTogglePublish,
  publishLoading = false,
  onEdit,
  onDelete,
  deleteLoading = false,
  className = '',
}) {
  const [imgError, setImgError] = useState(false)

  useEffect(() => {
    setImgError(false)
  }, [exercise?.thumbnail_url])

  if (!exercise) return null

  const difficultyTone = DIFFICULTY_TONES[exercise.difficulty] || 'slate'
  const visualGradient =
    CATEGORY_GRADIENTS[exercise.category] || CATEGORY_GRADIENTS['General Rehabilitation Exercises']
  const safeThumbnailUrl =
    !imgError && isSafeHttpUrl(exercise.thumbnail_url) ? exercise.thumbnail_url.trim() : null

  return (
    <Card hover className={`flex h-full flex-col overflow-hidden ${className}`}>
      {/* Visual / Thumbnail Header */}
      <div className={`relative h-36 w-full overflow-hidden bg-gradient-to-br ${visualGradient}`}>
        {safeThumbnailUrl ? (
          <img
            src={safeThumbnailUrl}
            alt={`${exercise.title} demonstration preview`}
            className="h-full w-full object-cover"
            loading="lazy"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center px-4 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/90 text-teal-700 shadow-xs">
              {exercise.video_url ? (
                <PlayCircle className="h-6 w-6" />
              ) : (
                <Activity className="h-6 w-6" />
              )}
            </div>
            <span className="mt-2 text-[11px] font-semibold tracking-wide text-slate-700 uppercase">
              {exercise.video_url ? 'Demonstration Video Available' : 'Written Step-by-Step Guide'}
            </span>
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
          <Badge tone={difficultyTone}>{formatDifficulty(exercise.difficulty)}</Badge>
          {showPublishStatus && (
            <Badge tone={exercise.is_published ? 'emerald' : 'slate'}>
              {exercise.is_published ? 'Published' : 'Draft'}
            </Badge>
          )}
          {assignmentBadge && <Badge tone="blue">{assignmentBadge}</Badge>}
        </div>

        {onToggleBookmark && (
          <button
            type="button"
            onClick={() => onToggleBookmark(exercise)}
            disabled={bookmarkLoading}
            aria-pressed={bookmarked}
            aria-label={
              bookmarked
                ? `Remove ${exercise.title} from bookmarks`
                : `Bookmark ${exercise.title}`
            }
            className={`absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-xl border transition-colors focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:outline-none ${
              bookmarked
                ? 'border-teal-300 bg-teal-600 text-white shadow-xs'
                : 'border-white/80 bg-white/90 text-slate-600 hover:bg-white hover:text-teal-700'
            }`}
          >
            {bookmarkLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-current' : ''}`} />
            )}
          </button>
        )}
      </div>

      {/* Card Content */}
      <div className="flex flex-1 flex-col p-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-teal-700">{exercise.category}</p>
          <h3 className="font-display line-clamp-2 text-base font-semibold text-slate-900">
            {exercise.title}
          </h3>
          <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
            {exercise.description}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
            <Clock className="h-3.5 w-3.5 text-sky-600" />
            {exercise.duration_minutes} min
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
            <Repeat className="h-3.5 w-3.5 text-teal-600" />
            {exercise.repetitions} reps
          </span>
        </div>

        {exercise.precautions && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200/70 bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
            <span className="line-clamp-2">{exercise.precautions}</span>
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
          {detailTo ? (
            <Link to={detailTo} className="min-w-[8rem] flex-1">
              <Button variant="primary" size="md" className="w-full">
                View Details
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          ) : onViewDetails ? (
            <Button
              variant="primary"
              size="md"
              className="min-w-[8rem] flex-1"
              onClick={() => onViewDetails(exercise)}
            >
              View Details
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : null}

          {onAssign && (
            <Button variant="teal" size="md" onClick={() => onAssign(exercise)}>
              Assign
            </Button>
          )}

          {onTogglePublish && (
            <Button
              variant="secondary"
              size="md"
              disabled={publishLoading || deleteLoading}
              onClick={() => onTogglePublish(exercise)}
            >
              {publishLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : exercise.is_published ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
              {exercise.is_published ? 'Unpublish' : 'Publish'}
            </Button>
          )}

          {onEdit && (
            <Button
              variant="secondary"
              size="md"
              disabled={deleteLoading}
              onClick={() => onEdit(exercise)}
              aria-label={`Edit ${exercise.title}`}
            >
              <Edit3 className="h-4 w-4" />
              Edit
            </Button>
          )}

          {onDelete && (
            <Button
              variant="ghost"
              size="md"
              disabled={deleteLoading || publishLoading}
              onClick={() => onDelete(exercise)}
              aria-label={`Delete ${exercise.title}`}
              className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
            >
              {deleteLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Delete
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}
