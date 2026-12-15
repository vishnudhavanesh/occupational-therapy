import { Link, Outlet } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Lock, Stethoscope } from 'lucide-react'
import { BrandLogo } from '../components/ui/BrandLogo'
import { ROUTES } from '../lib/constants'

const TRUST_POINTS = [
  {
    icon: Stethoscope,
    title: 'Therapist-guided care plans',
    description:
      'Daily fine-motor, mobility, and ADL exercises structured by licensed occupational therapists.',
  },
  {
    icon: CheckCircle2,
    title: 'Credential-verified onboarding',
    description:
      'Therapist registrations enter an administrative license review workflow before full clinical access.',
  },
  {
    icon: Lock,
    title: 'Role-scoped clinical workspaces',
    description:
      'Dedicated portals for patients, clinicians, and administrators with clean data boundaries.',
  },
]

export function AuthLayout() {
  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg focus:outline-none"
      >
        Skip to main content
      </a>

      {/* Left Clinical Brand & Trust Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-sky-700 via-sky-600 to-teal-600 p-10 text-white lg:flex lg:w-[44%] xl:w-[42%] xl:p-12">
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-teal-400/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-sky-300/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <Link
            to={ROUTES.HOME}
            className="inline-block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <BrandLogo variant="light" showTagline />
          </Link>

          <div className="mt-12 max-w-md">
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-teal-100 ring-1 ring-white/25">
              Occupational Therapy &amp; Rehabilitation Support
            </span>
            <h1 className="font-display mt-5 text-3xl leading-tight font-bold tracking-tight">
              Continuity of care from clinic sessions to daily home recovery.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-sky-100/95">
              RehabCare brings together structured home exercise programs, ADL milestone
              tracking, and therapist-supervised rehabilitation in one calm workspace.
            </p>
          </div>
        </div>

        <div className="relative z-10 my-8 space-y-5">
          {TRUST_POINTS.map((point) => {
            const Icon = point.icon
            return (
              <div
                key={point.title}
                className="flex items-start gap-3.5 rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur-xs"
              >
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-teal-100">
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <div>
                  <h2 className="font-display text-sm font-semibold text-white">
                    {point.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-sky-100/90">
                    {point.description}
                  </p>
                </div>
              </div>
            )
          })}
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-6 text-xs text-sky-100/85">
          <span>RehabCare Clinical Platform</span>
          <span>Patient &bull; Therapist &bull; Admin</span>
        </div>
      </aside>

      {/* Right Centered Form Panel */}
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200/80 bg-white px-4 py-3.5 sm:px-8 lg:border-b-0 lg:bg-transparent lg:pt-7">
          <div className="lg:hidden">
            <Link
              to={ROUTES.HOME}
              aria-label="RehabCare Home"
              className="inline-block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <BrandLogo />
            </Link>
          </div>

          <Link
            to={ROUTES.HOME}
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 hover:text-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex flex-1 items-center justify-center px-4 py-8 focus:outline-none sm:px-6 lg:px-10"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
            <Outlet />
          </div>
        </main>

        <footer className="px-4 py-5 text-center text-xs text-slate-500">
          Need a different role?{' '}
          <Link to={ROUTES.REGISTER_PATIENT} className="font-medium text-teal-600 hover:underline">
            Patient Sign Up
          </Link>
          {' · '}
          <Link to={ROUTES.REGISTER_THERAPIST} className="font-medium text-sky-600 hover:underline">
            Therapist Onboarding
          </Link>
          {' · '}
          <Link to={ROUTES.LOGIN} className="font-medium text-slate-700 hover:underline">
            Sign In
          </Link>
        </footer>
      </div>
    </div>
  )
}
