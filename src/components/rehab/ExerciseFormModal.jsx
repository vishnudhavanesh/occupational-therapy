import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Loader2, ShieldAlert, X } from 'lucide-react'
import { EXERCISE_CATEGORIES, EXERCISE_DIFFICULTIES } from '../../lib/constants'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'

const DEFAULT_PRECAUTIONS =
  'Stop immediately if you feel sharp pain, dizziness, numbness, tingling, or unusual discomfort, and consult your occupational therapist or physician.'

function buildInitialState(initialValues) {
  const instructionsText = Array.isArray(initialValues?.instructions)
    ? initialValues.instructions.join('\n')
    : typeof initialValues?.instructions === 'string'
      ? initialValues.instructions
      : ''

  return {
    title: initialValues?.title || '',
    description: initialValues?.description || '',
    category: initialValues?.category || EXERCISE_CATEGORIES[0],
    difficulty: initialValues?.difficulty || 'beginner',
    duration_minutes: initialValues?.duration_minutes ?? 10,
    repetitions: initialValues?.repetitions ?? 10,
    instructionsText,
    precautions: initialValues?.precautions || DEFAULT_PRECAUTIONS,
    video_url: initialValues?.video_url || '',
    thumbnail_url: initialValues?.thumbnail_url || '',
    is_published: initialValues?.is_published ?? true,
  }
}

export function ExerciseFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialValues = null,
  submitting = false,
  error = '',
}) {
  const [form, setForm] = useState(() => buildInitialState(initialValues))
  const [localError, setLocalError] = useState('')
  const [internalSubmitting, setInternalSubmitting] = useState(false)
  const closeButtonRef = useRef(null)
  const previousFocusRef = useRef(null)

  useEffect(() => {
    if (isOpen) {
      setForm(buildInitialState(initialValues))
      setLocalError('')
    }
  }, [isOpen, initialValues])

  const busy = submitting || internalSubmitting

  useEffect(() => {
    if (!isOpen) return undefined
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus()
    }, 0)

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        onClose?.()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = prevOverflow
      previousFocusRef.current?.focus?.()
    }
  }, [isOpen, busy, onClose])

  if (!isOpen) return null

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setLocalError('')

    const title = form.title.trim()
    const description = form.description.trim()
    const precautions = form.precautions.trim()
    const durationMinutes = Number(form.duration_minutes)
    const repetitions = Number(form.repetitions)
    const instructions = form.instructionsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)

    if (!title) {
      setLocalError('Please enter an exercise title.')
      return
    }
    if (!description) {
      setLocalError('Please provide a clear exercise description.')
      return
    }
    if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
      setLocalError('Duration must be greater than 0 minutes.')
      return
    }
    if (!Number.isFinite(repetitions) || repetitions <= 0) {
      setLocalError('Recommended repetitions must be greater than 0.')
      return
    }
    if (instructions.length === 0) {
      setLocalError('Please enter at least one step-by-step instruction.')
      return
    }
    if (!precautions) {
      setLocalError('Mandatory safety precautions are required.')
      return
    }

    const payload = {
      title,
      description,
      category: form.category,
      difficulty: form.difficulty,
      duration_minutes: Math.round(durationMinutes),
      repetitions: Math.round(repetitions),
      instructions,
      precautions,
      video_url: form.video_url.trim() || null,
      thumbnail_url: form.thumbnail_url.trim() || null,
      is_published: Boolean(form.is_published),
    }

    try {
      setInternalSubmitting(true)
      await onSubmit?.(payload)
    } catch (err) {
      setLocalError(err?.message || 'Unable to save exercise.')
    } finally {
      setInternalSubmitting(false)
    }
  }

  const displayError = localError || error

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exercise-form-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onClose?.()
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-slate-100 bg-white px-6 py-4">
          <div>
            <h2
              id="exercise-form-modal-title"
              className="font-display text-lg font-bold text-slate-900"
            >
              {initialValues?.id ? 'Edit Rehabilitation Exercise' : 'Create & Publish Exercise'}
            </h2>
            <p className="text-xs text-slate-500">
              Verified clinicians and admins can add structured OT demonstration exercises.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close modal"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {displayError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{displayError}</span>
            </div>
          )}

          <InputField
            id="exercise-title"
            label="Exercise Title *"
            placeholder="e.g., Gentle Wrist Flexion & Extension Mobility"
            value={form.title}
            onChange={(e) => handleChange('title', e.target.value)}
            required
          />

          <InputField
            id="exercise-description"
            as="textarea"
            label="Clinical Description *"
            placeholder="Describe the purpose, target joints/skills, and movement overview..."
            value={form.description}
            onChange={(e) => handleChange('description', e.target.value)}
            required
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="exercise-category"
              as="select"
              label="Rehabilitation Category *"
              value={form.category}
              onChange={(e) => handleChange('category', e.target.value)}
              options={EXERCISE_CATEGORIES}
            />

            <InputField
              id="exercise-difficulty"
              as="select"
              label="Difficulty Level *"
              value={form.difficulty}
              onChange={(e) => handleChange('difficulty', e.target.value)}
              options={EXERCISE_DIFFICULTIES.map((level) => ({
                value: level,
                label: level.charAt(0).toUpperCase() + level.slice(1),
              }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="exercise-duration"
              type="number"
              min={1}
              max={180}
              label="Duration (minutes) *"
              value={form.duration_minutes}
              onChange={(e) => handleChange('duration_minutes', e.target.value)}
              required
            />

            <InputField
              id="exercise-repetitions"
              type="number"
              min={1}
              max={500}
              label="Recommended Repetitions *"
              value={form.repetitions}
              onChange={(e) => handleChange('repetitions', e.target.value)}
              required
            />
          </div>

          <InputField
            id="exercise-instructions"
            as="textarea"
            label="Step-by-Step Instructions (one step per line) *"
            placeholder={
              'Sit comfortably with your forearm supported on a table.\nSlowly lift your hand upward within a pain-free range.\nHold for 2 seconds and return slowly.'
            }
            value={form.instructionsText}
            onChange={(e) => handleChange('instructionsText', e.target.value)}
            helper="Each non-empty line is saved as a numbered patient instruction step."
            required
          />

          <div className="space-y-1.5 rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4">
            <label
              htmlFor="exercise-precautions"
              className="flex items-center gap-2 text-xs font-semibold text-amber-900"
            >
              <ShieldAlert className="h-4 w-4 text-amber-700" aria-hidden="true" />
              Mandatory Safety Precautions *
            </label>
            <InputField
              id="exercise-precautions"
              as="textarea"
              value={form.precautions}
              onChange={(e) => handleChange('precautions', e.target.value)}
              placeholder="Specify stop signs, joint protection rules, and when to consult a therapist..."
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="exercise-video-url"
              type="url"
              label="Demonstration Video URL (Optional)"
              placeholder="https://..."
              value={form.video_url}
              onChange={(e) => handleChange('video_url', e.target.value)}
              helper="Leave blank to show a Written Step-by-Step Guide (No Video Attached)."
            />

            <InputField
              id="exercise-thumbnail-url"
              type="url"
              label="Thumbnail Image URL (Optional)"
              placeholder="https://..."
              value={form.thumbnail_url}
              onChange={(e) => handleChange('thumbnail_url', e.target.value)}
              helper="Optional preview image for the exercise card."
            />
          </div>

          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <input
              type="checkbox"
              checked={Boolean(form.is_published)}
              onChange={(e) => handleChange('is_published', e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Publish immediately to Exercise Library
              </p>
              <p className="text-xs text-slate-500">
                Uncheck to save as a draft visible only to you and platform administrators.
              </p>
            </div>
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="teal" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {initialValues?.id
                ? 'Save Changes'
                : form.is_published
                  ? 'Create & Publish Exercise'
                  : 'Save Draft Exercise'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
