import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { InputField } from '../../components/ui/InputField'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { useAuth } from '../../context/AuthContext'
import { ROUTES, THERAPIST_SPECIALTIES } from '../../lib/constants'
import {
  formatAuthError,
  isValidEmail,
  isValidPhone,
  validateExperienceYears,
  validatePassword,
} from './authUtils'
import { useRedirectAuthenticatedUser } from './useRedirectAuthenticatedUser'

const INITIAL_FORM = {
  fullName: '',
  email: '',
  phone: '',
  qualification: '',
  licenseNumber: '',
  licensingState: '',
  specialization: '',
  experienceYears: '',
  clinicName: '',
  password: '',
  confirmPassword: '',
}

export function TherapistRegisterPage() {
  const navigate = useNavigate()
  const { signUpTherapist, isConfigured } = useAuth()

  const [form, setForm] = useState(INITIAL_FORM)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitNotice, setSubmitNotice] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useRedirectAuthenticatedUser({ disabled: submitting })

  const specialtyOptions = [
    { value: '', label: 'Select clinical OT specialty' },
    ...THERAPIST_SPECIALTIES.map((item) => ({ value: item, label: item })),
  ]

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
      if (submitNotice) setSubmitNotice('')
    }
  }

  function validate() {
    const nextErrors = {}

    if (!form.fullName.trim() || form.fullName.trim().length < 2) {
      nextErrors.fullName = 'Please enter your full legal or clinical name.'
    }

    if (!form.email.trim()) {
      nextErrors.email = 'Work email address is required.'
    } else if (!isValidEmail(form.email)) {
      nextErrors.email = 'Enter a valid work email address.'
    }

    if (!form.phone.trim()) {
      nextErrors.phone = 'Contact phone number is required.'
    } else if (!isValidPhone(form.phone)) {
      nextErrors.phone = 'Enter a valid phone number (7–15 digits).'
    }

    if (!form.qualification.trim() || form.qualification.trim().length < 2) {
      nextErrors.qualification = 'Enter your clinical qualification (e.g., MOT, OTR/L, CHT).'
    }

    if (!form.licenseNumber.trim() || form.licenseNumber.trim().length < 4) {
      nextErrors.licenseNumber = 'Enter a valid OT license number.'
    }

    if (!form.licensingState.trim() || form.licensingState.trim().length < 2) {
      nextErrors.licensingState = 'Licensing state or region is required.'
    }

    if (!form.specialization) {
      nextErrors.specialization = 'Please select your primary clinical specialty.'
    }

    const experienceError = validateExperienceYears(form.experienceYears)
    if (experienceError) {
      nextErrors.experienceYears = experienceError
    }

    if (!form.clinicName.trim()) {
      nextErrors.clinicName = 'Clinic or practice name is required.'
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
        'Therapist application validated successfully. Supabase is not configured in .env yet, so no credential request or account was written to a database.'
      )
      return
    }

    setSubmitting(true)
    try {
      const data = await signUpTherapist({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        qualification: form.qualification.trim(),
        licenseNumber: form.licenseNumber.trim(),
        licensingState: form.licensingState.trim(),
        specialization: form.specialization,
        experienceYears: Number.parseInt(form.experienceYears.trim(), 10),
        clinicName: form.clinicName.trim(),
        password: form.password,
      })

      if (data?.session) {
        navigate(ROUTES.THERAPIST_DASHBOARD, { replace: true })
        return
      }

      const isObfuscatedExisting =
        Array.isArray(data?.user?.identities) && data.user.identities.length === 0
      setSubmitNotice(
        isObfuscatedExisting
          ? 'If this work email is not already registered and confirmed, a confirmation link has been sent to your inbox. You can also sign in or reset your password if you already have an account.'
          : 'Therapist registration submitted with verification_status: pending. Confirm your email if prompted, then sign in while an Admin reviews and approves your OT license.'
      )
      setForm(INITIAL_FORM)
    } catch (err) {
      setSubmitError(
        formatAuthError(err, 'Unable to submit therapist registration. Please try again.')
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Badge tone="blue">Clinician Onboarding</Badge>
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900">
          Therapist account registration
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Register your occupational therapy practice profile to manage patient care plans and
          session workflows.
        </p>
      </div>

      {/* Admin Credential Verification Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/75 px-4 py-3.5 text-xs text-amber-950">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div>
          <p className="font-semibold">Admin Credential Verification Required</p>
          <p className="mt-0.5 leading-relaxed text-amber-900/90">
            All therapist accounts start with{' '}
            <span className="font-semibold">verification status: pending</span> after sign-up. A
            platform Administrator must verify your qualification and OT license before patient
            caseload access is enabled.
          </p>
        </div>
      </div>

      {!isConfigured && (
        <IntegrationBanner
          mode="supabase"
          title="Supabase Registration Contract Ready"
          description="This form maps to authService.signUpTherapist() with default verification_status: 'pending' awaiting Admin approval. Configure .env Supabase keys to enable live submissions."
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
          className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-3 text-xs text-sky-950"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
          <span>{submitNotice}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <InputField
          id="therapist-full-name"
          name="fullName"
          label="Full Name"
          placeholder="Dr. Maya Lin"
          autoComplete="name"
          icon={User}
          value={form.fullName}
          onChange={handleChange('fullName')}
          error={errors.fullName}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            id="therapist-email"
            name="email"
            type="email"
            label="Work Email"
            placeholder="clinician@clinic.org"
            autoComplete="email"
            icon={Mail}
            value={form.email}
            onChange={handleChange('email')}
            error={errors.email}
          />
          <InputField
            id="therapist-phone"
            name="phone"
            type="tel"
            label="Phone Number"
            placeholder="(555) 310-4420"
            autoComplete="tel"
            icon={Phone}
            value={form.phone}
            onChange={handleChange('phone')}
            error={errors.phone}
          />
        </div>

        <InputField
          id="therapist-qualification"
          name="qualification"
          label="Qualification"
          placeholder="MOT, OTR/L, CHT"
          icon={GraduationCap}
          value={form.qualification}
          onChange={handleChange('qualification')}
          error={errors.qualification}
          helper="Include degree and clinical credentials reviewed during Admin verification."
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            id="therapist-license-number"
            name="licenseNumber"
            label="OT License Number"
            placeholder="OT-482910"
            icon={Award}
            value={form.licenseNumber}
            onChange={handleChange('licenseNumber')}
            error={errors.licenseNumber}
          />
          <InputField
            id="therapist-licensing-state"
            name="licensingState"
            label="Licensing State / Region"
            placeholder="California (CA)"
            icon={MapPin}
            value={form.licensingState}
            onChange={handleChange('licensingState')}
            error={errors.licensingState}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            id="therapist-specialization"
            name="specialization"
            as="select"
            label="Clinical Specialization"
            options={specialtyOptions}
            value={form.specialization}
            onChange={handleChange('specialization')}
            error={errors.specialization}
          />
          <InputField
            id="therapist-experience"
            name="experienceYears"
            type="number"
            min="0"
            max="70"
            step="1"
            inputMode="numeric"
            label="Years of Experience"
            placeholder="6"
            icon={Briefcase}
            value={form.experienceYears}
            onChange={handleChange('experienceYears')}
            error={errors.experienceYears}
          />
        </div>

        <InputField
          id="therapist-clinic"
          name="clinicName"
          label="Clinic / Practice Name"
          placeholder="Harborview Hand & Neuro Rehab"
          icon={Building2}
          value={form.clinicName}
          onChange={handleChange('clinicName')}
          error={errors.clinicName}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            id="therapist-password"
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
            id="therapist-confirm-password"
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

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={submitting}
          className="w-full"
        >
          {submitting ? 'Submitting Application...' : 'Submit Therapist Registration'}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
        <span>
          Already verified?{' '}
          <Link to={ROUTES.LOGIN} className="font-semibold text-sky-700 hover:underline">
            Sign in
          </Link>
        </span>
        <Link to={ROUTES.REGISTER_PATIENT} className="font-semibold text-teal-700 hover:underline">
          Register as a Patient instead
        </Link>
      </div>
    </div>
  )
}
