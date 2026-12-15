import { EXERCISE_CATEGORIES, EXERCISE_DIFFICULTIES } from '../lib/constants'
import { requireSupabase } from '../lib/supabase'

const EXERCISE_COLUMNS =
  'id, title, description, category, difficulty, duration_minutes, repetitions, instructions, precautions, video_url, thumbnail_url, created_by, is_published, created_at, updated_at'

const VALID_CATEGORIES = new Set(EXERCISE_CATEGORIES)
const VALID_DIFFICULTIES = new Set(EXERCISE_DIFFICULTIES)

function normalizeInstructions(raw) {
  if (Array.isArray(raw)) {
    return raw.map((step) => String(step ?? '').trim()).filter(Boolean)
  }
  if (typeof raw === 'string') {
    return raw
      .split(/\r?\n/)
      .map((step) => step.trim())
      .filter(Boolean)
  }
  return []
}

function normalizeExerciseRow(row) {
  if (!row) return null
  return {
    ...row,
    instructions: normalizeInstructions(row.instructions),
  }
}

function normalizeOptionalUrl(value, fieldLabel = 'URL') {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error(`${fieldLabel} must start with http:// or https://.`)
    }
    return parsed.toString()
  } catch (err) {
    if (err instanceof Error && err.message.includes('must start with')) {
      throw err
    }
    throw new Error(`Please enter a valid ${fieldLabel}.`)
  }
}

function buildCreatePayload(payload = {}, createdBy) {
  const title = payload.title?.trim()
  const description = payload.description?.trim()
  const category = payload.category?.trim()
  const difficulty = payload.difficulty?.trim()?.toLowerCase()
  const durationMinutes = Number(payload.duration_minutes ?? payload.durationMinutes)
  const repetitions = Number(payload.repetitions)
  const precautions = payload.precautions?.trim()
  const instructions = normalizeInstructions(payload.instructions)

  if (!title) throw new Error('Exercise title is required.')
  if (!description) throw new Error('Exercise description is required.')
  if (!VALID_CATEGORIES.has(category)) {
    throw new Error('Please select a valid rehabilitation exercise category.')
  }
  if (!VALID_DIFFICULTIES.has(difficulty)) {
    throw new Error('Please select a valid exercise difficulty level.')
  }
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    throw new Error('Duration must be greater than 0 minutes.')
  }
  if (!Number.isFinite(repetitions) || repetitions <= 0) {
    throw new Error('Recommended repetitions must be greater than 0.')
  }
  if (instructions.length === 0) {
    throw new Error('At least one step-by-step instruction is required.')
  }
  if (!precautions) {
    throw new Error('Safety precautions are required for every rehabilitation exercise.')
  }

  return {
    title,
    description,
    category,
    difficulty,
    duration_minutes: Math.round(durationMinutes),
    repetitions: Math.round(repetitions),
    instructions,
    precautions,
    video_url: normalizeOptionalUrl(payload.video_url ?? payload.videoUrl, 'demonstration video URL'),
    thumbnail_url: normalizeOptionalUrl(
      payload.thumbnail_url ?? payload.thumbnailUrl,
      'thumbnail image URL'
    ),
    created_by: createdBy,
    is_published: Boolean(payload.is_published ?? payload.isPublished ?? false),
  }
}

export async function listExercises({
  search = '',
  category = 'All',
  difficulty = 'All',
  includeUnpublished = false,
} = {}) {
  const client = requireSupabase()
  let query = client
    .from('exercises')
    .select(EXERCISE_COLUMNS)
    .order('created_at', { ascending: false })

  if (!includeUnpublished) {
    query = query.eq('is_published', true)
  }

  if (category && category !== 'All') {
    query = query.eq('category', category)
  }

  if (difficulty && difficulty !== 'All') {
    query = query.eq('difficulty', difficulty)
  }

  const { data, error } = await query
  if (error) throw error

  const normalized = (data ?? []).map(normalizeExerciseRow)
  const term = search.trim().toLowerCase()
  if (!term) return normalized

  return normalized.filter((item) => {
    const haystack = [item.title, item.description, item.category, item.difficulty]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(term)
  })
}

export async function getExerciseById(id) {
  if (!id) return null
  const client = requireSupabase()
  const { data, error } = await client
    .from('exercises')
    .select(EXERCISE_COLUMNS)
    .eq('id', id)
    .maybeSingle()

  if (error) throw error
  return normalizeExerciseRow(data)
}

export async function createExercise(payload = {}) {
  const client = requireSupabase()
  const { data: authData, error: authError } = await client.auth.getUser()
  if (authError) throw authError

  const currentUserId = authData?.user?.id
  if (!currentUserId) {
    throw new Error('You must be signed in to create an exercise.')
  }

  const insertPayload = buildCreatePayload(payload, currentUserId)

  const { data, error } = await client
    .from('exercises')
    .insert(insertPayload)
    .select(EXERCISE_COLUMNS)
    .single()

  if (error) throw error
  return normalizeExerciseRow(data)
}

export async function updateExercise(id, updates = {}) {
  if (!id) throw new Error('Exercise ID is required.')
  const client = requireSupabase()

  const payload = {}
  if (updates.title !== undefined) {
    const title = updates.title?.trim()
    if (!title) throw new Error('Exercise title cannot be empty.')
    payload.title = title
  }
  if (updates.description !== undefined) {
    const description = updates.description?.trim()
    if (!description) throw new Error('Exercise description cannot be empty.')
    payload.description = description
  }
  if (updates.category !== undefined) {
    if (!VALID_CATEGORIES.has(updates.category)) {
      throw new Error('Invalid exercise category.')
    }
    payload.category = updates.category
  }
  if (updates.difficulty !== undefined) {
    const diff = updates.difficulty?.trim()?.toLowerCase()
    if (!VALID_DIFFICULTIES.has(diff)) {
      throw new Error('Invalid exercise difficulty.')
    }
    payload.difficulty = diff
  }

  const durationRaw = updates.duration_minutes ?? updates.durationMinutes
  if (durationRaw !== undefined) {
    const duration = Number(durationRaw)
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error('Duration must be greater than 0 minutes.')
    }
    payload.duration_minutes = Math.round(duration)
  }

  if (updates.repetitions !== undefined) {
    const reps = Number(updates.repetitions)
    if (!Number.isFinite(reps) || reps <= 0) {
      throw new Error('Repetitions must be greater than 0.')
    }
    payload.repetitions = Math.round(reps)
  }

  if (updates.instructions !== undefined) {
    const normalized = normalizeInstructions(updates.instructions)
    if (normalized.length === 0) {
      throw new Error('At least one step-by-step instruction is required.')
    }
    payload.instructions = normalized
  }

  if (updates.precautions !== undefined) {
    const precautions = updates.precautions?.trim()
    if (!precautions) {
      throw new Error('Safety precautions cannot be empty.')
    }
    payload.precautions = precautions
  }

  const videoUrl = updates.video_url ?? updates.videoUrl
  if (videoUrl !== undefined) {
    payload.video_url = normalizeOptionalUrl(videoUrl, 'demonstration video URL')
  }

  const thumbnailUrl = updates.thumbnail_url ?? updates.thumbnailUrl
  if (thumbnailUrl !== undefined) {
    payload.thumbnail_url = normalizeOptionalUrl(thumbnailUrl, 'thumbnail image URL')
  }

  const isPublished = updates.is_published ?? updates.isPublished
  if (isPublished !== undefined) {
    payload.is_published = Boolean(isPublished)
  }

  if (Object.keys(payload).length === 0) {
    return getExerciseById(id)
  }

  const { data, error } = await client
    .from('exercises')
    .update(payload)
    .eq('id', id)
    .select(EXERCISE_COLUMNS)
    .maybeSingle()

  if (error) throw error
  if (!data) {
    throw new Error('Exercise not found or you do not have permission to update it.')
  }
  return normalizeExerciseRow(data)
}

export async function toggleExercisePublished(id, isPublished) {
  if (!id) throw new Error('Exercise ID is required.')
  const client = requireSupabase()
  const { data, error } = await client
    .from('exercises')
    .update({ is_published: Boolean(isPublished) })
    .eq('id', id)
    .select(EXERCISE_COLUMNS)
    .maybeSingle()

  if (error) throw error
  if (!data) {
    throw new Error('Exercise not found or you do not have permission to change its publication status.')
  }
  return normalizeExerciseRow(data)
}

export async function deleteExercise(exerciseId) {
  if (!exerciseId) throw new Error('Exercise ID is required.')
  const client = requireSupabase()
  const { data, error } = await client
    .from('exercises')
    .delete()
    .eq('id', exerciseId)
    .select('id, title')
    .maybeSingle()

  if (error) {
    if (error.code === '23503' || /foreign key/i.test(error.message || '')) {
      throw new Error(
        'This exercise cannot be deleted because it is already referenced by patient assignments, logged sessions, or progress logs. Unpublish it instead to remove it from active selection.'
      )
    }
    throw error
  }

  if (!data) {
    throw new Error('Exercise not found or you do not have permission to delete it.')
  }

  return data
}

export async function getMyBookmarkedExerciseIds(userId) {
  if (!userId) return []
  const client = requireSupabase()
  const { data, error } = await client
    .from('exercise_bookmarks')
    .select('exercise_id')
    .eq('user_id', userId)

  if (error) throw error
  return (data ?? []).map((row) => row.exercise_id)
}

export async function toggleBookmark(userId, exerciseId, currentlyBookmarked) {
  if (!userId) throw new Error('User ID is required to bookmark exercises.')
  if (!exerciseId) throw new Error('Exercise ID is required to bookmark.')

  const client = requireSupabase()
  if (currentlyBookmarked) {
    const { error } = await client
      .from('exercise_bookmarks')
      .delete()
      .eq('user_id', userId)
      .eq('exercise_id', exerciseId)

    if (error) throw error
    return false
  }

  const { error } = await client
    .from('exercise_bookmarks')
    .upsert(
      { user_id: userId, exercise_id: exerciseId },
      { onConflict: 'user_id,exercise_id' }
    )

  if (error) throw error
  return true
}

export const exerciseService = {
  listExercises,
  getExerciseById,
  createExercise,
  updateExercise,
  toggleExercisePublished,
  deleteExercise,
  getMyBookmarkedExerciseIds,
  toggleBookmark,
}
