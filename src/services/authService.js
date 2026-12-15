import { isSupabaseConfigured, requireSupabase, supabase } from '../lib/supabase'
import { ROLES, ROUTES } from '../lib/constants'

function getRedirectUrl(routePath) {
  if (typeof window === 'undefined') return undefined
  return `${window.location.origin}${routePath}`
}

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

function parseExperienceYears(rawValue) {
  const parsed =
    typeof rawValue === 'number' ? rawValue : Number(String(rawValue ?? '').trim())
  if (!Number.isInteger(parsed)) return 0
  return Math.min(70, Math.max(0, parsed))
}

function formatEmergencyContact(payload) {
  if (payload.emergencyContact?.trim()) {
    return payload.emergencyContact.trim()
  }

  const name = payload.emergencyContactName?.trim() || ''
  const phone = payload.emergencyContactPhone?.trim() || ''

  if (name && phone) return `${name} (${phone})`
  if (name) return name
  if (phone) return phone
  return null
}

/**
 * Auth service for Supabase Auth.
 * Database triggers map raw_user_meta_data into `profiles`,
 * `patient_profiles`, and `therapist_profiles` tables on user creation.
 */
export const authService = {
  isReady() {
    return isSupabaseConfigured
  },

  async getSession() {
    if (!supabase) return null
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    return data.session
  },

  onAuthStateChange(callback) {
    if (!supabase) {
      return { data: { subscription: { unsubscribe: () => {} } } }
    }
    return supabase.auth.onAuthStateChange((event, session) => {
      callback(event, session)
    })
  },

  async signIn({ email, password }) {
    const client = requireSupabase()
    const { data, error } = await client.auth.signInWithPassword({
      email: normalizeEmail(email),
      password,
    })
    if (error) throw error
    return data
  },

  async signUpPatient(payload) {
    const client = requireSupabase()
    const { data, error } = await client.auth.signUp({
      email: normalizeEmail(payload.email),
      password: payload.password,
      options: {
        emailRedirectTo: getRedirectUrl(ROUTES.LOGIN),
        data: {
          role: ROLES.PATIENT,
          full_name: payload.fullName?.trim() || '',
          phone: payload.phone?.trim() || null,
          date_of_birth: payload.dateOfBirth || null,
          emergency_contact: formatEmergencyContact(payload),
          rehabilitation_notes: payload.rehabilitationNotes?.trim() || null,
          rehab_focus: payload.rehabFocus || null,
          referring_clinic: payload.referringClinic?.trim() || null,
        },
      },
    })
    if (error) throw error
    return data
  },

  async signUpTherapist(payload) {
    const client = requireSupabase()
    const { data, error } = await client.auth.signUp({
      email: normalizeEmail(payload.email),
      password: payload.password,
      options: {
        emailRedirectTo: getRedirectUrl(ROUTES.LOGIN),
        data: {
          role: ROLES.THERAPIST,
          full_name: payload.fullName?.trim() || '',
          phone: payload.phone?.trim() || null,
          qualification: payload.qualification?.trim() || '',
          specialization: (payload.specialization ?? payload.specialty ?? '').trim(),
          experience_years: parseExperienceYears(
            payload.experienceYears ?? payload.yearsExperience
          ),
          license_number: payload.licenseNumber?.trim() || null,
          licensing_state: payload.licensingState?.trim() || null,
          clinic_name: payload.clinicName?.trim() || null,
        },
      },
    })
    if (error) throw error
    return data
  },

  async resetPasswordForEmail(email) {
    const client = requireSupabase()
    const { data, error } = await client.auth.resetPasswordForEmail(normalizeEmail(email), {
      redirectTo: getRedirectUrl(ROUTES.RESET_PASSWORD),
    })
    if (error) throw error
    return data
  },

  async resendConfirmationEmail(email) {
    const client = requireSupabase()
    const normalizedEmail = normalizeEmail(email)
    if (!normalizedEmail) {
      throw new Error('Enter your email address to resend the confirmation link.')
    }
    const { data, error } = await client.auth.resend({
      type: 'signup',
      email: normalizedEmail,
      options: {
        emailRedirectTo: getRedirectUrl(ROUTES.LOGIN),
      },
    })
    if (error) throw error
    return data
  },

  async updatePassword(newPassword) {
    const client = requireSupabase()
    const { data, error } = await client.auth.updateUser({
      password: newPassword,
    })
    if (error) throw error
    return data
  },

  async signOut() {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) {
      try {
        await supabase.auth.signOut({ scope: 'local' })
      } catch {
        // Ignore local sign-out fallback error and throw original failure.
      }
      throw error
    }
  },
}
