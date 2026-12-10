import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { ROLES } from '../lib/constants'
import { isSupabaseConfigured } from '../lib/supabase'
import { authService } from '../services/authService'
import { profileService } from '../services/profileService'

const AuthContext = createContext(null)

async function fetchRoleSpecificProfile(userId, role) {
  if (role === ROLES.PATIENT) {
    return profileService.getMyPatientProfile(userId)
  }
  if (role === ROLES.THERAPIST) {
    return profileService.getMyTherapistProfile(userId)
  }
  return null
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [roleProfile, setRoleProfile] = useState(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState(null)
  const [isRecoveryMode, setIsRecoveryMode] = useState(false)

  const loadedUserIdRef = useRef(null)
  const requestSeqRef = useRef(0)

  const loadUserProfile = useCallback(async (userId) => {
    const requestId = ++requestSeqRef.current

    if (!isSupabaseConfigured || !userId) {
      loadedUserIdRef.current = null
      setProfile(null)
      setRoleProfile(null)
      setProfileError(null)
      setProfileLoading(false)
      return null
    }

    setProfileLoading(true)
    setProfileError(null)

    try {
      const nextProfile = await profileService.getMyProfile(userId)
      if (requestSeqRef.current !== requestId) return null

      if (!nextProfile) {
        loadedUserIdRef.current = null
        setProfile(null)
        setRoleProfile(null)
        setProfileError(
          'Your user profile record could not be found. Please retry or contact support.'
        )
        return null
      }

      setProfile(nextProfile)
      loadedUserIdRef.current = userId

      try {
        const nextRoleProfile = await fetchRoleSpecificProfile(userId, nextProfile.role)
        if (requestSeqRef.current !== requestId) return nextProfile
        setRoleProfile(nextRoleProfile)
      } catch (roleErr) {
        if (requestSeqRef.current !== requestId) return nextProfile
        setRoleProfile(null)
        setProfileError(
          roleErr?.message || 'Unable to load role-specific clinical profile details.'
        )
      }

      return nextProfile
    } catch (err) {
      if (requestSeqRef.current !== requestId) return null
      loadedUserIdRef.current = null
      setProfile(null)
      setRoleProfile(null)
      setProfileError(err?.message || 'Unable to load your profile record.')
      return null
    } finally {
      if (requestSeqRef.current === requestId) {
        setProfileLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      setProfileLoading(false)
      return undefined
    }

    let active = true

    authService
      .getSession()
      .then((initialSession) => {
        if (!active) return
        setSession(initialSession)
        if (initialSession?.user?.id) {
          setProfileLoading(true)
          setProfileError(null)
        }
      })
      .catch(() => {
        if (!active) return
        setSession(null)
        setProfileLoading(false)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    const {
      data: { subscription },
    } = authService.onAuthStateChange((event, nextSession) => {
      if (!active) return

      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true)
      } else if (event === 'SIGNED_OUT') {
        setIsRecoveryMode(false)
      }

      setSession(nextSession)

      const nextUserId = nextSession?.user?.id ?? null
      if (!nextUserId) {
        requestSeqRef.current += 1
        loadedUserIdRef.current = null
        setProfile(null)
        setRoleProfile(null)
        setProfileError(null)
        setProfileLoading(false)
      } else if (loadedUserIdRef.current !== nextUserId) {
        setProfileLoading(true)
        setProfileError(null)
      }

      setLoading(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const sessionUserId = session?.user?.id ?? null

  useEffect(() => {
    if (!isSupabaseConfigured) return
    if (!sessionUserId) {
      loadedUserIdRef.current = null
      setProfile(null)
      setRoleProfile(null)
      setProfileError(null)
      setProfileLoading(false)
      return
    }
    loadUserProfile(sessionUserId)
  }, [sessionUserId, loadUserProfile])

  const refreshProfile = useCallback(
    async (overrideUserId) => {
      const targetUserId = overrideUserId || sessionUserId
      return loadUserProfile(targetUserId)
    },
    [sessionUserId, loadUserProfile]
  )

  const clearRecoveryMode = useCallback(() => {
    setIsRecoveryMode(false)
  }, [])

  const signOut = useCallback(async () => {
    await authService.signOut()
    requestSeqRef.current += 1
    loadedUserIdRef.current = null
    setSession(null)
    setProfile(null)
    setRoleProfile(null)
    setProfileError(null)
    setProfileLoading(false)
    setIsRecoveryMode(false)
  }, [])

  const updatePassword = useCallback(async (newPassword) => {
    const result = await authService.updatePassword(newPassword)
    setIsRecoveryMode(false)
    return result
  }, [])

  const value = useMemo(() => {
    const user = session?.user ?? null
    // Authoritative role must come strictly from database `profiles`, never user_metadata.
    const role = profile?.role ?? null
    const verificationStatus = roleProfile?.verification_status ?? null

    return {
      session,
      user,
      profile,
      roleProfile,
      role,
      verificationStatus,
      loading,
      profileLoading,
      profileError,
      isRecoveryMode,
      isConfigured: isSupabaseConfigured,
      signIn: authService.signIn,
      signUpPatient: authService.signUpPatient,
      signUpTherapist: authService.signUpTherapist,
      signOut,
      resetPasswordForEmail: authService.resetPasswordForEmail,
      updatePassword,
      refreshProfile,
      clearRecoveryMode,
    }
  }, [
    session,
    profile,
    roleProfile,
    loading,
    profileLoading,
    profileError,
    isRecoveryMode,
    signOut,
    updatePassword,
    refreshProfile,
    clearRecoveryMode,
  ])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
