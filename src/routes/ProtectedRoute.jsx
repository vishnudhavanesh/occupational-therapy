import { AlertCircle, Loader2, LogOut, RefreshCw } from 'lucide-react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { BrandLogo } from '../components/ui/BrandLogo'
import { Button } from '../components/ui/Button'
import { useAuth } from '../context/AuthContext'
import { ROLE_HOME_ROUTES, ROUTES } from '../lib/constants'

/**
 * Route guard enforcing Supabase authentication & authoritative database RBAC.
 * When Supabase env vars are not configured yet, routes remain accessible for
 * frontend layout verification without hardcoded credentials.
 */
export function ProtectedRoute({ allowedRoles }) {
  const location = useLocation()
  const {
    user,
    profile,
    role,
    loading,
    profileLoading,
    profileError,
    isRecoveryMode,
    isConfigured,
    refreshProfile,
    signOut,
  } = useAuth()

  if (!isConfigured) {
    return <Outlet />
  }

  if (loading || (user && !isRecoveryMode && profileLoading)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-slate-200/80 bg-white px-8 py-7 text-center shadow-sm">
          <BrandLogo />
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
            <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
            <span>Verifying clinical session &amp; permissions...</span>
          </div>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to={ROUTES.LOGIN} state={{ from: location }} replace />
  }

  if (isRecoveryMode) {
    return <Navigate to={ROUTES.RESET_PASSWORD} replace />
  }

  if (user && !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <BrandLogo />
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <AlertCircle className="h-5 w-5" />
            </span>
          </div>

          <h1 className="mt-5 font-display text-lg font-semibold text-slate-900">
            Unable to load your profile record
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Your authentication session is active, but your RehabCare profile could not be
            retrieved. For security, access to protected clinical portals requires an authoritative
            database profile.
          </p>

          {profileError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
            >
              {profileError}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              onClick={() => refreshProfile()}
              disabled={profileLoading}
              className="flex-1"
            >
              <RefreshCw className="h-4 w-4" />
              Retry
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                signOut().catch(() => {})
              }}
              className="flex-1"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (allowedRoles?.length && !allowedRoles.includes(role)) {
    return <Navigate to={ROLE_HOME_ROUTES[role] || ROUTES.HOME} replace />
  }

  return <Outlet />
}
