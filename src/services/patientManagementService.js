import {
  ASSIGNMENT_STATUSES,
  PATIENT_THERAPIST_STATUSES,
  ROLES,
  SESSION_COMPLETION_STATUSES,
  VERIFICATION_STATUS,
} from '../lib/constants'
import { requireSupabase } from '../lib/supabase'

const PROFILE_COLUMNS = 'id, full_name, email, phone, role, created_at'
const PATIENT_PROFILE_COLUMNS =
  'user_id, date_of_birth, emergency_contact, rehabilitation_notes, rehab_focus, referring_clinic, created_at, updated_at'
const THERAPIST_PROFILE_COLUMNS =
  'user_id, qualification, specialization, experience_years, license_number, licensing_state, clinic_name, verification_status, created_at, updated_at'
const EXERCISE_SUMMARY_COLUMNS =
  'id, title, description, category, difficulty, duration_minutes, repetitions, instructions, precautions, video_url, thumbnail_url, is_published'
const ASSIGNMENT_COLUMNS =
  'id, patient_id, therapist_id, exercise_id, instructions, target_repetitions, target_duration, scheduled_date, status, created_at, updated_at'
const SESSION_COLUMNS =
  'id, patient_id, assignment_id, exercise_id, completed_repetitions, completed_duration, completion_status, patient_notes, completed_at'
const PROGRESS_COLUMNS =
  'id, patient_id, exercise_id, assignment_id, progress_percentage, recorded_at'
const APPOINTMENT_COLUMNS =
  'id, patient_id, therapist_id, appointment_date, status, session_mode, notes, created_at'

const VALID_ASSIGNMENT_STATUSES = new Set(ASSIGNMENT_STATUSES)
const VALID_SESSION_STATUSES = new Set(SESSION_COMPLETION_STATUSES)
const VALID_RELATION_STATUSES = new Set(PATIENT_THERAPIST_STATUSES)
const VALID_APPOINTMENT_STATUSES = new Set(['scheduled', 'completed', 'cancelled', 'rescheduled'])
const VALID_SESSION_MODES = new Set(['telehealth', 'in_person'])

function formatLocalDateKey(dateInput) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (Number.isNaN(date.getTime())) return null
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatShortDayLabel(dateInput) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date)
}

function formatShortMonthLabel(dateInput) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, { month: 'short', year: '2-digit' }).format(date)
}

function parseDateSafe(value) {
  if (!value) return null
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number)
    const dt = new Date(y, m - 1, d)
    if (
      Number.isNaN(dt.getTime()) ||
      dt.getFullYear() !== y ||
      dt.getMonth() !== m - 1 ||
      dt.getDate() !== d
    ) {
      return null
    }
    return dt
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function parseIsoDateTimeSafe(value) {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function normalizeOptionalText(value) {
  if (value === null || value === undefined) return null
  const trimmed = String(value).trim()
  return trimmed.length > 0 ? trimmed : null
}

async function fetchProfileMap(client, userIds, columns = 'id, full_name, email, phone, role') {
  const uniqueIds = Array.from(new Set((userIds ?? []).filter(Boolean)))
  const map = new Map()
  if (uniqueIds.length === 0) return map

  try {
    const { data, error } = await client.from('profiles').select(columns).in('id', uniqueIds)
    if (!error && data) {
      for (const row of data) {
        map.set(row.id, row)
      }
    }
  } catch {
    // Keep rows intact if RLS restricts profile visibility for a given relationship.
  }

  return map
}

export function summarizePatientMetrics(assignments = [], sessions = [], progressRows = []) {
  const safeAssignments = Array.isArray(assignments) ? assignments : []
  const safeSessions = Array.isArray(sessions) ? sessions : []
  const safeProgress = Array.isArray(progressRows) ? progressRows : []

  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const todayKey = formatLocalDateKey(todayStart)

  const sevenDaysAgo = new Date(todayStart)
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6)

  const thirtyDaysAgo = new Date(todayStart)
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 29)

  const nonCancelledAssignments = safeAssignments.filter((a) => a.status !== 'Cancelled')
  const todayAssignments = nonCancelledAssignments.filter((a) => a.scheduled_date === todayKey)
  const completedAssignments = safeAssignments.filter((a) => a.status === 'Completed')
  const pendingAssignments = safeAssignments.filter(
    (a) => a.status === 'Assigned' || a.status === 'In Progress'
  )
  const inProgressAssignments = safeAssignments.filter((a) => a.status === 'In Progress')
  const assignedOnlyAssignments = safeAssignments.filter((a) => a.status === 'Assigned')
  const missedAssignments = safeAssignments.filter((a) => a.status === 'Missed')
  const cancelledAssignments = safeAssignments.filter((a) => a.status === 'Cancelled')

  const completedSessions = safeSessions.filter((s) => s.completion_status === 'Completed')

  const dailySessions = safeSessions.filter((s) => {
    const dt = parseDateSafe(s.completed_at)
    return dt && formatLocalDateKey(dt) === todayKey
  })
  const dailyCompletedSessions = dailySessions.filter(
    (s) => s.completion_status === 'Completed'
  )

  const weeklySessions = safeSessions.filter((s) => {
    const dt = parseDateSafe(s.completed_at)
    return dt && dt >= sevenDaysAgo
  })
  const weeklyCompletedSessions = weeklySessions.filter(
    (s) => s.completion_status === 'Completed'
  )

  const monthlySessions = safeSessions.filter((s) => {
    const dt = parseDateSafe(s.completed_at)
    return dt && dt >= thirtyDaysAgo
  })
  const monthlyCompletedSessions = monthlySessions.filter(
    (s) => s.completion_status === 'Completed'
  )

  const weeklyScheduledAssignments = nonCancelledAssignments.filter((a) => {
    const dt = parseDateSafe(a.scheduled_date)
    return dt && dt >= sevenDaysAgo && dt <= todayStart
  })

  const weeklyCompletedAssignmentsCount = weeklyScheduledAssignments.filter(
    (a) => a.status === 'Completed'
  ).length

  const weeklyCompletionRate =
    weeklyScheduledAssignments.length > 0
      ? Math.round((weeklyCompletedAssignmentsCount / weeklyScheduledAssignments.length) * 100)
      : nonCancelledAssignments.length > 0
        ? Math.round((completedAssignments.length / nonCancelledAssignments.length) * 100)
        : 0

  const totalMinutesCompleted = safeSessions.reduce(
    (sum, s) => sum + Math.max(0, Number(s.completed_duration) || 0),
    0
  )

  const averageProgressPercentage =
    safeProgress.length > 0
      ? Math.round(
          safeProgress.reduce((sum, r) => sum + (Number(r.progress_percentage) || 0), 0) /
            safeProgress.length
        )
      : 0

  // 7-day daily completion series for Recharts BarChart
  const dailyBuckets = new Map()
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(todayStart)
    d.setDate(d.getDate() - offset)
    const key = formatLocalDateKey(d)
    dailyBuckets.set(key, {
      date: key,
      label: formatShortDayLabel(d),
      completed: 0,
      sessions: 0,
      minutes: 0,
    })
  }
  for (const s of safeSessions) {
    const dt = parseDateSafe(s.completed_at)
    const key = dt ? formatLocalDateKey(dt) : null
    if (key && dailyBuckets.has(key)) {
      const bucket = dailyBuckets.get(key)
      bucket.sessions += 1
      bucket.minutes += Math.max(0, Number(s.completed_duration) || 0)
      if (s.completion_status === 'Completed') {
        bucket.completed += 1
      }
    }
  }

  // 4-week rolling series
  const weeklySeries = []
  for (let w = 3; w >= 0; w -= 1) {
    const weekEnd = new Date(todayStart)
    weekEnd.setDate(weekEnd.getDate() - w * 7)
    const weekStart = new Date(weekEnd)
    weekStart.setDate(weekStart.getDate() - 6)

    const matching = safeSessions.filter((s) => {
      const dt = parseDateSafe(s.completed_at)
      if (!dt) return false
      const dayOnly = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate())
      return dayOnly >= weekStart && dayOnly <= weekEnd
    })

    weeklySeries.push({
      week: `W${4 - w}`,
      label: `${formatShortDayLabel(weekStart)}`,
      completed: matching.filter((s) => s.completion_status === 'Completed').length,
      sessions: matching.length,
    })
  }

  // 6-month series
  const monthlySeries = []
  for (let m = 5; m >= 0; m -= 1) {
    const monthStart = new Date(now.getFullYear(), now.getMonth() - m, 1)
    const monthEnd = new Date(now.getFullYear(), now.getMonth() - m + 1, 0, 23, 59, 59, 999)
    const matching = safeSessions.filter((s) => {
      const dt = parseDateSafe(s.completed_at)
      return dt && dt >= monthStart && dt <= monthEnd
    })
    monthlySeries.push({
      month: `${monthStart.getFullYear()}-${String(monthStart.getMonth() + 1).padStart(2, '0')}`,
      label: formatShortMonthLabel(monthStart),
      completed: matching.filter((s) => s.completion_status === 'Completed').length,
      sessions: matching.length,
    })
  }

  const assignmentBreakdown = [
    { name: 'Completed', status: 'Completed', value: completedAssignments.length, color: '#0d9488' },
    {
      name: 'In Progress',
      status: 'In Progress',
      value: inProgressAssignments.length,
      color: '#0284c7',
    },
    {
      name: 'Assigned',
      status: 'Assigned',
      value: assignedOnlyAssignments.length,
      color: '#6366f1',
    },
    { name: 'Missed', status: 'Missed', value: missedAssignments.length, color: '#f59e0b' },
    { name: 'Cancelled', status: 'Cancelled', value: cancelledAssignments.length, color: '#94a3b8' },
  ]

  const progressTrajectory = [...safeProgress]
    .sort((a, b) => new Date(a.recorded_at) - new Date(b.recorded_at))
    .map((row) => ({
      id: row.id,
      date: formatLocalDateKey(row.recorded_at) || '',
      label: formatShortDayLabel(row.recorded_at),
      progress_percentage: Number(row.progress_percentage) || 0,
      exerciseTitle: row.exercise?.title || 'Rehab Exercise',
    }))

  return {
    todayDateStr: todayKey,
    totalAssignments: safeAssignments.length,
    todayAssignments,
    todayAssignmentsCount: todayAssignments.length,
    todayCompletedCount: todayAssignments.filter((a) => a.status === 'Completed').length,
    completedAssignmentsCount: completedAssignments.length,
    pendingAssignmentsCount: pendingAssignments.length,
    inProgressAssignmentsCount: inProgressAssignments.length,
    missedAssignmentsCount: missedAssignments.length,
    cancelledAssignmentsCount: cancelledAssignments.length,
    totalSessions: safeSessions.length,
    totalCompletedSessions: completedSessions.length,
    dailySessionsCount: dailySessions.length,
    dailyCompletedCount: dailyCompletedSessions.length,
    weeklySessionsCount: weeklySessions.length,
    weeklyCompletedCount: weeklyCompletedSessions.length,
    monthlySessionsCount: monthlySessions.length,
    monthlyCompletedCount: monthlyCompletedSessions.length,
    weeklyCompletionRate,
    totalMinutesCompleted,
    averageProgressPercentage,
    dailySeries: Array.from(dailyBuckets.values()),
    weeklySeries,
    monthlySeries,
    assignmentBreakdown,
    progressTrajectory,
  }
}

function mapPublicTherapistDirectoryRow(row, profile = null) {
  return {
    user_id: row.user_id,
    full_name: row.full_name || profile?.full_name || 'Verified Occupational Therapist',
    qualification: row.qualification ?? '',
    specialization: row.specialization ?? '',
    experience_years: row.experience_years ?? null,
    clinic_name: row.clinic_name ?? '',
    licensing_state: row.licensing_state ?? '',
    verification_status: row.verification_status ?? VERIFICATION_STATUS.VERIFIED,
  }
}

export async function getVerifiedTherapistsDirectory() {
  const client = requireSupabase()

  const { data, error } = await client.rpc('get_verified_therapists')
  if (!error) {
    return (data ?? []).map((row) => mapPublicTherapistDirectoryRow(row))
  }

  const isMissingRpc =
    error.code === 'PGRST202' ||
    error.code === '42883' ||
    /get_verified_therapists/i.test(error.message || '')

  if (!isMissingRpc) {
    throw error
  }

  // Fallback for environments where 003_phase3_security_hardening.sql is not applied yet.
  const { data: tpRows, error: tpError } = await client
    .from('therapist_profiles')
    .select(
      'user_id, qualification, specialization, experience_years, clinic_name, licensing_state, verification_status'
    )
    .eq('verification_status', VERIFICATION_STATUS.VERIFIED)
    .order('created_at', { ascending: false })

  if (tpError) throw tpError
  if (!tpRows?.length) return []

  const profileMap = await fetchProfileMap(
    client,
    tpRows.map((row) => row.user_id),
    'id, full_name, role'
  )

  return tpRows
    .filter((row) => {
      const profile = profileMap.get(row.user_id)
      return !profile || profile.role === ROLES.THERAPIST
    })
    .map((row) => mapPublicTherapistDirectoryRow(row, profileMap.get(row.user_id)))
}

export async function getAssignedTherapistsForPatient(patientId) {
  if (!patientId) return []
  const client = requireSupabase()

  const { data: relations, error } = await client
    .from('patient_therapists')
    .select('id, patient_id, therapist_id, assigned_at, status')
    .eq('patient_id', patientId)
    .eq('status', 'active')
    .order('assigned_at', { ascending: false })

  if (error) throw error
  if (!relations?.length) return []

  const therapistIds = relations.map((r) => r.therapist_id).filter(Boolean)
  const profileMap = await fetchProfileMap(client, therapistIds, PROFILE_COLUMNS)

  const therapistProfileMap = new Map()
  try {
    const { data: therapistProfiles, error: tpError } = await client
      .from('therapist_profiles')
      .select(THERAPIST_PROFILE_COLUMNS)
      .in('user_id', therapistIds)

    if (!tpError && therapistProfiles) {
      for (const tp of therapistProfiles) {
        therapistProfileMap.set(tp.user_id, tp)
      }
    }
  } catch {
    // Keep relationship records even if therapist_profiles detail is restricted.
  }

  return relations.map((rel) => {
    const profile = profileMap.get(rel.therapist_id) ?? null
    const therapistProfile = therapistProfileMap.get(rel.therapist_id) ?? null
    return {
      ...rel,
      therapist: profile,
      therapist_profile: therapistProfile,
      full_name: profile?.full_name ?? 'Assigned Occupational Therapist',
      email: profile?.email ?? '',
      phone: profile?.phone ?? '',
      qualification: therapistProfile?.qualification ?? '',
      specialization: therapistProfile?.specialization ?? '',
      experience_years: therapistProfile?.experience_years ?? null,
      clinic_name: therapistProfile?.clinic_name ?? '',
      verification_status: therapistProfile?.verification_status ?? null,
    }
  })
}

export async function getAssignedPatientsForTherapist(
  therapistId,
  { includeInactive = false } = {}
) {
  if (!therapistId) return []
  const client = requireSupabase()

  let query = client
    .from('patient_therapists')
    .select('id, patient_id, therapist_id, assigned_at, status')
    .eq('therapist_id', therapistId)
    .order('assigned_at', { ascending: false })

  if (!includeInactive) {
    query = query.eq('status', 'active')
  }

  const { data: relations, error } = await query
  if (error) throw error
  if (!relations?.length) return []

  const patientIds = relations.map((r) => r.patient_id).filter(Boolean)
  const profileMap = await fetchProfileMap(client, patientIds, PROFILE_COLUMNS)

  const patientProfileMap = new Map()
  try {
    const { data: patientProfiles, error: ppError } = await client
      .from('patient_profiles')
      .select(PATIENT_PROFILE_COLUMNS)
      .in('user_id', patientIds)

    if (!ppError && patientProfiles) {
      for (const pp of patientProfiles) {
        patientProfileMap.set(pp.user_id, pp)
      }
    }
  } catch {
    // Keep assigned rows if a patient_profiles record does not exist yet or is restricted.
  }

  return relations.map((rel) => {
    const profile = profileMap.get(rel.patient_id) ?? null
    const patientProfile = patientProfileMap.get(rel.patient_id) ?? null
    const isActiveRelationship = rel.status === 'active'
    const hasProfileAccess = Boolean(profile)
    return {
      ...rel,
      patient: profile,
      patient_profile: patientProfile,
      is_active_relationship: isActiveRelationship,
      has_profile_access: hasProfileAccess,
      full_name:
        profile?.full_name ??
        (isActiveRelationship ? 'Assigned Patient' : 'Restricted Patient Record'),
      email: profile?.email ?? '',
      phone: profile?.phone ?? '',
      date_of_birth: patientProfile?.date_of_birth ?? null,
      rehab_focus: patientProfile?.rehab_focus ?? '',
      rehabilitation_notes: patientProfile?.rehabilitation_notes ?? '',
      referring_clinic: patientProfile?.referring_clinic ?? '',
    }
  })
}

export async function getAssignmentsForPatient(patientId) {
  if (!patientId) return []
  const client = requireSupabase()

  const { data, error } = await client
    .from('exercise_assignments')
    .select(`${ASSIGNMENT_COLUMNS}, exercise:exercises(${EXERCISE_SUMMARY_COLUMNS})`)
    .eq('patient_id', patientId)
    .order('scheduled_date', { ascending: true })
    .order('created_at', { ascending: false })

  if (error) throw error
  const rows = data ?? []
  if (rows.length === 0) return []

  const therapistMap = await fetchProfileMap(
    client,
    rows.map((r) => r.therapist_id),
    'id, full_name, role'
  )

  return rows.map((row) => {
    const therapist = therapistMap.get(row.therapist_id) ?? null
    return {
      ...row,
      therapist,
      therapist_name: therapist?.full_name ?? null,
    }
  })
}

export async function getAssignmentsForTherapist(therapistId) {
  if (!therapistId) return []
  const client = requireSupabase()

  const { data, error } = await client
    .from('exercise_assignments')
    .select(`${ASSIGNMENT_COLUMNS}, exercise:exercises(${EXERCISE_SUMMARY_COLUMNS})`)
    .eq('therapist_id', therapistId)
    .order('scheduled_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw error
  const rows = data ?? []
  if (rows.length === 0) return []

  const patientMap = await fetchProfileMap(
    client,
    rows.map((r) => r.patient_id),
    'id, full_name, email, role'
  )

  return rows.map((row) => {
    const patient = patientMap.get(row.patient_id) ?? null
    return {
      ...row,
      patient,
      patient_name: patient?.full_name ?? null,
    }
  })
}

export async function getExerciseSessionsForPatient(patientId) {
  if (!patientId) return []
  const client = requireSupabase()

  const { data, error } = await client
    .from('exercise_sessions')
    .select(
      `${SESSION_COLUMNS}, exercise:exercises(id, title, category, difficulty, duration_minutes, repetitions)`
    )
    .eq('patient_id', patientId)
    .order('completed_at', { ascending: false })

  if (error) throw error
  return data ?? []
}

export async function getPatientProgress(patientId) {
  if (!patientId) return []
  const client = requireSupabase()

  const { data, error } = await client
    .from('patient_progress')
    .select(`${PROGRESS_COLUMNS}, exercise:exercises(id, title, category, difficulty)`)
    .eq('patient_id', patientId)
    .order('recorded_at', { ascending: true })

  if (error) throw error
  return data ?? []
}

export async function getPatientClinicalSummaryForTherapist(patientId, therapistId = null) {
  if (!patientId) throw new Error('Patient ID is required.')
  const client = requireSupabase()

  let resolvedTherapistId = therapistId
  if (!resolvedTherapistId) {
    try {
      const { data: authData } = await client.auth.getUser()
      resolvedTherapistId = authData?.user?.id ?? null
    } catch {
      resolvedTherapistId = null
    }
  }

  const relationPromise = resolvedTherapistId
    ? client
        .from('patient_therapists')
        .select('id, patient_id, therapist_id, assigned_at, status')
        .eq('patient_id', patientId)
        .eq('therapist_id', resolvedTherapistId)
        .maybeSingle()
    : Promise.resolve({ data: null, error: null })

  const appointmentsPromise = resolvedTherapistId
    ? client
        .from('appointments')
        .select('id, status')
        .eq('patient_id', patientId)
        .eq('therapist_id', resolvedTherapistId)
    : Promise.resolve({ data: [], error: null })

  const [
    profileRes,
    patientProfileRes,
    relationRes,
    appointmentsRes,
    assignments,
    sessions,
    progress,
  ] = await Promise.all([
    client.from('profiles').select(PROFILE_COLUMNS).eq('id', patientId).maybeSingle(),
    client
      .from('patient_profiles')
      .select(PATIENT_PROFILE_COLUMNS)
      .eq('user_id', patientId)
      .maybeSingle(),
    relationPromise,
    appointmentsPromise,
    getAssignmentsForPatient(patientId),
    getExerciseSessionsForPatient(patientId),
    getPatientProgress(patientId),
  ])

  if (profileRes.error) throw profileRes.error
  if (patientProfileRes.error) throw patientProfileRes.error
  if (relationRes.error) throw relationRes.error
  if (appointmentsRes.error) throw appointmentsRes.error

  const relationship = relationRes.data ?? null
  const relationshipStatus = relationship?.status ?? null
  const appointmentRows = appointmentsRes.data ?? []
  const hasActiveAppointment = appointmentRows.some(
    (appt) => appt.status === 'scheduled' || appt.status === 'rescheduled'
  )
  const hasCompletedAppointment = appointmentRows.some((appt) => appt.status === 'completed')
  const canWriteClinical = relationshipStatus === 'active' || hasActiveAppointment
  const isReadOnlyHistorical =
    !canWriteClinical &&
    Boolean(profileRes.data) &&
    (hasCompletedAppointment ||
      relationshipStatus === 'paused' ||
      relationshipStatus === 'completed')

  return {
    profile: profileRes.data ?? null,
    patientProfile: patientProfileRes.data ?? null,
    relationship,
    relationshipStatus,
    hasActiveAppointment,
    hasCompletedAppointment,
    canWriteClinical,
    isReadOnlyHistorical,
    assignments,
    sessions,
    progress,
    metrics: summarizePatientMetrics(assignments, sessions, progress),
  }
}

export async function updatePatientClinicalNotes(patientId, updates = {}) {
  if (!patientId) throw new Error('Patient ID is required.')
  const client = requireSupabase()

  // Database trigger strictly permits therapists to update only rehabilitation_notes and rehab_focus.
  const payload = {}
  const rehabNotes = updates.rehabilitation_notes ?? updates.rehabilitationNotes
  if (rehabNotes !== undefined) {
    payload.rehabilitation_notes = normalizeOptionalText(rehabNotes)
  }

  const rehabFocus = updates.rehab_focus ?? updates.rehabFocus
  if (rehabFocus !== undefined) {
    payload.rehab_focus = normalizeOptionalText(rehabFocus)
  }

  if (Object.keys(payload).length === 0) {
    const { data, error } = await client
      .from('patient_profiles')
      .select(PATIENT_PROFILE_COLUMNS)
      .eq('user_id', patientId)
      .maybeSingle()
    if (error) throw error
    return data
  }

  payload.updated_at = new Date().toISOString()

  const { data, error } = await client
    .from('patient_profiles')
    .update(payload)
    .eq('user_id', patientId)
    .select(PATIENT_PROFILE_COLUMNS)
    .maybeSingle()

  if (error) throw error
  if (!data) {
    throw new Error(
      'Unable to update clinical notes. Ensure the patient profile exists and your care relationship permits active edits.'
    )
  }
  return data
}

export async function createExerciseAssignment(payload = {}) {
  const client = requireSupabase()
  const patientId = payload.patient_id ?? payload.patientId
  const exerciseId = payload.exercise_id ?? payload.exerciseId
  let therapistId = payload.therapist_id ?? payload.therapistId

  if (!therapistId) {
    const { data: authData, error: authError } = await client.auth.getUser()
    if (authError) throw authError
    therapistId = authData?.user?.id
  }

  if (!patientId) throw new Error('Please select a patient.')
  if (!therapistId) throw new Error('Therapist ID is required.')
  if (!exerciseId) throw new Error('Please select an exercise.')
  if (patientId === therapistId) {
    throw new Error('Patient and therapist must be different users.')
  }

  const targetReps = Number(payload.target_repetitions ?? payload.targetRepetitions)
  const targetDuration = Number(payload.target_duration ?? payload.targetDuration)
  if (!Number.isFinite(targetReps) || targetReps <= 0) {
    throw new Error('Target repetitions must be greater than 0.')
  }
  if (!Number.isFinite(targetDuration) || targetDuration <= 0) {
    throw new Error('Target duration must be greater than 0 minutes.')
  }

  const status = payload.status || 'Assigned'
  if (!VALID_ASSIGNMENT_STATUSES.has(status)) {
    throw new Error(`Invalid assignment status: ${status}`)
  }

  const scheduledDate =
    payload.scheduled_date ?? payload.scheduledDate ?? formatLocalDateKey(new Date())
  if (!scheduledDate || !parseDateSafe(scheduledDate)) {
    throw new Error('Please provide a valid scheduled date.')
  }

  const { data, error } = await client
    .from('exercise_assignments')
    .insert({
      patient_id: patientId,
      therapist_id: therapistId,
      exercise_id: exerciseId,
      instructions: normalizeOptionalText(payload.instructions),
      target_repetitions: Math.round(targetReps),
      target_duration: Math.round(targetDuration),
      scheduled_date: scheduledDate,
      status,
    })
    .select(`${ASSIGNMENT_COLUMNS}, exercise:exercises(${EXERCISE_SUMMARY_COLUMNS})`)
    .single()

  if (error) throw error
  return data
}

export async function updateExerciseAssignment(assignmentId, updates = {}) {
  if (!assignmentId) throw new Error('Assignment ID is required.')
  const client = requireSupabase()

  const payload = {}
  if (updates.instructions !== undefined) {
    payload.instructions = updates.instructions?.trim() || null
  }

  const targetReps = updates.target_repetitions ?? updates.targetRepetitions
  if (targetReps !== undefined) {
    const reps = Number(targetReps)
    if (!Number.isFinite(reps) || reps <= 0) {
      throw new Error('Target repetitions must be greater than 0.')
    }
    payload.target_repetitions = Math.round(reps)
  }

  const targetDuration = updates.target_duration ?? updates.targetDuration
  if (targetDuration !== undefined) {
    const duration = Number(targetDuration)
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error('Target duration must be greater than 0 minutes.')
    }
    payload.target_duration = Math.round(duration)
  }

  const scheduledDate = updates.scheduled_date ?? updates.scheduledDate
  if (scheduledDate !== undefined) {
    if (!scheduledDate || !parseDateSafe(scheduledDate)) {
      throw new Error('Please provide a valid scheduled date.')
    }
    payload.scheduled_date = scheduledDate
  }

  if (updates.status !== undefined) {
    if (!VALID_ASSIGNMENT_STATUSES.has(updates.status)) {
      throw new Error(`Invalid assignment status: ${updates.status}`)
    }
    payload.status = updates.status
  }

  if (Object.keys(payload).length === 0) {
    const { data, error } = await client
      .from('exercise_assignments')
      .select(`${ASSIGNMENT_COLUMNS}, exercise:exercises(${EXERCISE_SUMMARY_COLUMNS})`)
      .eq('id', assignmentId)
      .single()
    if (error) throw error
    return data
  }

  const { data, error } = await client
    .from('exercise_assignments')
    .update(payload)
    .eq('id', assignmentId)
    .select(`${ASSIGNMENT_COLUMNS}, exercise:exercises(${EXERCISE_SUMMARY_COLUMNS})`)
    .maybeSingle()

  if (error) throw error
  if (!data) {
    throw new Error(
      'Unable to update exercise assignment. Ensure the assignment exists and your care relationship is active.'
    )
  }
  return data
}

export async function cancelExerciseAssignment(assignmentId) {
  return updateExerciseAssignment(assignmentId, { status: 'Cancelled' })
}

export async function logExerciseSession(payload = {}) {
  const client = requireSupabase()
  let patientId = payload.patient_id ?? payload.patientId

  if (!patientId) {
    const { data: authData, error: authError } = await client.auth.getUser()
    if (authError) throw authError
    patientId = authData?.user?.id
  }

  const exerciseId = payload.exercise_id ?? payload.exerciseId
  const assignmentId = payload.assignment_id ?? payload.assignmentId ?? null
  const completedRepetitions = Number(
    payload.completed_repetitions ?? payload.completedRepetitions ?? 0
  )
  const completedDuration = Number(payload.completed_duration ?? payload.completedDuration ?? 0)
  const completionStatus = payload.completion_status ?? payload.completionStatus ?? 'Completed'

  if (!patientId) throw new Error('Patient ID is required to log a session.')
  if (!exerciseId) throw new Error('Exercise ID is required to log a session.')
  if (!Number.isFinite(completedRepetitions) || completedRepetitions < 0) {
    throw new Error('Completed repetitions must be 0 or greater.')
  }
  if (!Number.isFinite(completedDuration) || completedDuration < 0) {
    throw new Error('Completed duration must be 0 or greater.')
  }
  if (!VALID_SESSION_STATUSES.has(completionStatus)) {
    throw new Error(`Invalid session completion status: ${completionStatus}`)
  }

  const insertPayload = {
    patient_id: patientId,
    assignment_id: assignmentId || null,
    exercise_id: exerciseId,
    completed_repetitions: Math.round(completedRepetitions),
    completed_duration: Math.round(completedDuration),
    completion_status: completionStatus,
    patient_notes: (payload.patient_notes ?? payload.patientNotes)?.trim() || null,
  }

  if (payload.completed_at ?? payload.completedAt) {
    insertPayload.completed_at = payload.completed_at ?? payload.completedAt
  }

  const { data, error } = await client
    .from('exercise_sessions')
    .insert(insertPayload)
    .select(
      `${SESSION_COLUMNS}, exercise:exercises(id, title, category, difficulty, duration_minutes, repetitions)`
    )
    .single()

  if (error) throw error
  return data
}

export async function createAppointment(payload = {}) {
  const client = requireSupabase()
  const patientId = payload.patient_id ?? payload.patientId
  const therapistId = payload.therapist_id ?? payload.therapistId

  const rawAppointmentDate = payload.appointment_date ?? payload.appointmentDate
  const sessionMode = payload.session_mode ?? payload.sessionMode ?? 'telehealth'
  const status = payload.status ?? 'scheduled'

  if (!patientId) throw new Error('Patient is required to schedule an appointment.')
  if (!therapistId) throw new Error('Therapist is required to schedule an appointment.')
  if (patientId === therapistId) {
    throw new Error('Patient and therapist must be different users.')
  }
  const appointmentDate = parseIsoDateTimeSafe(rawAppointmentDate)
  if (!appointmentDate) {
    throw new Error('Please provide a valid appointment date and time.')
  }
  if (!VALID_SESSION_MODES.has(sessionMode)) {
    throw new Error(`Invalid session mode: ${sessionMode}`)
  }
  if (!VALID_APPOINTMENT_STATUSES.has(status)) {
    throw new Error(`Invalid appointment status: ${status}`)
  }

  const { data, error } = await client
    .from('appointments')
    .insert({
      patient_id: patientId,
      therapist_id: therapistId,
      appointment_date: appointmentDate,
      session_mode: sessionMode,
      status,
      notes: normalizeOptionalText(payload.notes),
    })
    .select(APPOINTMENT_COLUMNS)
    .single()

  if (error) throw error
  return data
}

export async function updateAppointment(appointmentId, updates = {}) {
  if (!appointmentId) throw new Error('Appointment ID is required.')
  const client = requireSupabase()

  const payload = {}
  const rawAppointmentDate = updates.appointment_date ?? updates.appointmentDate
  if (rawAppointmentDate !== undefined) {
    const parsedIso = parseIsoDateTimeSafe(rawAppointmentDate)
    if (!parsedIso) {
      throw new Error('Please provide a valid appointment date and time.')
    }
    payload.appointment_date = parsedIso
  }

  const sessionMode = updates.session_mode ?? updates.sessionMode
  if (sessionMode !== undefined) {
    if (!VALID_SESSION_MODES.has(sessionMode)) {
      throw new Error(`Invalid session mode: ${sessionMode}`)
    }
    payload.session_mode = sessionMode
  }

  if (updates.status !== undefined) {
    if (!VALID_APPOINTMENT_STATUSES.has(updates.status)) {
      throw new Error(`Invalid appointment status: ${updates.status}`)
    }
    payload.status = updates.status
  }

  if (updates.notes !== undefined) {
    payload.notes = normalizeOptionalText(updates.notes)
  }

  if (Object.keys(payload).length === 0) {
    const { data: existing, error: fetchError } = await client
      .from('appointments')
      .select(APPOINTMENT_COLUMNS)
      .eq('id', appointmentId)
      .maybeSingle()
    if (fetchError) throw fetchError
    if (!existing) throw new Error('Appointment not found.')
    return existing
  }

  if (payload.status !== undefined) {
    const { data: current, error: currentError } = await client
      .from('appointments')
      .select('id, status')
      .eq('id', appointmentId)
      .maybeSingle()

    if (currentError) throw currentError
    if (!current) {
      throw new Error('Appointment not found or you do not have permission to view it.')
    }
    if (current.status === 'cancelled' && payload.status !== 'cancelled') {
      throw new Error(
        'Cancelled appointments cannot be reopened or marked completed. Schedule a new appointment instead.'
      )
    }
    if (current.status === 'completed' && payload.status !== 'completed') {
      throw new Error('Completed appointments cannot be changed to another status.')
    }
  }

  const { data, error } = await client
    .from('appointments')
    .update(payload)
    .eq('id', appointmentId)
    .select(APPOINTMENT_COLUMNS)
    .maybeSingle()

  if (error) throw error
  if (!data) {
    throw new Error(
      'Unable to update this appointment. Completed or cancelled appointments without an active care link cannot be modified.'
    )
  }
  return data
}

export async function adminGetPlatformAssignments() {
  const client = requireSupabase()

  const [relationsRes, profilesRes, therapistProfilesRes] = await Promise.all([
    client
      .from('patient_therapists')
      .select('id, patient_id, therapist_id, assigned_at, status')
      .order('assigned_at', { ascending: false }),
    client
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .order('created_at', { ascending: false }),
    client.from('therapist_profiles').select(THERAPIST_PROFILE_COLUMNS),
  ])

  if (relationsRes.error) throw relationsRes.error
  if (profilesRes.error) throw profilesRes.error
  if (therapistProfilesRes.error) throw therapistProfilesRes.error

  const profiles = profilesRes.data ?? []
  const therapistProfiles = therapistProfilesRes.data ?? []
  const relations = relationsRes.data ?? []

  const profileById = new Map(profiles.map((p) => [p.id, p]))
  const therapistProfileById = new Map(therapistProfiles.map((tp) => [tp.user_id, tp]))

  const patients = profiles.filter((p) => p.role === ROLES.PATIENT)
  const admins = profiles.filter((p) => p.role === ROLES.ADMIN)
  const therapists = profiles
    .filter((p) => p.role === ROLES.THERAPIST)
    .map((p) => {
      const tp = therapistProfileById.get(p.id) ?? null
      return {
        ...p,
        therapist_profile: tp,
        verification_status: tp?.verification_status ?? VERIFICATION_STATUS.PENDING,
        specialization: tp?.specialization ?? '',
        clinic_name: tp?.clinic_name ?? '',
      }
    })

  const verifiedTherapists = therapists.filter(
    (t) => t.verification_status === VERIFICATION_STATUS.VERIFIED
  )

  const assignments = relations.map((rel) => {
    const patient = profileById.get(rel.patient_id) ?? null
    const therapist = profileById.get(rel.therapist_id) ?? null
    const therapistProfile = therapistProfileById.get(rel.therapist_id) ?? null
    return {
      ...rel,
      patient,
      therapist,
      therapist_profile: therapistProfile,
      patient_name: patient?.full_name ?? 'Unknown Patient',
      therapist_name: therapist?.full_name ?? 'Unknown Therapist',
    }
  })

  return {
    assignments,
    patients,
    therapists,
    verifiedTherapists,
    admins,
  }
}

export async function adminAssignPatientTherapist({
  patientId,
  therapistId,
  status = 'active',
} = {}) {
  if (!patientId) throw new Error('Please select a patient.')
  if (!therapistId) throw new Error('Please select a verified therapist.')
  if (patientId === therapistId) {
    throw new Error('Patient and therapist must be different accounts.')
  }
  if (!VALID_RELATION_STATUSES.has(status)) {
    throw new Error(`Invalid care relationship status: ${status}`)
  }

  const client = requireSupabase()
  const [{ data: targetProfiles, error: profileErr }, { data: tpRow, error: tpErr }] =
    await Promise.all([
      client.from('profiles').select('id, role').in('id', [patientId, therapistId]),
      client
        .from('therapist_profiles')
        .select('user_id, verification_status')
        .eq('user_id', therapistId)
        .maybeSingle(),
    ])

  if (profileErr) throw profileErr
  if (tpErr) throw tpErr

  const patientRow = (targetProfiles ?? []).find((p) => p.id === patientId)
  const therapistRow = (targetProfiles ?? []).find((p) => p.id === therapistId)

  if (!patientRow || patientRow.role !== ROLES.PATIENT) {
    throw new Error('Selected patient account does not have the patient role.')
  }
  if (!therapistRow || therapistRow.role !== ROLES.THERAPIST) {
    throw new Error('Selected therapist account does not have the therapist role.')
  }
  if (!tpRow || tpRow.verification_status !== VERIFICATION_STATUS.VERIFIED) {
    throw new Error('Only verified occupational therapists can be assigned to patients.')
  }

  const { data, error } = await client
    .from('patient_therapists')
    .upsert(
      {
        patient_id: patientId,
        therapist_id: therapistId,
        status,
        assigned_at: new Date().toISOString(),
      },
      { onConflict: 'patient_id,therapist_id' }
    )
    .select('id, patient_id, therapist_id, assigned_at, status')
    .single()

  if (error) throw error
  return data
}

export async function adminUpdatePatientTherapistStatus(id, status) {
  if (!id) throw new Error('Relationship ID is required.')
  if (!VALID_RELATION_STATUSES.has(status)) {
    throw new Error(`Invalid relationship status: ${status}`)
  }

  const client = requireSupabase()
  const { data, error } = await client
    .from('patient_therapists')
    .update({ status })
    .eq('id', id)
    .select('id, patient_id, therapist_id, assigned_at, status')
    .single()

  if (error) throw error
  return data
}

export async function adminDeletePatientTherapist(relationshipId) {
  if (!relationshipId) throw new Error('Relationship ID is required.')
  const client = requireSupabase()

  const { data, error } = await client
    .from('patient_therapists')
    .delete()
    .eq('id', relationshipId)
    .select('id')
    .maybeSingle()

  if (error) throw error
  if (!data) {
    throw new Error('Care relationship not found or you do not have permission to remove it.')
  }
  return data
}

export async function adminDeleteAppointment(appointmentId) {
  if (!appointmentId) throw new Error('Appointment ID is required.')
  const client = requireSupabase()

  const { data, error } = await client
    .from('appointments')
    .delete()
    .eq('id', appointmentId)
    .select('id')
    .maybeSingle()

  if (error) throw error
  if (!data) {
    throw new Error('Appointment not found or you do not have permission to delete it.')
  }
  return data
}

export async function adminGetActivitySummary() {
  const client = requireSupabase()

  const [exercisesRes, relationsRes, assignmentsRes, sessionsRes, appointmentsRes] =
    await Promise.all([
      client.from('exercises').select('id, is_published', { count: 'exact' }),
      client.from('patient_therapists').select('id, status', { count: 'exact' }),
      client.from('exercise_assignments').select('id, status', { count: 'exact' }),
      client.from('exercise_sessions').select('id, completion_status', { count: 'exact' }),
      client.from('appointments').select('id, status', { count: 'exact' }),
    ])

  if (exercisesRes.error) throw exercisesRes.error
  if (relationsRes.error) throw relationsRes.error
  if (assignmentsRes.error) throw assignmentsRes.error
  if (sessionsRes.error) throw sessionsRes.error
  if (appointmentsRes.error) throw appointmentsRes.error

  const exerciseRows = exercisesRes.data ?? []
  const relationRows = relationsRes.data ?? []
  const assignmentRows = assignmentsRes.data ?? []
  const sessionRows = sessionsRes.data ?? []
  const appointmentRows = appointmentsRes.data ?? []

  return {
    exercises: exercisesRes.count ?? exerciseRows.length,
    publishedExercises: exerciseRows.filter((e) => e.is_published).length,
    patientTherapists: relationsRes.count ?? relationRows.length,
    activePatientTherapists: relationRows.filter((r) => r.status === 'active').length,
    exerciseAssignments: assignmentsRes.count ?? assignmentRows.length,
    completedAssignments: assignmentRows.filter((a) => a.status === 'Completed').length,
    exerciseSessions: sessionsRes.count ?? sessionRows.length,
    completedSessions: sessionRows.filter((s) => s.completion_status === 'Completed').length,
    appointments: appointmentsRes.count ?? appointmentRows.length,
  }
}

export const patientManagementService = {
  summarizePatientMetrics,
  getVerifiedTherapistsDirectory,
  getAssignedTherapistsForPatient,
  getAssignedPatientsForTherapist,
  getPatientClinicalSummaryForTherapist,
  updatePatientClinicalNotes,
  getAssignmentsForPatient,
  getAssignmentsForTherapist,
  createExerciseAssignment,
  updateExerciseAssignment,
  cancelExerciseAssignment,
  logExerciseSession,
  getExerciseSessionsForPatient,
  getPatientProgress,
  createAppointment,
  updateAppointment,
  adminGetPlatformAssignments,
  adminAssignPatientTherapist,
  adminUpdatePatientTherapistStatus,
  adminDeletePatientTherapist,
  adminDeleteAppointment,
  adminGetActivitySummary,
}
