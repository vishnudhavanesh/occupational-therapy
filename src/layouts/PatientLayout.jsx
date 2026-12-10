import { Link } from 'react-router-dom'
import {
  Activity,
  Calendar,
  ClipboardList,
  HeartHandshake,
  LayoutDashboard,
  MessageCircleHeart,
} from 'lucide-react'
import { DashboardShell } from '../components/navigation/DashboardShell'
import { ROUTES } from '../lib/constants'

const PATIENT_NAV_ITEMS = [
  {
    label: 'Overview',
    to: ROUTES.PATIENT_DASHBOARD,
    icon: LayoutDashboard,
    end: true,
  },
  {
    label: 'My Program',
    to: ROUTES.PATIENT_PROGRAM,
    icon: ClipboardList,
  },
  {
    label: 'Sessions',
    to: ROUTES.PATIENT_SESSIONS,
    icon: Calendar,
  },
  {
    label: 'Progress',
    to: ROUTES.PATIENT_PROGRESS,
    icon: Activity,
  },
]

export function PatientLayout() {
  const careTeamWidget = (
    <div className="rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50/90 to-sky-50/70 p-3.5">
      <div className="flex items-start gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-2xs">
          <MessageCircleHeart className="h-4 w-4" />
        </span>
        <div>
          <p className="font-display text-xs font-semibold text-slate-900">
            Need Help? Contact Care Team
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
            Questions about an exercise or pain level? Reach your occupational therapist before
            your next check-in.
          </p>
        </div>
      </div>
      <Link
        to={ROUTES.PATIENT_SESSIONS}
        className="mt-3 inline-flex w-full items-center justify-center rounded-xl border border-teal-200 bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 transition-colors hover:bg-teal-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
      >
        Message Care Coordinator
      </Link>
    </div>
  )

  return (
    <DashboardShell
      accent="teal"
      navItems={PATIENT_NAV_ITEMS}
      portalBadge={{
        label: 'Patient Portal',
        tone: 'teal',
        icon: HeartHandshake,
      }}
      portalSubtitle="Daily home program & recovery pace"
      sidebarWidget={careTeamWidget}
      userFallback={{
        name: 'Patient Preview',
        subtitle: 'Personal Recovery Space',
      }}
    />
  )
}
