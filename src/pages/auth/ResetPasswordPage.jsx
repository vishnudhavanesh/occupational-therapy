import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
} from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { InputField } from '../../components/ui/InputField'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { useAuth } from '../../context/AuthContext'
import { ROLE_HOME_ROUTES, ROUTES } from '../../lib/constants'
import { formatAuthError, parseAuthUrlFeedback, validatePassword } from './authUtils'

export function ResetPasswordPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const {
    session,
    user,
    role,
    loading,
    isRecoveryMode,
    isConfigured,
    updatePassword,
    signOut,
  } = useAuth()

  const [form, setForm] = useState({
    password: '',
    confirmPassword: '',
  })
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [updated, setUpdated] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  const urlRecoveryError = useMemo(
    () => parseAuthUrlFeedback(location).errorMessage,
    [location]
  )
  const hasActiveSession = Boolean(session?.user || user)
  const dashboardRoute = role ? ROLE_HOME_ROUTES[role] || ROUTES.LOGIN : ROUTES.LOGIN

  function handleChange(field) {
    return (event) => {
      const value = event.target.value
      setForm((prev) => ({ ...prev, [field]: value }))
      setErrors((prev) => {
        if (!prev[field]) return prev
        const next = { ...prev }
        delete next[field]
        return next
      })
      if (submitError) setSubmitError('')
    }
  }

  function validate() {
    const nextErrors = {}

    const passwordError = validatePassword(form.password, {
      minLength: 8,
      requiredMessage: 'New password is required.',
    })
    if (passwordError) {
      nextErrors.password = passwordError
    }

    if (!form.confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your new password.'
    } else if (form.confirmPassword !== form.password) {
      nextErrors.confirmPassword = 'Passwords do not match.'
    }

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitError('')

    if (!validate()) return

    if (!isConfigured) {
      setSubmitError(
        'Supabase authentication is not configured yet. Configure .env keys to update passwords.'
      )
      return
    }

    if (!hasActiveSession) {
      setSubmitError(
        'Your recovery session has expired or is missing. Please request a new password reset link.'
      )
      return
    }

    setSubmitting(true)
    try {
      await updatePassword(form.password)
      setUpdated(true)
      setForm({ password: '', confirmPassword: '' })
    } catch (err) {
      setSubmitError(
        formatAuthError(
          err,
          'Unable to update password. Your recovery link may have expired — please request a new one.'
        )
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Badge tone="blue">Password Update</Badge>
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900">
          Set a new password
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Choose a strong password of at least 8 characters for your RehabCare account.
        </p>
      </div>

      {!isConfigured && (
        <IntegrationBanner
          mode="supabase"
          title="Supabase Connection Pending"
          description="Password updates require Supabase Auth. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env."
        />
      )}

      {isConfigured && loading && (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
          <span>Verifying your recovery session...</span>
        </div>
      )}

      {updated ? (
        <div className="space-y-4">
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-xs text-emerald-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">Password updated successfully</p>
              <p className="mt-1 leading-relaxed text-emerald-800">
                Your new password is active. You can continue to your workspace or sign in again.
              </p>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {role && (
              <Link to={dashboardRoute}>
                <Button variant="primary" size="md" className="w-full">
                  Go to Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            )}
            <Link to={ROUTES.LOGIN} className={role ? '' : 'sm:col-span-2'}>
              <Button variant={role ? 'secondary' : 'primary'} size="md" className="w-full">
                Continue to Sign In
              </Button>
            </Link>
          </div>
        </div>
      ) : isConfigured && !loading && (!hasActiveSession || urlRecoveryError) ? (
        <div className="space-y-4">
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-xs text-amber-950"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">Recovery link missing or expired</p>
              <p className="mt-1 leading-relaxed text-amber-900">
                {urlRecoveryError ||
                  'No active password recovery session was detected. Recovery links expire after a short window or single use.'}
              </p>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <Link to={ROUTES.FORGOT_PASSWORD}>
              <Button variant="primary" size="md" className="w-full">
                Request New Reset Link
              </Button>
            </Link>
            <Link to={ROUTES.LOGIN}>
              <Button variant="secondary" size="md" className="w-full">
                Back to Sign In
              </Button>
            </Link>
          </div>
        </div>
      ) : !loading ? (
        <>
          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{submitError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <InputField
              id="reset-new-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              label="New Password"
              placeholder="Minimum 8 characters"
              autoComplete="new-password"
              icon={Lock}
              value={form.password}
              onChange={handleChange('password')}
              error={errors.password}
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
            />

            <InputField
              id="reset-confirm-password"
              name="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              label="Confirm New Password"
              placeholder="Re-enter new password"
              autoComplete="new-password"
              icon={Lock}
              value={form.confirmPassword}
              onChange={handleChange('confirmPassword')}
              error={errors.confirmPassword}
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                  }
                  className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              }
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={submitting}
              className="w-full"
            >
              {submitting ? 'Updating Password...' : 'Update Password'}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>
        </>
      ) : null}

      <div className="border-t border-slate-100 pt-4">
        {isRecoveryMode && hasActiveSession && !updated ? (
          <button
            type="button"
            disabled={signingOut}
            onClick={async () => {
              setSigningOut(true)
              try {
                await signOut()
              } finally {
                setSigningOut(false)
                navigate(ROUTES.LOGIN, { replace: true })
              }
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-800 hover:underline disabled:opacity-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {signingOut ? 'Signing out...' : 'Sign out & return to Sign In'}
          </button>
        ) : (
          <Link
            to={ROUTES.LOGIN}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-800 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
        )}
      </div>
    </div>
  )
}
