import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  User,
} from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { InputField } from '../../components/ui/InputField'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { useAuth } from '../../context/AuthContext'
import { REHAB_FOCUS_AREAS, ROUTES } from '../../lib/constants'
import {
  formatAuthError,
  isValidEmail,
  isValidPhone,
  validateDateOfBirth,
  validatePassword,
} from './authUtils'
import { useRedirectAuthenticatedUser } from './useRedirectAuthenticatedUser'

const INITIAL_FORM = {
  fullName: '',
  email: '',
  phone: '',
  dateOfBirth: '',
  rehabFocus: '',
  referringClinic: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  rehabilitationNotes: '',
  password: '',
  confirmPassword: '',
  consentAccepted: false,
}

function buildEmergencyContact(name, phone) {
  const trimmedName = name.trim()
  const trimmedPhone = phone.trim()
  if (trimmedName && trimmedPhone) return `${trimmedName} (${trimmedPhone})`
  return trimmedName || trimmedPhone || ''
}

export function PatientRegisterPage() {
  const navigate = useNavigate()
  const { signUpPatient, isConfigured } = useAuth()

  const [form, setForm] = useState(INITIAL_FORM)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitNotice, setSubmitNotice] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useRedirectAuthenticatedUser({ disabled: submitting })

  const focusOptions = [
    { value: '', label: 'Select primary rehabilitation focus' },
    ...REHAB_FOCUS_AREAS.map((area) => ({ value: area, label: area })),
  ]

  function handleChange(field) {
    return (event) => {
      const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
      setForm((prev) => ({ ...prev, [field]: value }))
      setErrors((prev) => {
        if (!prev[field]) return prev
        const next = { ...prev }
        delete next[field]
        return next
      })
      if (submitError) setSubmitError('')
      if (submitNotice) setSubmitNotice('')
    }
  }

  function validate() {
    const nextErrors = {}

    if (!form.fullName.trim() || form.fullName.trim().length < 2) {
      nextErrors.fullName = 'Please enter your full name.'
    }

    if (!form.email.trim()) {
      nextErrors.email = 'Email address is required.'
    } else if (!isValidEmail(form.email)) {
      nextErrors.email = 'Enter a valid email address.'
    }

    if (!form.phone.trim()) {
      nextErrors.phone = 'Phone number is required.'
    } else if (!isValidPhone(form.phone)) {
      nextErrors.phone = 'Enter a valid phone number (7–15 digits).'
    }

    const dobError = validateDateOfBirth(form.dateOfBirth)
    if (dobError) {
      nextErrors.dateOfBirth = dobError
    }

    if (!form.rehabFocus) {
      nextErrors.rehabFocus = 'Please select your primary rehabilitation focus.'
    }

    if (
      form.emergencyContactPhone.trim() &&
      !isValidPhone(form.emergencyContactPhone)
    ) {
      nextErrors.emergencyContactPhone =
        'Enter a valid emergency contact phone number (7–15 digits).'
    }

    const passwordError = validatePassword(form.password, {
      minLength: 8,
      requiredMessage: 'Password is required.',
    })
    if (passwordError) {
      nextErrors.password = passwordError
    }

    if (!form.confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your password.'
    } else if (form.confirmPassword !== form.password) {
      nextErrors.confirmPassword = 'Passwords do not match.'
    }

    if (!form.consentAccepted) {
      nextErrors.consentAccepted =
        'You must accept the care privacy terms and registration consent to continue.'
    }

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitError('')
    setSubmitNotice('')

    if (!validate()) return

    if (!isConfigured) {
      setSubmitNotice(
        'Form details validated successfully. Supabase is not configured in .env yet, so no account was created or written to a database.'
      )
      return
    }

    const emergencyContact = buildEmergencyContact(
      form.emergencyContactName,
      form.emergencyContactPhone
    )

    setSubmitting(true)
    try {
      const data = await signUpPatient({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        dateOfBirth: form.dateOfBirth,
        rehabFocus: form.rehabFocus,
        referringClinic: form.referringClinic.trim(),
        emergencyContact,
        emergencyContactName: form.emergencyContactName.trim(),
        emergencyContactPhone: form.emergencyContactPhone.trim(),
        rehabilitationNotes: form.rehabilitationNotes.trim(),
        password: form.password,
      })

      if (data?.session) {
        navigate(ROUTES.PATIENT_DASHBOARD, { replace: true })
        return
      }

      const isObfuscatedExisting =
        Array.isArray(data?.user?.identities) && data.user.identities.length === 0
      setSubmitNotice(
        isObfuscatedExisting
          ? 'If this email address is not already registered and confirmed, a confirmation link has been sent to your inbox. You can also sign in or reset your password if you already have an account.'
          : 'Patient account created. Please check your inbox to confirm your email address, then sign in to access your patient portal.'
      )
      setForm(INITIAL_FORM)
    } catch (err) {
      setSubmitError(
        formatAuthError(err, 'Unable to complete patient registration. Please try again.')
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Badge tone="teal">Patient Onboarding</Badge>
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900">
          Create your patient account
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Access your occupational therapy home exercise program, session schedule, and ADL
          milestones.
        </p>
      </div>

      {!isConfigured && (
        <IntegrationBanner
          mode="supabase"
          title="Supabase Registration Contract Ready"
          description="This form maps directly to authService.signUpPatient(). Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to enable live account creation."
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
          id="patient-full-name"
          name="fullName"
          label="Full Name"
          placeholder="Jordan Alvarez"
          autoComplete="name"
          icon={User}
          value={form.fullName}
          onChange={handleChange('fullName')}
          error={errors.fullName}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            id="patient-email"
            name="email"
            type="email"
            label="Email Address"
            placeholder="patient@example.com"
            autoComplete="email"
            icon={Mail}
            value={form.email}
            onChange={handleChange('email')}
            error={errors.email}
          />
          <InputField
            id="patient-phone"
            name="phone"
            type="tel"
            label="Phone Number"
            placeholder="(555) 234-5678"
            autoComplete="tel"
            icon={Phone}
            value={form.phone}
            onChange={handleChange('phone')}
            error={errors.phone}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            id="patient-dob"
            name="dateOfBirth"
            type="date"
            label="Date of Birth"
            icon={Calendar}
            value={form.dateOfBirth}
            onChange={handleChange('dateOfBirth')}
            error={errors.dateOfBirth}
          />
          <InputField
            id="patient-rehab-focus"
            name="rehabFocus"
            as="select"
            label="Primary Rehabilitation Focus"
            options={focusOptions}
            value={form.rehabFocus}
            onChange={handleChange('rehabFocus')}
            error={errors.rehabFocus}
          />
        </div>

        <InputField
          id="patient-referring-clinic"
          name="referringClinic"
          label="Referring Clinic (Optional)"
          placeholder="Bayview Outpatient Rehabilitation"
          icon={Building2}
          value={form.referringClinic}
          onChange={handleChange('referringClinic')}
          helper="Include your clinic name if an occupational therapist referred you."
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            id="patient-emergency-name"
            name="emergencyContactName"
            label="Emergency Contact Name (Optional)"
            placeholder="Contact full name"
            icon={User}
            value={form.emergencyContactName}
            onChange={handleChange('emergencyContactName')}
          />
          <InputField
            id="patient-emergency-phone"
            name="emergencyContactPhone"
            type="tel"
            label="Emergency Contact Phone (Optional)"
            placeholder="(555) 987-6543"
            icon={Phone}
            value={form.emergencyContactPhone}
            onChange={handleChange('emergencyContactPhone')}
            error={errors.emergencyContactPhone}
          />
        </div>

        <InputField
          id="patient-rehab-notes"
          name="rehabilitationNotes"
          as="textarea"
          label="Rehabilitation Notes (Optional)"
          placeholder="Share current mobility goals, post-surgery precautions, or daily activities you want to improve..."
          value={form.rehabilitationNotes}
          onChange={handleChange('rehabilitationNotes')}
          helper="Saved to your patient profile so your care team has context ahead of your first session."
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            id="patient-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            label="Password"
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
            id="patient-confirm-password"
            name="confirmPassword"
            type={showConfirmPassword ? 'text' : 'password'}
            label="Confirm Password"
            placeholder="Re-enter password"
            autoComplete="new-password"
            icon={Lock}
            value={form.confirmPassword}
            onChange={handleChange('confirmPassword')}
            error={errors.confirmPassword}
            rightSlot={
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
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
        </div>

        <div>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={form.consentAccepted}
              onChange={handleChange('consentAccepted')}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            <span>
              I acknowledge the RehabCare patient privacy notice and consent to sharing my
              rehabilitation progress with my assigned occupational therapy care team.
            </span>
          </label>
          {errors.consentAccepted && (
            <p className="mt-1 text-xs font-medium text-rose-600">{errors.consentAccepted}</p>
          )}
        </div>

        <Button
          type="submit"
          variant="teal"
          size="lg"
          disabled={submitting}
          className="w-full"
        >
          {submitting ? 'Creating Patient Account...' : 'Create Patient Account'}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
        <span>
          Already registered?{' '}
          <Link to={ROUTES.LOGIN} className="font-semibold text-sky-700 hover:underline">
            Sign in
          </Link>
        </span>
        <Link to={ROUTES.REGISTER_THERAPIST} className="font-semibold text-teal-700 hover:underline">
          Register as a Therapist instead
        </Link>
      </div>
    </div>
  )
}
