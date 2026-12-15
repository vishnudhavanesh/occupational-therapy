import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  BadgeCheck,
  CalendarClock,
  ClipboardCheck,
  Clock,
  LayoutDashboard,
  Search,
  Stethoscope,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import { DashboardShell } from '../components/navigation/DashboardShell'
import { Badge } from '../components/ui/Badge'
import { useAuth } from '../context/AuthContext'
import { ROUTES, VERIFICATION_STATUS } from '../lib/constants'

const THERAPIST_NAV_ITEMS = [
  {
    label: 'Overview',
    to: ROUTES.THERAPIST_DASHBOARD,
    icon: LayoutDashboard,
    end: true,
  },
  {
    label: 'Patients',
    to: ROUTES.THERAPIST_PATIENTS,
    icon: Users,
  },
  {
    label: 'Care Plans',
    to: ROUTES.THERAPIST_PLANS,
    icon: ClipboardCheck,
  },
  {
    label: 'Schedule',
    to: ROUTES.THERAPIST_SCHEDULE,
    icon: CalendarClock,
  },
]

const LICENSE_STATUS_CONFIG = {
  [VERIFICATION_STATUS.VERIFIED]: {
    tone: 'emerald',
    label: 'Verified',
    icon: BadgeCheck,
    cardClasses: 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/85 to-white',
    description:
      'Clinical credentials verified. Care plan sign-offs & patient caseload access enabled.',
    linkLabel: 'Open active caseload →',
    linkTo: ROUTES.THERAPIST_PATIENTS,
  },
  [VERIFICATION_STATUS.NEEDS_INFO]: {
    tone: 'blue',
    label: 'Needs Info',
    icon: AlertCircle,
    cardClasses: 'border-sky-200/80 bg-gradient-to-br from-sky-50/90 to-white',
    description:
      'An administrator requested additional credential details before activating full caseload access.',
    linkLabel: 'Review verification status →',
    linkTo: ROUTES.THERAPIST_DASHBOARD,
  },
  [VERIFICATION_STATUS.REJECTED]: {
    tone: 'rose',
    label: 'Rejected',
    icon: XCircle,
    cardClasses: 'border-rose-200/80 bg-gradient-to-br from-rose-50/85 to-white',
    description:
      'License verification was not approved. Review your notifications or contact platform support.',
    linkLabel: 'View account notifications →',
    linkTo: ROUTES.THERAPIST_DASHBOARD,
  },
  [VERIFICATION_STATUS.PENDING]: {
    tone: 'amber',
    label: 'Pending Review',
    icon: Clock,
    cardClasses: 'border-amber-200/80 bg-gradient-to-br from-amber-50/85 to-white',
    description:
      'Your OT license is awaiting Admin approval. Full patient caseload tools unlock once verified.',
    linkLabel: 'View verification status →',
    linkTo: ROUTES.THERAPIST_DASHBOARD,
  },
}

export function TherapistLayout() {
  const [caseloadQuery, setCaseloadQuery] = useState('')
  const { verificationStatus, isConfigured } = useAuth()

  const resolvedStatus = verificationStatus || VERIFICATION_STATUS.PENDING
  const isVerified = !isConfigured || resolvedStatus === VERIFICATION_STATUS.VERIFIED

  const statusMeta =
    LICENSE_STATUS_CONFIG[resolvedStatus] ||
    LICENSE_STATUS_CONFIG[VERIFICATION_STATUS.PENDING]
  const StatusIcon = statusMeta.icon

  const caseloadSearchBar = (
    <div className="relative w-full">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={caseloadQuery}
        onChange={(event) => setCaseloadQuery(event.target.value)}
        placeholder="Quick caseload search (patient, focus area)..."
        aria-label="Quick caseload search"
        className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/80 pr-8 pl-9 text-xs text-slate-900 placeholder:text-slate-400 transition-colors focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
      />
      {caseloadQuery && (
        <button
          type="button"
          onClick={() => setCaseloadQuery('')}
          aria-label="Clear caseload search"
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )

  const licenseStatusCard = (
    <div className={`rounded-2xl border p-3.5 ${statusMeta.cardClasses}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-xs font-semibold text-slate-900">
          License Status
        </span>
        <Badge tone={statusMeta.tone}>
          <StatusIcon className="h-3 w-3" />
          {statusMeta.label}
        </Badge>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
        {statusMeta.description}
      </p>
      <Link
        to={statusMeta.linkTo}
        className="mt-2.5 inline-flex items-center text-[11px] font-semibold text-sky-700 hover:text-sky-800 hover:underline"
      >
        {statusMeta.linkLabel}
      </Link>
    </div>
  )

  return (
    <DashboardShell
      accent="blue"
      navItems={THERAPIST_NAV_ITEMS}
      portalBadge={{
        label: 'Therapist Workspace',
        tone: 'blue',
        icon: Stethoscope,
      }}
      portalSubtitle="Caseload & clinical documentation"
      topbarCenter={isVerified ? caseloadSearchBar : null}
      sidebarWidget={licenseStatusCard}
      outletContext={{
        caseloadQuery: isVerified ? caseloadQuery : '',
        setCaseloadQuery,
      }}
      userFallback={{
        name: 'OT Clinician',
        subtitle: 'Therapist Workspace',
      }}
    />
  )
}
