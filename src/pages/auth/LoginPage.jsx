import { useCallback, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { InputField } from '../../components/ui/InputField'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { useAuth } from '../../context/AuthContext'
import { ROLE_HOME_ROUTES, ROUTES } from '../../lib/constants'
import { profileService } from '../../services/profileService'
import {
  formatAuthError,
  isValidEmail,
  parseAuthUrlFeedback,
  validatePassword,
} from './authUtils'
import { useRedirectAuthenticatedUser } from './useRedirectAuthenticatedUser'

function resolvePostLoginRoute(role, fromLocation) {
  const roleHome = ROLE_HOME_ROUTES[role] || ROUTES.PATIENT_DASHBOARD
  const fromPathname =
    typeof fromLocation === 'string' ? fromLocation : fromLocation?.pathname
  const fromSearch =
    typeof fromLocation === 'object' && typeof fromLocation?.search === 'string'
      ? fromLocation.search
      : ''
  const fromHash =
    typeof fromLocation === 'object' && typeof fromLocation?.hash === 'string'
      ? fromLocation.hash
      : ''

  if (
    typeof fromPathname === 'string' &&
    (fromPathname === roleHome || fromPathname.startsWith(`${roleHome}/`)) &&
    fromPathname !== ROUTES.LOGIN
  ) {
    return `${fromPathname}${fromSearch}${fromHash}`
  }
  return roleHome
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const {
    user,
    role,
    profileLoading,
    profileError,
    isConfigured,
    signIn,
    signOut,
    resendConfirmationEmail,
    refreshProfile,
  } = useAuth()

  const [form, setForm] = useState({
    email: '',
    password: '',
  })
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [emailNeedsConfirmation, setEmailNeedsConfirmation] = useState(false)
  const [resendingConfirmation, setResendingConfirmation] = useState(false)
  const [resendNotice, setResendNotice] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const urlFeedback = useMemo(() => parseAuthUrlFeedback(location), [location])
  const signupConfirmedNotice =
    urlFeedback.type === 'signup' && !urlFeedback.errorMessage
      ? 'Email address confirmed. Redirecting you to your workspace...'
      : ''

  const resolveLoginDestination = useCallback(
    (resolvedRole) => resolvePostLoginRoute(resolvedRole, location.state?.from),
    [location.state]
  )

  useRedirectAuthenticatedUser({
    disabled: submitting || Boolean(urlFeedback.errorMessage),
    resolveRoute: resolveLoginDestination,
  })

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
      if (resendNotice) setResendNotice('')
      if (field === 'email' && emailNeedsConfirmation) {
        setEmailNeedsConfirmation(false)
      }
    }
  }

  function validate() {
    const nextErrors = {}
    const trimmedEmail = form.email.trim()

    if (!trimmedEmail) {
      nextErrors.email = 'Email address is required.'
    } else if (!isValidEmail(trimmedEmail)) {
      nextErrors.email = 'Enter a valid email address.'
    }

    const passwordError = validatePassword(form.password, {
      minLength: 6,
      requiredMessage: 'Password is required.',
    })
    if (passwordError) {
      nextErrors.password = passwordError
    }

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitError('')
    setResendNotice('')
    setEmailNeedsConfirmation(false)

    if (!validate()) return

    if (!isConfigured) {
      setSubmitError(
        'Supabase authentication is not connected yet. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to enable sign-in.'
      )
      return
    }

    setSubmitting(true)
    try {
      const data = await signIn({
        email: form.email.trim(),
        password: form.password,
      })

      const userId = data?.user?.id
      if (!data?.session || !userId) {
        throw new Error('Authentication succeeded, but an active user session was not established.')
      }

      let authoritativeProfile = await profileService.getMyProfile(userId)
      if (!authoritativeProfile) {
        authoritativeProfile = await refreshProfile(userId)
      }

      if (!authoritativeProfile?.role) {
        throw new Error(
          'Your account signed in, but your profile record is not ready yet. Please try again or contact support.'
        )
      }

      const targetRoute = resolvePostLoginRoute(
        authoritativeProfile.role,
        location.state?.from
      )
      navigate(targetRoute, { replace: true })
    } catch (err) {
      if (/email not confirmed/i.test(err?.message || '')) {
        setEmailNeedsConfirmation(true)
      }
      setSubmitError(formatAuthError(err, 'Unable to sign in. Please verify your credentials.'))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleResendConfirmation() {
    setResendNotice('')
    const trimmedEmail = form.email.trim()

    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      setErrors((prev) => ({
        ...prev,
        email: 'Enter your registered email address to resend the confirmation link.',
      }))
      return
    }

    if (!isConfigured) {
      setSubmitError(
        'Supabase authentication is not connected yet. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to resend confirmation emails.'
      )
      return
    }

    setResendingConfirmation(true)
    setSubmitError('')
    try {
      await resendConfirmationEmail(trimmedEmail)
      setResendNotice(
        `If an unconfirmed account exists for ${trimmedEmail}, a new verification link has been sent. Please check your inbox.`
      )
    } catch (err) {
      setSubmitError(
        formatAuthError(err, 'Unable to resend confirmation email right now. Please try again.')
      )
    } finally {
      setResendingConfirmation(false)
    }
  }

  const urlIndicatesConfirmationIssue = Boolean(
    urlFeedback.errorMessage &&
      (urlFeedback.errorCode === 'otp_expired' ||
        /expired|invalid|confirm/i.test(urlFeedback.errorMessage))
  )
  const showResendConfirmation = emailNeedsConfirmation || urlIndicatesConfirmationIssue
  const displayedError = submitError || urlFeedback.errorMessage || (!role && user ? profileError : '')

  return (
    <div className="space-y-6">
      <div>
        <Badge tone="blue">Account Access</Badge>
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900">
          Sign in to RehabCare
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Enter your credentials to open your Patient, Therapist, or Admin workspace.
        </p>
      </div>

      {!isConfigured && (
        <IntegrationBanner
          mode="supabase"
          title="Supabase Connection Pending"
          description="Authentication is wired for Supabase, but .env variables (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY) are not configured yet."
        />
      )}

      {signupConfirmedNotice && !displayedError && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-3 text-xs text-teal-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
          <span>{signupConfirmedNotice}</span>
        </div>
      )}

      {resendNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-3 text-xs text-teal-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
          <span>{resendNotice}</span>
        </div>
      )}

      {displayedError && (
        <div
          role="alert"
          className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{displayedError}</span>
          </div>
          {showResendConfirmation && (
            <div className="pl-6">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleResendConfirmation}
                disabled={resendingConfirmation}
              >
                {resendingConfirmation ? 'Sending Verification Link...' : 'Resend Confirmation Email'}
              </Button>
            </div>
          )}
          {user && !role && !profileLoading && (
            <div className="flex flex-wrap gap-2 pl-6">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => refreshProfile(user.id)}
              >
                Retry Profile Load
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => signOut()}
              >
                Sign Out
              </Button>
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <InputField
          id="login-email"
          name="email"
          type="email"
          label="Email Address"
          placeholder="you@example.com"
          autoComplete="email"
          icon={Mail}
          value={form.email}
          onChange={handleChange('email')}
          error={errors.email}
        />

        <div className="space-y-1.5">
          <InputField
            id="login-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            label="Password"
            placeholder="Enter your password"
            autoComplete="current-password"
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
          <div className="flex justify-end">
            <Link
              to={ROUTES.FORGOT_PASSWORD}
              className="text-xs font-medium text-sky-700 hover:text-sky-800 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={submitting}
          className="w-full"
        >
          {submitting ? 'Signing in...' : 'Sign In'}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </Button>
      </form>

      <div className="border-t border-slate-100 pt-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            New to RehabCare?
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Link to={ROUTES.REGISTER_PATIENT}>
              <Button variant="secondary" size="sm" className="w-full">
                Patient Registration
              </Button>
            </Link>
            <Link to={ROUTES.REGISTER_THERAPIST}>
              <Button variant="soft" size="sm" className="w-full">
                Therapist Registration
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
