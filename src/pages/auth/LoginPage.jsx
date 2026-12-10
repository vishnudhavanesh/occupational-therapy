import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { InputField } from '../../components/ui/InputField'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { useAuth } from '../../context/AuthContext'
import { ROLE_HOME_ROUTES, ROUTES } from '../../lib/constants'
import { profileService } from '../../services/profileService'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function formatSignInError(err) {
  const message = err?.message || ''
  if (/invalid login credentials/i.test(message)) {
    return 'Invalid email or password. Please check your credentials and try again.'
  }
  if (/email not confirmed/i.test(message)) {
    return 'Your email address is not confirmed yet. Please check your inbox for the verification link.'
  }
  if (/too many requests|rate limit/i.test(message)) {
    return 'Too many sign-in attempts. Please wait a moment and try again.'
  }
  return message || 'Unable to sign in. Please verify your credentials.'
}

function resolvePostLoginRoute(role, fromPathname) {
  const roleHome = ROLE_HOME_ROUTES[role] || ROUTES.PATIENT_DASHBOARD
  if (
    typeof fromPathname === 'string' &&
    fromPathname.startsWith(roleHome) &&
    fromPathname !== ROUTES.LOGIN
  ) {
    return fromPathname
  }
  return roleHome
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { signIn, refreshProfile, isConfigured } = useAuth()

  const [form, setForm] = useState({
    email: '',
    password: '',
  })
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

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
    const trimmedEmail = form.email.trim()

    if (!trimmedEmail) {
      nextErrors.email = 'Email address is required.'
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.email = 'Enter a valid email address.'
    }

    if (!form.password) {
      nextErrors.password = 'Password is required.'
    } else if (form.password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.'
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
      if (!userId) {
        throw new Error('Authentication succeeded, but user session details were missing.')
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
        location.state?.from?.pathname
      )
      navigate(targetRoute, { replace: true })
    } catch (err) {
      setSubmitError(formatSignInError(err))
    } finally {
      setSubmitting(false)
    }
  }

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
