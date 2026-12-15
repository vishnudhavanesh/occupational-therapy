import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { ROLE_HOME_ROUTES, ROUTES } from '../../lib/constants'

export function useRedirectAuthenticatedUser({
  disabled = false,
  resolveRoute,
} = {}) {
  const navigate = useNavigate()
  const { user, role, loading, profileLoading, isRecoveryMode, isConfigured } = useAuth()

  useEffect(() => {
    if (!isConfigured || loading) return

    if (isRecoveryMode && user) {
      navigate(ROUTES.RESET_PASSWORD, { replace: true })
      return
    }

    if (!disabled && !profileLoading && user && role) {
      const target = resolveRoute
        ? resolveRoute(role)
        : ROLE_HOME_ROUTES[role] || ROUTES.PATIENT_DASHBOARD
      navigate(target, { replace: true })
    }
  }, [
    isConfigured,
    loading,
    profileLoading,
    isRecoveryMode,
    user,
    role,
    disabled,
    resolveRoute,
    navigate,
  ])
}
