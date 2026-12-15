import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  CalendarCheck,
  Camera,
  CheckCircle2,
  ClipboardList,
  Database,
  HeartHandshake,
  Lock,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserCheck,
  Users,
} from 'lucide-react'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardBody } from '../components/ui/Card'
import { ROUTES } from '../lib/constants'

const CAPABILITIES = [
  {
    icon: ClipboardList,
    tone: 'bg-sky-50 text-sky-700 ring-sky-200/70',
    title: 'Structured OT Programs',
    description:
      'Organize upper-extremity, neurological, post-surgical, and sensory rehabilitation plans into clear daily routines and measurable milestones.',
  },
  {
    icon: CalendarCheck,
    tone: 'bg-teal-50 text-teal-700 ring-teal-200/70',
    title: 'Session & ADL Tracking',
    description:
      'Track Activities of Daily Living (ADL), prescribed home exercises, sets and reps, and session attendance across clinic and home care.',
  },
  {
    icon: Users,
    tone: 'bg-sky-50 text-sky-700 ring-sky-200/70',
    title: 'Clinical Care Coordination',
    description:
      'Connect patients, licensed occupational therapists, and clinic administrators in dedicated role-scoped workspaces with clear handoffs.',
  },
  {
    icon: Sparkles,
    tone: 'bg-teal-50 text-teal-700 ring-teal-200/70',
    title: 'Guided Rehab Assistant & Camera Prep',
    description:
      'Context-aware exercise guidance grounded in prescribed routines and precautions, paired with an opt-in local WebRTC camera mirror and MediaPipe ROM architecture.',
    badge: 'Safety-First',
  },
]

const ROLE_WORKFLOWS = [
  {
    role: 'Patient Portal',
    badgeTone: 'teal',
    accentBorder: 'border-t-4 border-t-teal-600',
    icon: HeartHandshake,
    iconStyle: 'bg-teal-50 text-teal-700',
    headline: 'Guided daily recovery & ADL checklists',
    summary:
      'Stay consistent between therapy visits with clear home exercise instructions, session schedules, and milestone progress.',
    highlights: [
      'Interactive daily home exercise checklist',
      'Upcoming OT session details & care team info',
      'Rehabilitation focus & ADL milestone tracking',
    ],
    previewRoute: ROUTES.PATIENT_DASHBOARD,
    previewLabel: 'Open Patient Portal',
    registerRoute: ROUTES.REGISTER_PATIENT,
    registerLabel: 'Register as Patient',
  },
  {
    role: 'Therapist Workspace',
    badgeTone: 'blue',
    accentBorder: 'border-t-4 border-t-sky-600',
    icon: Stethoscope,
    iconStyle: 'bg-sky-50 text-sky-700',
    headline: 'Caseload management & care plan oversight',
    summary:
      'Monitor patient adherence, adjust rehabilitation programs, manage daily appointments, and keep clinical documentation on track.',
    highlights: [
      'Filterable active caseload & adherence view',
      'Structured care plan & review queue',
      'Daily clinical schedule & note reminders',
    ],
    previewRoute: ROUTES.THERAPIST_DASHBOARD,
    previewLabel: 'Open Therapist Workspace',
    registerRoute: ROUTES.REGISTER_THERAPIST,
    registerLabel: 'Apply as Therapist',
  },
  {
    role: 'Admin Console',
    badgeTone: 'slate',
    accentBorder: 'border-t-4 border-t-slate-700',
    icon: ShieldCheck,
    iconStyle: 'bg-slate-100 text-slate-700',
    headline: 'Credential verification & governance',
    summary:
      'Verify occupational therapist licenses before clinical access is activated, oversee clinic rosters, and track platform readiness.',
    highlights: [
      'OT license & state verification queue',
      'Role distribution & clinic network overview',
      'Supabase auth & security readiness tracking',
    ],
    previewRoute: ROUTES.ADMIN_DASHBOARD,
    previewLabel: 'Open Admin Console',
    registerRoute: ROUTES.LOGIN,
    registerLabel: 'Sign In to Console',
  },
]

const TRUST_PILLARS = [
  {
    icon: Lock,
    title: 'Role-Based Access Design',
    description:
      'Separate Patient, Therapist, and Admin portals with explicit route boundaries and credential-gated therapist onboarding.',
  },
  {
    icon: Database,
    title: 'Role-Scoped Supabase Auth',
    description:
      'Authenticated session contracts mapping registration metadata directly to database profiles, patient records, and therapist verification status.',
  },
  {
    icon: Activity,
    title: 'Responsive Care Experience',
    description:
      'Built for clinical desktops in outpatient practices and mobile-first daily check-ins for patients recovering at home.',
  },
]

export function LandingPage() {
  return (
    <div className="bg-white text-slate-900">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-sky-50/80 via-white to-teal-50/40">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-96 bg-[radial-gradient(ellipse_at_top_right,rgba(13,148,136,0.10),transparent_55%),radial-gradient(ellipse_at_top_left,rgba(2,132,199,0.12),transparent_55%)]" />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <Badge tone="teal" className="mb-5">
                <Activity className="h-3.5 w-3.5" />
                Occupational Therapy & Rehabilitation Platform
              </Badge>

              <h1 className="font-display text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.25rem] lg:leading-[1.12]">
                Coordinated occupational therapy from{' '}
                <span className="bg-gradient-to-r from-sky-600 to-teal-600 bg-clip-text text-transparent">
                  clinic visit to daily recovery
                </span>
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                RehabCare connects patients, licensed occupational therapists, and clinic
                administrators in one structured care platform—supporting home exercise adherence,
                ADL milestone tracking, and verified clinical oversight.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to={ROUTES.REGISTER_PATIENT}>
                  <Button variant="teal" size="lg">
                    Patient Registration
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to={ROUTES.REGISTER_THERAPIST}>
                  <Button variant="primary" size="lg">
                    Therapist Registration
                  </Button>
                </Link>
                <Link to={ROUTES.LOGIN}>
                  <Button variant="secondary" size="lg">
                    Sign In
                  </Button>
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  Patient, Therapist & Admin portals
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-sky-600" />
                  Admin-verified OT licensing
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  Supabase auth architecture ready
                </span>
              </div>
            </div>

            {/* Clinical Care Flow Preview Card */}
            <div className="lg:col-span-5">
              <Card className="overflow-hidden border-slate-200/90 bg-white/95 shadow-lg shadow-sky-900/5">
                <div className="border-b border-slate-100 bg-gradient-to-r from-sky-600 to-teal-600 px-5 py-4 text-white">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-sky-100">Care Continuum Overview</p>
                      <h2 className="font-display text-base font-semibold">
                        RehabCare Clinical Workspace
                      </h2>
                    </div>
                    <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium ring-1 ring-white/25">
                      Clinical Platform
                    </span>
                  </div>
                </div>

                <CardBody className="space-y-4">
                  <div className="rounded-xl border border-teal-100 bg-teal-50/60 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-teal-900">
                        1. Patient Home Adherence
                      </span>
                      <Badge tone="teal">Patient</Badge>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-teal-800/90">
                      Daily fine-motor, wrist mobility, and ADL routines with clear therapist
                      guidance.
                    </p>
                  </div>

                  <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-sky-900">
                        2. Therapist Caseload & Care Plans
                      </span>
                      <Badge tone="blue">Therapist</Badge>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-sky-800/90">
                      Review patient progress, update exercise dosage, and manage OT appointments.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">
                        3. Credential & Clinic Governance
                      </span>
                      <Badge tone="slate">Admin</Badge>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Verify therapist OT licenses and maintain clinic-level access standards.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                    <span className="text-slate-500">Access your care portal:</span>
                    <div className="flex items-center gap-2 font-semibold">
                      <Link
                        to={ROUTES.PATIENT_DASHBOARD}
                        className="text-teal-700 hover:text-teal-800 hover:underline"
                      >
                        Patient
                      </Link>
                      <span className="text-slate-300">/</span>
                      <Link
                        to={ROUTES.THERAPIST_DASHBOARD}
                        className="text-sky-700 hover:text-sky-800 hover:underline"
                      >
                        Therapist
                      </Link>
                      <span className="text-slate-300">/</span>
                      <Link
                        to={ROUTES.ADMIN_DASHBOARD}
                        className="text-slate-700 hover:text-slate-900 hover:underline"
                      >
                        Admin
                      </Link>
                    </div>
                  </div>
                </CardBody>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities Section */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="max-w-2xl">
          <Badge tone="blue">Core Capabilities</Badge>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Built around real occupational therapy workflows
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Every module is structured to reduce administrative friction while keeping patients
            supported through consistent, goal-oriented rehabilitation.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {CAPABILITIES.map((item) => {
            const Icon = item.icon
            return (
              <Card key={item.title} hover className="h-full">
                <CardBody className="flex h-full flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ring-1 ${item.tone}`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    {item.badge && <Badge tone="teal">{item.badge}</Badge>}
                  </div>
                  <h3 className="mt-4 font-display text-lg font-semibold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
                </CardBody>
              </Card>
            )
          })}
        </div>

        <Card className="mt-8 border-teal-200/80 bg-gradient-to-br from-teal-50/60 via-white to-sky-50/50">
          <CardBody className="grid gap-6 p-6 sm:p-7 lg:grid-cols-12 lg:items-center">
            <div className="space-y-2 lg:col-span-5">
              <Badge tone="teal">
                <Sparkles className="h-3.5 w-3.5" />
                Grounded Guidance &amp; Local Vision Architecture
              </Badge>
              <h3 className="font-display text-xl font-bold text-slate-900">
                Supportive home guidance without fabricated clinical claims
              </h3>
              <p className="text-sm leading-relaxed text-slate-600">
                Patients get interactive answers grounded strictly in their prescribed exercises,
                safety precautions, and session history—never unverified diagnostic claims.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              <div className="rounded-2xl border border-teal-200/70 bg-white p-4 shadow-2xs">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Sparkles className="h-4 w-4 text-teal-600" />
                  Rehabilitation Assistant
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Answers pacing, precaution, and routine questions from active patient records,
                  with red-flag symptom escalation and optional external AI endpoint integration.
                </p>
              </div>

              <div className="rounded-2xl border border-sky-200/70 bg-white p-4 shadow-2xs">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Camera className="h-4 w-4 text-sky-600" />
                  Camera Movement Monitor
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Opt-in local WebRTC mirror with category-specific ROM reference guides for hand,
                  wrist, elbow, and shoulder exercises—zero video upload and honest MediaPipe
                  landmark readiness.
                </p>
              </div>
            </div>
          </CardBody>
        </Card>
      </section>

      {/* Role Workflows Section */}
      <section id="roles" className="border-y border-slate-200/80 bg-slate-50/70">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <Badge tone="teal">Role-Based Workspaces</Badge>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Dedicated experiences for every care participant
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Sign in to your role-scoped workspace, or jump straight into patient or therapist
                onboarding.
              </p>
            </div>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {ROLE_WORKFLOWS.map((item) => {
              const Icon = item.icon
              return (
                <Card key={item.role} hover className={`flex flex-col ${item.accentBorder}`}>
                  <CardBody className="flex flex-1 flex-col">
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${item.iconStyle}`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <Badge tone={item.badgeTone}>{item.role}</Badge>
                    </div>

                    <h3 className="mt-4 font-display text-xl font-semibold text-slate-900">
                      {item.headline}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.summary}</p>

                    <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                      {item.highlights.map((point) => (
                        <li key={point} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-6 flex flex-col gap-2.5 border-t border-slate-100 pt-5">
                      <Link to={item.previewRoute}>
                        <Button variant="secondary" className="w-full justify-between">
                          <span>{item.previewLabel}</span>
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                      </Link>
                      <Link to={item.registerRoute}>
                        <Button
                          variant={item.badgeTone === 'teal' ? 'teal' : 'soft'}
                          className="w-full"
                        >
                          {item.registerLabel}
                        </Button>
                      </Link>
                    </div>
                  </CardBody>
                </Card>
              )
            })}
          </div>
        </div>
      </section>

      {/* Trust & Architecture Section */}
      <section id="security" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5">
            <Badge tone="blue">Trust & Architecture</Badge>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900">
              Clinical-grade structure ready for Supabase
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              Auth contracts, role metadata, and therapist verification states are cleanly separated
              from UI components so backend integration requires only environment configuration and
              schema migrations.
            </p>

            <div className="mt-6 rounded-2xl border border-sky-100 bg-sky-50/60 p-4">
              <div className="flex items-start gap-3">
                <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Therapist Credential Verification Gate
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    New therapist registrations are tagged as{' '}
                    <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-sky-800">
                      pending
                    </code>{' '}
                    until an Administrator verifies license number and state credentials.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3 lg:col-span-7 lg:grid-cols-1">
            {TRUST_PILLARS.map((pillar) => {
              const Icon = pillar.icon
              return (
                <Card key={pillar.title}>
                  <CardBody className="flex items-start gap-4 p-5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        {pillar.title}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">
                        {pillar.description}
                      </p>
                    </div>
                  </CardBody>
                </Card>
              )
            })}
          </div>
        </div>

        {/* Bottom CTA */}
        <div className="mt-16 rounded-3xl bg-gradient-to-r from-sky-700 via-sky-600 to-teal-600 px-6 py-10 text-white shadow-lg sm:px-10 sm:py-12">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                Ready to get started with RehabCare?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-sky-100 sm:text-base">
                Create a patient or occupational therapist account, sign in to an existing
                workspace, or open your role portal.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link to={ROUTES.REGISTER_PATIENT}>
                <Button className="bg-white text-sky-700 hover:bg-sky-50" size="lg">
                  Patient Sign Up
                </Button>
              </Link>
              <Link to={ROUTES.REGISTER_THERAPIST}>
                <Button
                  variant="ghost"
                  size="lg"
                  className="border border-white/30 text-white hover:bg-white/10 hover:text-white"
                >
                  Therapist Sign Up
                </Button>
              </Link>
              <Link to={ROUTES.LOGIN}>
                <Button
                  variant="ghost"
                  size="lg"
                  className="text-sky-100 hover:bg-white/10 hover:text-white"
                >
                  Sign In
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
