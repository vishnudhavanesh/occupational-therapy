export const ROLES = {
  PATIENT: 'patient',
  THERAPIST: 'therapist',
  ADMIN: 'admin',
}

export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  FORGOT_PASSWORD: '/forgot-password',
  RESET_PASSWORD: '/reset-password',
  REGISTER_PATIENT: '/register/patient',
  REGISTER_THERAPIST: '/register/therapist',
  PATIENT_DASHBOARD: '/patient',
  PATIENT_PROGRAM: '/patient/program',
  PATIENT_EXERCISE_DETAIL: '/patient/exercises/:exerciseId',
  PATIENT_SESSIONS: '/patient/sessions',
  PATIENT_PROGRESS: '/patient/progress',
  THERAPIST_DASHBOARD: '/therapist',
  THERAPIST_PATIENTS: '/therapist/patients',
  THERAPIST_PATIENT_DETAIL: '/therapist/patients/:patientId',
  THERAPIST_PLANS: '/therapist/plans',
  THERAPIST_EXERCISE_DETAIL: '/therapist/exercises/:exerciseId',
  THERAPIST_SCHEDULE: '/therapist/schedule',
  ADMIN_DASHBOARD: '/admin',
  ADMIN_VERIFICATIONS: '/admin/verifications',
  ADMIN_USERS: '/admin/users',
  ADMIN_CLINICS: '/admin/clinics',
}

export const VERIFICATION_STATUS = {
  PENDING: 'pending',
  VERIFIED: 'verified',
  NEEDS_INFO: 'needs_info',
  REJECTED: 'rejected',
}

export const ROLE_HOME_ROUTES = {
  [ROLES.PATIENT]: ROUTES.PATIENT_DASHBOARD,
  [ROLES.THERAPIST]: ROUTES.THERAPIST_DASHBOARD,
  [ROLES.ADMIN]: ROUTES.ADMIN_DASHBOARD,
}

export const REHAB_FOCUS_AREAS = [
  'Upper Extremity & Fine Motor',
  'Stroke & Neurological Recovery',
  'Post-Surgical Hand & Wrist',
  'Activities of Daily Living (ADL)',
  'Cognitive & Sensory Integration',
  'Pediatric Occupational Therapy',
  'Workplace Ergonomics & Mobility',
]

export const THERAPIST_SPECIALTIES = [
  'Orthopedic & Hand Therapy (CHT)',
  'Neurological Rehabilitation',
  'Activities of Daily Living (ADL)',
  'Pediatric Occupational Therapy',
  'Geriatric & Fall Prevention',
  'Cognitive Rehabilitation',
  'Ergonomics & Assistive Technology',
]

export const EXERCISE_CATEGORIES = [
  'Hand and Finger Exercises',
  'Wrist Exercises',
  'Elbow Exercises',
  'Shoulder and Arm Exercises',
  'Fine Motor Skills',
  'Activities of Daily Living (ADL)',
  'General Rehabilitation Exercises',
]

export const EXERCISE_DIFFICULTIES = ['beginner', 'moderate', 'advanced']

export const ASSIGNMENT_STATUSES = [
  'Assigned',
  'In Progress',
  'Completed',
  'Missed',
  'Cancelled',
]

export const SESSION_COMPLETION_STATUSES = [
  'In Progress',
  'Completed',
  'Stopped Early',
]

export const PATIENT_THERAPIST_STATUSES = ['active', 'paused', 'completed']
