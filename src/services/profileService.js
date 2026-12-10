import { ROLES, VERIFICATION_STATUS } from '../lib/constants'
import { requireSupabase } from '../lib/supabase'

const PROFILE_COLUMNS = 'id, full_name, email, phone, role, created_at'
const PATIENT_PROFILE_COLUMNS =
  'user_id, date_of_birth, emergency_contact, rehabilitation_notes, rehab_focus, referring_clinic, created_at, updated_at'
const THERAPIST_PROFILE_COLUMNS =
  'user_id, qualification, specialization, experience_years, license_number, licensing_state, clinic_name, verification_status, created_at, updated_at'
const APPOINTMENT_COLUMNS =
  'id, patient_id, therapist_id, appointment_date, status, session_mode, notes, created_at'
const NOTIFICATION_COLUMNS = 'id, user_id, title, message, is_read, created_at'

const VALID_VERIFICATION_STATUSES = new Set(Object.values(VERIFICATION_STATUS))

function pickAllowedPatientUpdates(updates = {}) {
  const payload = {}

  const dateOfBirth = updates.date_of_birth ?? updates.dateOfBirth
  if (dateOfBirth !== undefined) {
    payload.date_of_birth = dateOfBirth || null
  }

  const emergencyContact = updates.emergency_contact ?? updates.emergencyContact
  if (emergencyContact !== undefined) {
    payload.emergency_contact = emergencyContact?.trim() || null
  }

  const rehabilitationNotes = updates.rehabilitation_notes ?? updates.rehabilitationNotes
  if (rehabilitationNotes !== undefined) {
    payload.rehabilitation_notes = rehabilitationNotes?.trim() || null
  }

  const rehabFocus = updates.rehab_focus ?? updates.rehabFocus
  if (rehabFocus !== undefined) {
    payload.rehab_focus = rehabFocus?.trim() || null
  }

  const referringClinic = updates.referring_clinic ?? updates.referringClinic
  if (referringClinic !== undefined) {
    payload.referring_clinic = referringClinic?.trim() || null
  }

  return payload
}

export const profileService = {
  async getMyProfile(userId) {
    if (!userId) return null
    const client = requireSupabase()
    const { data, error } = await client
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', userId)
      .maybeSingle()

    if (error) throw error
    return data
  },

  async updateMyProfile(userId, updates = {}) {
    const client = requireSupabase()
    const payload = {}

    const fullName = updates.full_name ?? updates.fullName
    if (fullName !== undefined) {
      payload.full_name = fullName.trim()
    }

    if (updates.phone !== undefined) {
      payload.phone = updates.phone?.trim() || null
    }

    if (Object.keys(payload).length === 0) {
      return this.getMyProfile(userId)
    }

    const { data, error } = await client
      .from('profiles')
      .update(payload)
      .eq('id', userId)
      .select(PROFILE_COLUMNS)
      .single()

    if (error) throw error
    return data
  },

  async getMyPatientProfile(userId) {
    if (!userId) return null
    const client = requireSupabase()
    const { data, error } = await client
      .from('patient_profiles')
      .select(PATIENT_PROFILE_COLUMNS)
      .eq('user_id', userId)
      .maybeSingle()

    if (error) throw error
    return data
  },

  async updateMyPatientProfile(userId, updates = {}) {
    const client = requireSupabase()
    const payload = pickAllowedPatientUpdates(updates)

    if (Object.keys(payload).length === 0) {
      return this.getMyPatientProfile(userId)
    }

    payload.updated_at = new Date().toISOString()

    const { data: updated, error: updateError } = await client
      .from('patient_profiles')
      .update(payload)
      .eq('user_id', userId)
      .select(PATIENT_PROFILE_COLUMNS)
      .maybeSingle()

    if (updateError) throw updateError
    if (updated) return updated

    const { data: inserted, error: insertError } = await client
      .from('patient_profiles')
      .insert({ user_id: userId, ...payload })
      .select(PATIENT_PROFILE_COLUMNS)
      .single()

    if (insertError) throw insertError
    return inserted
  },

  async getMyTherapistProfile(userId) {
    if (!userId) return null
    const client = requireSupabase()
    const { data, error } = await client
      .from('therapist_profiles')
      .select(THERAPIST_PROFILE_COLUMNS)
      .eq('user_id', userId)
      .maybeSingle()

    if (error) throw error
    return data
  },

  async getAppointmentsForUser({ userId, role } = {}) {
    const client = requireSupabase()
    let query = client
      .from('appointments')
      .select(APPOINTMENT_COLUMNS)
      .order('appointment_date', { ascending: true })

    if (userId) {
      if (role === ROLES.PATIENT) {
        query = query.eq('patient_id', userId)
      } else if (role === ROLES.THERAPIST) {
        query = query.eq('therapist_id', userId)
      } else if (role !== ROLES.ADMIN) {
        query = query.or(`patient_id.eq.${userId},therapist_id.eq.${userId}`)
      }
    }

    const { data: appointments, error } = await query
    if (error) throw error
    if (!appointments?.length) return []

    const participantIds = Array.from(
      new Set(
        appointments
          .flatMap((item) => [item.patient_id, item.therapist_id])
          .filter(Boolean)
      )
    )

    const profileMap = new Map()
    if (participantIds.length > 0) {
      try {
        const { data: participantProfiles, error: profilesError } = await client
          .from('profiles')
          .select('id, full_name, role')
          .in('id', participantIds)

        if (!profilesError && participantProfiles) {
          for (const row of participantProfiles) {
            profileMap.set(row.id, row)
          }
        }
      } catch {
        // Participant names may be restricted by RLS; keep appointments intact.
      }
    }

    return appointments.map((appointment) => {
      const patientProfile = profileMap.get(appointment.patient_id) ?? null
      const therapistProfile = profileMap.get(appointment.therapist_id) ?? null
      return {
        ...appointment,
        patient_name: patientProfile?.full_name ?? null,
        therapist_name: therapistProfile?.full_name ?? null,
        patient: patientProfile,
        therapist: therapistProfile,
      }
    })
  },

  async getNotificationsForUser(userId) {
    if (!userId) return []
    const client = requireSupabase()
    const { data, error } = await client
      .from('notifications')
      .select(NOTIFICATION_COLUMNS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    if (error) throw error
    return data ?? []
  },

  async markNotificationAsRead(notificationId) {
    const client = requireSupabase()
    const { data, error } = await client
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
      .select(NOTIFICATION_COLUMNS)
      .single()

    if (error) throw error
    return data
  },

  async getAdminOverviewData() {
    const client = requireSupabase()

    const [profilesRes, therapistsRes, appointmentsRes] = await Promise.all([
      client
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .order('created_at', { ascending: false }),
      client
        .from('therapist_profiles')
        .select(THERAPIST_PROFILE_COLUMNS)
        .order('created_at', { ascending: false }),
      client.from('appointments').select('id, status', { count: 'exact' }),
    ])

    if (profilesRes.error) throw profilesRes.error
    if (therapistsRes.error) throw therapistsRes.error
    if (appointmentsRes.error) throw appointmentsRes.error

    const profiles = profilesRes.data ?? []
    const therapistProfiles = therapistsRes.data ?? []
    const appointments = appointmentsRes.data ?? []
    const appointmentCount = appointmentsRes.count ?? appointments.length

    const profileById = new Map(profiles.map((profile) => [profile.id, profile]))
    const therapists = therapistProfiles.map((therapist) => {
      const baseProfile = profileById.get(therapist.user_id) ?? null
      return {
        ...therapist,
        full_name: baseProfile?.full_name ?? '',
        email: baseProfile?.email ?? '',
        phone: baseProfile?.phone ?? '',
        profile: baseProfile,
      }
    })

    return {
      profiles,
      therapistProfiles,
      therapists,
      appointments,
      appointmentCount,
      counts: {
        totalUsers: profiles.length,
        patients: profiles.filter((item) => item.role === ROLES.PATIENT).length,
        therapists: profiles.filter((item) => item.role === ROLES.THERAPIST).length,
        admins: profiles.filter((item) => item.role === ROLES.ADMIN).length,
        pendingVerifications: therapistProfiles.filter(
          (item) => item.verification_status === VERIFICATION_STATUS.PENDING
        ).length,
        verifiedTherapists: therapistProfiles.filter(
          (item) => item.verification_status === VERIFICATION_STATUS.VERIFIED
        ).length,
        needsInfoTherapists: therapistProfiles.filter(
          (item) => item.verification_status === VERIFICATION_STATUS.NEEDS_INFO
        ).length,
        rejectedTherapists: therapistProfiles.filter(
          (item) => item.verification_status === VERIFICATION_STATUS.REJECTED
        ).length,
        appointments: appointmentCount,
      },
    }
  },

  async updateTherapistVerification({ therapistUserId, status }) {
    if (!therapistUserId) {
      throw new Error('Therapist user ID is required.')
    }
    if (!VALID_VERIFICATION_STATUSES.has(status)) {
      throw new Error(`Invalid verification status: ${status}`)
    }

    const client = requireSupabase()
    const { data, error } = await client.rpc('admin_set_therapist_verification', {
      target_user_id: therapistUserId,
      next_status: status,
    })

    if (!error) {
      return data ?? { user_id: therapistUserId, verification_status: status }
    }

    const isMissingRpc =
      error.code === 'PGRST202' ||
      error.code === '42883' ||
      /admin_set_therapist_verification/i.test(error.message || '')

    if (!isMissingRpc) {
      throw new Error(error.message || 'Unable to update therapist verification status.')
    }

    // Fallback to RLS-guarded direct update if the RPC has not been deployed yet.
    const { data: updated, error: updateError } = await client
      .from('therapist_profiles')
      .update({
        verification_status: status,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', therapistUserId)
      .select(THERAPIST_PROFILE_COLUMNS)
      .single()

    if (updateError) {
      throw new Error(
        updateError.message ||
          'Therapist verification RPC failed and direct update was rejected.'
      )
    }

    return updated
  },
}
