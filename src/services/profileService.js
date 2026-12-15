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
const VALID_ROLES = new Set(Object.values(ROLES))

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
    if (!userId) throw new Error('User ID is required.')
    const client = requireSupabase()
    const payload = {}

    const fullName = updates.full_name ?? updates.fullName
    if (fullName !== undefined) {
      const trimmedName = String(fullName ?? '').trim()
      if (!trimmedName) {
        throw new Error('Full name cannot be empty.')
      }
      payload.full_name = trimmedName
    }

    if (updates.phone !== undefined) {
      payload.phone = updates.phone ? String(updates.phone).trim() || null : null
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

  async updateMyTherapistProfile(userId, updates = {}) {
    if (!userId) throw new Error('User ID is required.')
    const client = requireSupabase()

    const payload = {}
    if (updates.qualification !== undefined) {
      const qualification = String(updates.qualification ?? '').trim()
      if (!qualification) {
        throw new Error('Clinical qualification is required.')
      }
      payload.qualification = qualification
    }

    if (updates.specialization !== undefined) {
      const specialization = String(updates.specialization ?? '').trim()
      if (!specialization) {
        throw new Error('Clinical specialization is required.')
      }
      payload.specialization = specialization
    }

    const rawExp = updates.experience_years ?? updates.experienceYears
    if (rawExp !== undefined) {
      const expStr = String(rawExp ?? '').trim()
      if (!/^\d+$/.test(expStr)) {
        throw new Error('Experience years must be a whole number between 0 and 70.')
      }
      const years = Number(expStr)
      if (!Number.isInteger(years) || years < 0 || years > 70) {
        throw new Error('Experience years must be between 0 and 70.')
      }
      payload.experience_years = years
    }

    const licenseNumber = updates.license_number ?? updates.licenseNumber
    if (licenseNumber !== undefined) {
      const trimmedLicense = String(licenseNumber ?? '').trim()
      if (!trimmedLicense) {
        throw new Error('License number is required.')
      }
      payload.license_number = trimmedLicense
    }

    const licensingState = updates.licensing_state ?? updates.licensingState
    if (licensingState !== undefined) {
      payload.licensing_state = String(licensingState ?? '').trim()
    }

    const clinicName = updates.clinic_name ?? updates.clinicName
    if (clinicName !== undefined) {
      payload.clinic_name = String(clinicName ?? '').trim()
    }

    if (Object.keys(payload).length === 0) {
      return this.getMyTherapistProfile(userId)
    }

    payload.updated_at = new Date().toISOString()

    const { data, error } = await client
      .from('therapist_profiles')
      .update(payload)
      .eq('user_id', userId)
      .select(THERAPIST_PROFILE_COLUMNS)
      .maybeSingle()

    if (error) throw error
    if (!data) {
      throw new Error('Therapist profile record not found.')
    }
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
    if (!notificationId) throw new Error('Notification ID is required.')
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

  async markAllNotificationsAsRead(userId) {
    if (!userId) throw new Error('User ID is required.')
    const client = requireSupabase()
    const { data, error } = await client
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false)
      .select(NOTIFICATION_COLUMNS)

    if (error) throw error
    return data ?? []
  },

  async deleteNotification(notificationId, userId = null) {
    if (!notificationId) throw new Error('Notification ID is required.')
    const client = requireSupabase()
    let query = client.from('notifications').delete().eq('id', notificationId)
    if (userId) {
      query = query.eq('user_id', userId)
    }
    const { data, error } = await query.select('id').maybeSingle()

    if (error) throw error
    return data ?? { id: notificationId }
  },

  async deleteReadNotifications(userId) {
    if (!userId) throw new Error('User ID is required.')
    const client = requireSupabase()
    const { data, error } = await client
      .from('notifications')
      .delete()
      .eq('user_id', userId)
      .eq('is_read', true)
      .select('id')

    if (error) throw error
    return data ?? []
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
    const activeTherapistProfiles = therapistProfiles.filter((therapist) => {
      const baseProfile = profileById.get(therapist.user_id)
      return !baseProfile || baseProfile.role === ROLES.THERAPIST
    })
    const therapists = activeTherapistProfiles.map((therapist) => {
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
      therapistProfiles: activeTherapistProfiles,
      therapists,
      appointments,
      appointmentCount,
      counts: {
        totalUsers: profiles.length,
        patients: profiles.filter((item) => item.role === ROLES.PATIENT).length,
        therapists: profiles.filter((item) => item.role === ROLES.THERAPIST).length,
        admins: profiles.filter((item) => item.role === ROLES.ADMIN).length,
        pendingVerifications: activeTherapistProfiles.filter(
          (item) => item.verification_status === VERIFICATION_STATUS.PENDING
        ).length,
        verifiedTherapists: activeTherapistProfiles.filter(
          (item) => item.verification_status === VERIFICATION_STATUS.VERIFIED
        ).length,
        needsInfoTherapists: activeTherapistProfiles.filter(
          (item) => item.verification_status === VERIFICATION_STATUS.NEEDS_INFO
        ).length,
        rejectedTherapists: activeTherapistProfiles.filter(
          (item) => item.verification_status === VERIFICATION_STATUS.REJECTED
        ).length,
        appointments: appointmentCount,
      },
    }
  },

  async setUserRole({ targetUserId, nextRole, currentUserId } = {}) {
    if (!targetUserId) {
      throw new Error('Target user ID is required.')
    }

    const normalizedRole = typeof nextRole === 'string' ? nextRole.trim().toLowerCase() : ''
    if (!VALID_ROLES.has(normalizedRole)) {
      throw new Error(`Invalid user role: ${nextRole}`)
    }

    const client = requireSupabase()
    let actingUserId = currentUserId || null
    if (!actingUserId) {
      const { data: authData } = await client.auth.getUser()
      actingUserId = authData?.user?.id ?? null
    }

    if (actingUserId && targetUserId === actingUserId && normalizedRole !== ROLES.ADMIN) {
      throw new Error('Administrators cannot demote their own account.')
    }

    const { data, error } = await client.rpc('admin_set_user_role', {
      target_user_id: targetUserId,
      next_role: normalizedRole,
    })

    if (!error) {
      return data ?? { id: targetUserId, role: normalizedRole }
    }

    const isMissingRpc =
      error.code === 'PGRST202' ||
      error.code === '42883' ||
      /admin_set_user_role/i.test(error.message || '')

    if (isMissingRpc) {
      throw new Error(
        'Role management requires the admin_set_user_role RPC from migration 003_phase3_security_hardening.sql.'
      )
    }

    throw new Error(error.message || 'Unable to update user role.')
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
      .maybeSingle()

    if (updateError) {
      throw new Error(
        updateError.message ||
          'Therapist verification RPC failed and direct update was rejected.'
      )
    }

    if (!updated) {
      throw new Error('Therapist profile not found for the selected user.')
    }

    return updated
  },
}
