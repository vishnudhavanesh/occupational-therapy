import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Mail } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { InputField } from '../../components/ui/InputField'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { useAuth } from '../../context/AuthContext'
import { ROUTES } from '../../lib/constants'
import { formatAuthError, isValidEmail } from './authUtils'
import { useRedirectAuthenticatedUser } from './useRedirectAuthenticatedUser'

export function ForgotPasswordPage() {
  const { resetPasswordForEmail, isConfigured } = useAuth()

  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [submitNotice, setSubmitNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useRedirectAuthenticatedUser({ disabled: submitting })

  function handleEmailChange(event) {
    setEmail(event.target.value)
    if (emailError) setEmailError('')
    if (submitError) setSubmitError('')
    if (submitNotice) setSubmitNotice('')
  }

  function validate() {
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setEmailError('Email address is required.')
      return false
    }
    if (!isValidEmail(trimmedEmail)) {
      setEmailError('Enter a valid email address.')
      return false
    }
    setEmailError('')
    return true
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitError('')
    setSubmitNotice('')

    if (!validate()) return

    if (!isConfigured) {
      setSubmitError(
        'Supabase authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to send password reset emails.'
      )
      return
    }

    const trimmedEmail = email.trim()
    setSubmitting(true)
    try {
      await resetPasswordForEmail(trimmedEmail)
      setSubmitNotice(
        `If an account exists for ${trimmedEmail}, a password recovery link has been sent. Check your inbox and follow the link to choose a new password.`
      )
      setEmail('')
    } catch (err) {
      setSubmitError(
        formatAuthError(
          err,
          'Unable to send password recovery email. Please try again.'
        )
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Badge tone="blue">Account Recovery</Badge>
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900">
          Reset your password
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Enter the email address associated with your RehabCare account and we will send you a
          secure recovery link.
        </p>
      </div>

      {!isConfigured && (
        <IntegrationBanner
          mode="supabase"
          title="Supabase Connection Pending"
          description="Password recovery uses Supabase Auth email delivery. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to enable reset emails."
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

      {submitNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-3 text-xs text-teal-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
          <span>{submitNotice}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <InputField
          id="forgot-password-email"
          name="email"
          type="email"
          label="Email Address"
          placeholder="you@example.com"
          autoComplete="email"
          icon={Mail}
          value={email}
          onChange={handleEmailChange}
          error={emailError}
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={submitting}
          className="w-full"
        >
          {submitting ? 'Sending Reset Link...' : 'Send Reset Link'}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </Button>
      </form>

      <div className="border-t border-slate-100 pt-4">
        <Link
          to={ROUTES.LOGIN}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-800 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sign In
        </Link>
      </div>
    </div>
  )
}
