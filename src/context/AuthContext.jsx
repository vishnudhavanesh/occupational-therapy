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

const RECOVERY_SESSION_KEY = 'rehabcare_recovery_user_id'
const RECOVERY_RESOLVED_KEY = 'rehabcare_recovery_resolved'

function getStoredRecoveryUserId() {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage.getItem(RECOVERY_SESSION_KEY)
  } catch {
    return null
  }
}

function setStoredRecoveryUserId(userId) {
  if (typeof window === 'undefined' || !userId) return
  try {
    window.sessionStorage.setItem(RECOVERY_SESSION_KEY, userId)
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

function clearStoredRecoveryUserId() {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(RECOVERY_SESSION_KEY)
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

function getResolvedRecoveryMarker(userId) {
  if (typeof window === 'undefined' || !userId) return null
  try {
    const raw = window.localStorage.getItem(RECOVERY_RESOLVED_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed?.userId === userId ? parsed?.claimTs ?? null : null
  } catch {
    return null
  }
}

function setResolvedRecoveryMarker(userId, claimTs) {
  if (typeof window === 'undefined' || !userId || !claimTs) return
  try {
    window.localStorage.setItem(
      RECOVERY_RESOLVED_KEY,
      JSON.stringify({ userId, claimTs })
    )
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

function clearResolvedRecoveryMarker() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(RECOVERY_RESOLVED_KEY)
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

function decodeJwtPayload(token) {
  if (typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    return JSON.parse(atob(padded))
  } catch {
    return null
  }
}

function getRecoveryClaimTimestamp(session) {
  const payload = decodeJwtPayload(session?.access_token)
  if (!payload || !Array.isArray(payload.amr)) return null
  const hasPasswordMethod = payload.amr.some((entry) => entry?.method === 'password')
  if (hasPasswordMethod) return null
  const recoveryEntry = payload.amr.find((entry) => entry?.method === 'recovery')
  if (!recoveryEntry) return null
  return String(recoveryEntry.timestamp ?? payload.iat ?? 'active')
}

function detectRecoveryFromSession(session) {
  const userId = session?.user?.id ?? null
  if (!userId) return false
  if (getStoredRecoveryUserId() === userId) return true
  const claimTs = getRecoveryClaimTimestamp(session)
  if (!claimTs) return false
  if (getResolvedRecoveryMarker(userId) === claimTs) return false
  setStoredRecoveryUserId(userId)
  return true
}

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
  const sessionRef = useRef(null)
  const isRecoveryModeRef = useRef(false)
  sessionRef.current = session
  isRecoveryModeRef.current = isRecoveryMode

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
        if (detectRecoveryFromSession(initialSession)) {
          setIsRecoveryMode(true)
        }
        if (initialSession?.user?.id) {
          setProfileLoading(true)
          setProfileError(null)
        } else {
          setProfileLoading(false)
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
        const recoveryUserId = nextSession?.user?.id ?? null
        clearResolvedRecoveryMarker()
        if (recoveryUserId) {
          setStoredRecoveryUserId(recoveryUserId)
        }
        setIsRecoveryMode(true)
      } else if (event === 'SIGNED_OUT') {
        clearStoredRecoveryUserId()
        clearResolvedRecoveryMarker()
        setIsRecoveryMode(false)
      } else if (detectRecoveryFromSession(nextSession)) {
        setIsRecoveryMode(true)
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
    const activeSession = sessionRef.current
    const userId = activeSession?.user?.id ?? null
    const claimTs = getRecoveryClaimTimestamp(activeSession)
    clearStoredRecoveryUserId()
    if (userId && claimTs) {
      setResolvedRecoveryMarker(userId, claimTs)
    }
    setIsRecoveryMode(false)
  }, [])

  const signIn = useCallback(async (credentials) => {
    const data = await authService.signIn(credentials)
    clearStoredRecoveryUserId()
    clearResolvedRecoveryMarker()
    setIsRecoveryMode(false)
    return data
  }, [])

  const signOut = useCallback(async () => {
    try {
      await authService.signOut()
    } catch {
      // Always clear local auth state even if remote sign-out fails.
    } finally {
      requestSeqRef.current += 1
      loadedUserIdRef.current = null
      clearStoredRecoveryUserId()
      clearResolvedRecoveryMarker()
      setSession(null)
      setProfile(null)
      setRoleProfile(null)
      setProfileError(null)
      setProfileLoading(false)
      setIsRecoveryMode(false)
    }
  }, [])

  const updatePassword = useCallback(async (newPassword) => {
    const activeSession = sessionRef.current
    const userId = activeSession?.user?.id ?? null
    const claimTs = getRecoveryClaimTimestamp(activeSession)
    const wasInRecovery = isRecoveryModeRef.current

    clearStoredRecoveryUserId()
    if (userId && claimTs) {
      setResolvedRecoveryMarker(userId, claimTs)
    }

    try {
      const result = await authService.updatePassword(newPassword)
      const updatedUserId = result?.user?.id ?? userId
      if (updatedUserId && claimTs) {
        setResolvedRecoveryMarker(updatedUserId, claimTs)
      }
      setIsRecoveryMode(false)
      return result
    } catch (err) {
      if (wasInRecovery && userId) {
        setStoredRecoveryUserId(userId)
        clearResolvedRecoveryMarker()
      }
      throw err
    }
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
      signIn,
      signUpPatient: authService.signUpPatient,
      signUpTherapist: authService.signUpTherapist,
      signOut,
      resetPasswordForEmail: authService.resetPasswordForEmail,
      resendConfirmationEmail: authService.resendConfirmationEmail,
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
    signIn,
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
