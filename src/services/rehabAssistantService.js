import { EXERCISE_CATEGORIES } from '../lib/constants.js'

export const REHAB_ASSISTANT_DISCLAIMER =
  'Educational & self-management support only — not a medical diagnosis or substitute for individualized clinical advice from your licensed occupational therapist or physician.'

const RED_FLAG_PATTERNS = [
  /\bsharp\s+pain\b/i,
  /\bsevere\s+pain\b/i,
  /\bworsening\s+pain\b/i,
  /\bchest\s*(pain|tightness|discomfort)\b/i,
  /\bshort(ness)?\s+of\s+breath\b/i,
  /\bdizz(y|iness)\b/i,
  /\blightheaded(ness)?\b/i,
  /\bnumb(ness)?\b/i,
  /\btingl(e|ing)\b/i,
  /\bpins\s+and\s+needles\b/i,
  /\bswell(ing|en)\b/i,
  /\bpain\b/i,
  /\bhurt(s|ing)?\b/i,
  /\bfell\b|\bfall(ing)?\b/i,
]

export function isExternalAiConfigured() {
  return Boolean(import.meta.env?.VITE_AI_API_URL?.trim())
}

export function detectSafetyRedFlags(question = '') {
  const text = String(question || '').trim()
  if (!text) return false
  return RED_FLAG_PATTERNS.some((pattern) => pattern.test(text))
}

export function getQuickPrompts({ hasExercise = false } = {}) {
  if (hasExercise) {
    return [
      { id: 'steps', label: 'Explain steps', prompt: 'How do I perform this exercise step by step?' },
      { id: 'precautions', label: 'Safety precautions', prompt: 'What safety precautions apply to this exercise?' },
      { id: 'targets', label: 'My targets', prompt: 'What are my prescribed repetition and duration targets?' },
      { id: 'pain', label: 'Pain or discomfort', prompt: 'What should I do if I feel pain, tingling, or dizziness?' },
    ]
  }

  return [
    { id: 'today', label: "Today's plan", prompt: 'What exercises should I focus on today?' },
    { id: 'progress', label: 'My progress', prompt: 'Summarize my recent session progress and adherence.' },
    { id: 'pacing', label: 'Safe pacing', prompt: 'How should I pace my home rehabilitation sessions?' },
    { id: 'pain', label: 'Pain or discomfort', prompt: 'What should I do if I feel pain, tingling, or dizziness?' },
  ]
}

function buildSanitizedContext(context = {}) {
  const { exercise, assignment, metrics, rehabFocus, therapistNames, assignments } = context
  return {
    rehabFocus: rehabFocus || null,
    assignedTherapistCount: Array.isArray(therapistNames) ? therapistNames.length : 0,
    exercise: exercise
      ? {
          title: exercise.title,
          category: exercise.category,
          difficulty: exercise.difficulty,
          duration_minutes: exercise.duration_minutes,
          repetitions: exercise.repetitions,
          instructions: Array.isArray(exercise.instructions) ? exercise.instructions : [],
          precautions: exercise.precautions,
        }
      : null,
    assignment: assignment
      ? {
          status: assignment.status,
          target_repetitions: assignment.target_repetitions,
          target_duration: assignment.target_duration,
          scheduled_date: assignment.scheduled_date,
          instructions: assignment.instructions || null,
        }
      : null,
    metrics: metrics
      ? {
          todayAssignmentsCount: metrics.todayAssignmentsCount ?? 0,
          todayCompletedCount: metrics.todayCompletedCount ?? 0,
          pendingAssignmentsCount: metrics.pendingAssignmentsCount ?? 0,
          weeklyCompletionRate: metrics.weeklyCompletionRate ?? 0,
          weeklyCompletedCount: metrics.weeklyCompletedCount ?? 0,
          totalCompletedSessions: metrics.totalCompletedSessions ?? 0,
          totalMinutesCompleted: metrics.totalMinutesCompleted ?? 0,
          averageProgressPercentage: metrics.averageProgressPercentage ?? 0,
        }
      : null,
    activeAssignmentTitles: Array.isArray(assignments)
      ? assignments
          .filter((a) => a.status === 'Assigned' || a.status === 'In Progress')
          .slice(0, 5)
          .map((a) => a.exercise?.title || 'Assigned Exercise')
      : [],
  }
}

function buildRedFlagResponse(context = {}) {
  const { exercise, therapistNames } = context
  const clinicianNote =
    Array.isArray(therapistNames) && therapistNames.length > 0
      ? `your assigned occupational therapist (${therapistNames.join(', ')})`
      : 'your licensed occupational therapist or physician'

  const parts = [
    'Stop the exercise immediately and rest in a comfortable, supported position.',
    `Do not push through sharp pain, swelling, numbness, tingling, dizziness, or unusual discomfort. Contact ${clinicianNote} before resuming this movement.`,
    'If you are experiencing chest discomfort, shortness of breath, fainting, or severe acute symptoms, seek urgent medical attention right away.',
  ]

  if (exercise?.precautions) {
    parts.push(`Exercise precaution on file: "${exercise.precautions}"`)
  }

  parts.push(
    'If you were mid-session, you can log the session as "Stopped Early" with a brief note so your clinician can review how you felt.'
  )

  return {
    answer: parts.join('\n\n'),
    isRedFlag: true,
    mode: 'safety-guard',
    sources: ['Clinical Safety Guardrails', ...(exercise?.precautions ? ['Exercise Precautions'] : [])],
    disclaimer: REHAB_ASSISTANT_DISCLAIMER,
  }
}

function generateLocalGroundedResponse(question, context = {}) {
  const q = String(question || '').trim().toLowerCase()
  const { exercise, assignment, metrics, rehabFocus, therapistNames, assignments } = context
  const sources = []

  if (detectSafetyRedFlags(q)) {
    return buildRedFlagResponse(context)
  }

  // 1. Exercise-specific instructions
  if (
    exercise &&
    (/\bstep|\bhow\b|\bperform|\binstruct|\bdo\s+this|\bform\b|\bposture/.test(q) ||
      q.includes('explain'))
  ) {
    const steps = Array.isArray(exercise.instructions) ? exercise.instructions : []
    sources.push('Exercise Instructions')
    const lines = [`Step-by-step guide for **${exercise.title}** (${exercise.category}, ${exercise.difficulty}):`]

    if (steps.length > 0) {
      steps.forEach((step, idx) => lines.push(`${idx + 1}. ${step}`))
    } else {
      lines.push('No numbered steps are stored on this exercise yet; follow your therapist’s instructions.')
    }

    if (assignment?.instructions) {
      sources.push('Therapist Assignment Note')
      lines.push(`Therapist note for your assignment: "${assignment.instructions}"`)
    }

    const reps = assignment?.target_repetitions ?? exercise.repetitions
    const mins = assignment?.target_duration ?? exercise.duration_minutes
    lines.push(`Pacing reference: ${reps} repetitions over ~${mins} minutes within a pain-free range.`)

    return {
      answer: lines.join('\n'),
      isRedFlag: false,
      mode: 'local-grounded',
      sources,
      disclaimer: REHAB_ASSISTANT_DISCLAIMER,
    }
  }

  // 2. Safety precautions
  if (/\bprecaut|\bsafe|\bstop\b|\bwarning|\bavoid|\brisk/.test(q)) {
    const lines = []
    if (exercise?.precautions) {
      sources.push('Exercise Precautions')
      lines.push(`Safety precautions for **${exercise.title}**:`)
      lines.push(exercise.precautions)
    } else {
      lines.push(
        'General RehabCare safety guidance: move slowly within a comfortable, pain-free range of motion and use sturdy support when seated or standing.'
      )
    }
    lines.push(
      'Stop immediately if you notice sharp or worsening pain, numbness, tingling, swelling, dizziness, or unusual fatigue, and consult your occupational therapist.'
    )
    if (rehabFocus) {
      sources.push('Patient Rehab Focus')
      lines.push(`Your documented rehab focus: ${rehabFocus}.`)
    }

    return {
      answer: lines.join('\n\n'),
      isRedFlag: false,
      mode: 'local-grounded',
      sources: sources.length ? sources : ['Clinical Safety Guardrails'],
      disclaimer: REHAB_ASSISTANT_DISCLAIMER,
    }
  }

  // 3. Targets / Today's plan / Assignments
  if (/\btoday|\btarget|\bassign|\brep|\bduration|\bplan|\bschedul/.test(q)) {
    if (exercise) {
      sources.push(assignment ? 'Therapist Assignment' : 'Exercise Library Defaults')
      const reps = assignment?.target_repetitions ?? exercise.repetitions
      const mins = assignment?.target_duration ?? exercise.duration_minutes
      const lines = [
        assignment
          ? `Your personalized assignment for **${exercise.title}** (${assignment.status}):`
          : `Recommended library baseline for **${exercise.title}**:`,
        `- Target repetitions: ${reps} reps`,
        `- Target duration: ${mins} min`,
      ]
      if (assignment?.scheduled_date) {
        lines.push(`- Scheduled date: ${assignment.scheduled_date}`)
      }
      if (assignment?.instructions) {
        lines.push(`- Therapist instructions: ${assignment.instructions}`)
      }
      return {
        answer: lines.join('\n'),
        isRedFlag: false,
        mode: 'local-grounded',
        sources,
        disclaimer: REHAB_ASSISTANT_DISCLAIMER,
      }
    }

    sources.push('Patient Assignments')
    const activeList = Array.isArray(assignments)
      ? assignments.filter((a) => a.status === 'Assigned' || a.status === 'In Progress')
      : []
    const todayTotal = metrics?.todayAssignmentsCount ?? 0
    const todayDone = metrics?.todayCompletedCount ?? 0

    if (todayTotal > 0) {
      const todayPending = (metrics?.todayAssignments ?? []).filter(
        (a) => a.status !== 'Completed'
      )
      const lines = [
        `Today you have **${todayDone} of ${todayTotal}** scheduled exercises completed.`,
      ]
      if (todayPending.length > 0) {
        lines.push('Remaining for today:')
        todayPending.forEach((a) => {
          lines.push(
            `- ${a.exercise?.title || 'Assigned Exercise'} (${a.target_repetitions} reps, ${a.target_duration} min — ${a.status})`
          )
        })
      } else {
        lines.push('All scheduled exercises for today are marked Completed.')
      }
      return {
        answer: lines.join('\n'),
        isRedFlag: false,
        mode: 'local-grounded',
        sources,
        disclaimer: REHAB_ASSISTANT_DISCLAIMER,
      }
    }

    if (activeList.length > 0) {
      const lines = [
        `You have **${activeList.length}** active assigned exercise(s) overall:`,
        ...activeList
          .slice(0, 5)
          .map(
            (a) =>
              `- ${a.exercise?.title || 'Assigned Exercise'} (Scheduled ${a.scheduled_date || 'TBD'}, ${a.target_repetitions} reps)`
          ),
      ]
      return {
        answer: lines.join('\n'),
        isRedFlag: false,
        mode: 'local-grounded',
        sources,
        disclaimer: REHAB_ASSISTANT_DISCLAIMER,
      }
    }

    return {
      answer:
        'You do not have active therapist-assigned exercises scheduled right now. You can browse published educational demonstrations in **My Exercise Program** across all 7 OT categories.',
      isRedFlag: false,
      mode: 'local-grounded',
      sources,
      disclaimer: REHAB_ASSISTANT_DISCLAIMER,
    }
  }

  // 4. Progress & adherence summary
  if (/\bprogress|\badher|\bsummar|\bstat|\bweek|\bcomplet|\bhistory|\bsession/.test(q)) {
    sources.push('Session & Progress Metrics')
    if (!metrics) {
      return {
        answer:
          'Progress metrics are not loaded yet. Visit the **Progress** or **Sessions** tab after logging a session to review your daily, weekly, and monthly trends.',
        isRedFlag: false,
        mode: 'local-grounded',
        sources,
        disclaimer: REHAB_ASSISTANT_DISCLAIMER,
      }
    }

    const lines = [
      'Here is your current rehabilitation summary from your Supabase records:',
      `- Today: ${metrics.todayCompletedCount ?? 0} of ${metrics.todayAssignmentsCount ?? 0} scheduled assignments completed`,
      `- 7-day adherence rate: ${metrics.weeklyCompletionRate ?? 0}% (${metrics.weeklyCompletedCount ?? 0} completed sessions this week)`,
      `- Overall completed sessions: ${metrics.totalCompletedSessions ?? 0} (${metrics.totalMinutesCompleted ?? 0} active minutes total)`,
      `- Average recorded repetition progress: ${metrics.averageProgressPercentage ?? 0}%`,
    ]
    if (rehabFocus) {
      sources.push('Patient Rehab Focus')
      lines.push(`- Primary rehab focus: ${rehabFocus}`)
    }

    return {
      answer: lines.join('\n'),
      isRedFlag: false,
      mode: 'local-grounded',
      sources,
      disclaimer: REHAB_ASSISTANT_DISCLAIMER,
    }
  }

  // 5. Pacing / fatigue / camera / video guidance
  if (/\bpace|\bpacing|\btired|\bfatigue|\bcamera|\bvideo|\brest/.test(q)) {
    sources.push('Self-Pacing Guidance')
    const lines = [
      'Tips for safe, steady home pacing:',
      '- Move smoothly without bouncing or holding your breath.',
      '- Pause briefly between sets and use the Guided Session Timer to log your actual duration.',
      '- If fatigue reduces your control, choose "In Progress" or "Stopped Early" when logging and add a note for your therapist.',
    ]
    if (exercise?.category && EXERCISE_CATEGORIES.includes(exercise.category)) {
      lines.push(
        `You can also open the optional local Camera Movement Preview below for a live mirror and ${exercise.category} joint/ROM alignment cues.`
      )
    }
    return {
      answer: lines.join('\n'),
      isRedFlag: false,
      mode: 'local-grounded',
      sources,
      disclaimer: REHAB_ASSISTANT_DISCLAIMER,
    }
  }

  // 6. General grounded overview
  const overview = []
  if (exercise) {
    sources.push('Exercise Record')
    overview.push(
      `You are viewing **${exercise.title}** (${exercise.category}, ${exercise.difficulty} level).`
    )
    overview.push(
      `Recommended baseline: ${assignment?.target_repetitions ?? exercise.repetitions} reps / ${assignment?.target_duration ?? exercise.duration_minutes} min.`
    )
  } else {
    sources.push('Patient Dashboard Context')
    overview.push(
      `Your dashboard currently shows ${metrics?.pendingAssignmentsCount ?? 0} pending/in-progress assignments and ${metrics?.totalCompletedSessions ?? 0} completed sessions.`
    )
    if (rehabFocus) overview.push(`Primary rehab focus: ${rehabFocus}.`)
    if (Array.isArray(therapistNames) && therapistNames.length > 0) {
      overview.push(`Assigned therapist(s): ${therapistNames.join(', ')}.`)
    }
  }
  overview.push(
    'Ask me about step-by-step instructions, safety precautions, your repetition targets, safe pacing, or your progress summary.'
  )

  return {
    answer: overview.join('\n\n'),
    isRedFlag: false,
    mode: 'local-grounded',
    sources,
    disclaimer: REHAB_ASSISTANT_DISCLAIMER,
  }
}

/**
 * Generates a grounded rehabilitation guidance response using loaded patient records.
 * Uses an external AI endpoint only when VITE_AI_API_URL is configured; otherwise runs
 * a transparent, deterministic local grounded guide with strict safety red-flag rules.
 */
export async function askRehabAssistant({ question, context = {} } = {}) {
  const trimmedQuestion = String(question || '').trim()
  if (!trimmedQuestion) {
    throw new Error('Please enter a question for the rehabilitation assistant.')
  }

  if (detectSafetyRedFlags(trimmedQuestion)) {
    return buildRedFlagResponse(context)
  }

  const endpoint = import.meta.env?.VITE_AI_API_URL?.trim()
  if (endpoint) {
    try {
      const controller = new AbortController()
      const timeoutId = window.setTimeout(() => controller.abort(), 8000)
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            question: trimmedQuestion,
            context: buildSanitizedContext(context),
          }),
        })
        if (response.ok) {
          const payload = await response.json()
          const remoteAnswer =
            typeof payload?.answer === 'string' ? payload.answer.trim() : ''
          if (remoteAnswer) {
            return {
              answer: remoteAnswer,
              isRedFlag: Boolean(payload?.isRedFlag),
              mode: 'external-ai',
              sources: Array.isArray(payload?.sources)
                ? payload.sources
                : ['Configured Clinical AI'],
              disclaimer: REHAB_ASSISTANT_DISCLAIMER,
            }
          }
        }
      } finally {
        window.clearTimeout(timeoutId)
      }
    } catch {
      // Fall back cleanly to deterministic local grounded guidance.
    }
  }

  return generateLocalGroundedResponse(trimmedQuestion, context)
}

export const rehabAssistantService = {
  REHAB_ASSISTANT_DISCLAIMER,
  isExternalAiConfigured,
  detectSafetyRedFlags,
  getQuickPrompts,
  askRehabAssistant,
}
