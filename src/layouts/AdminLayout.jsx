import {
  Building2,
  CheckCircle2,
  LayoutDashboard,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react'
import { DashboardShell } from '../components/navigation/DashboardShell'
import { Badge } from '../components/ui/Badge'
import { ROUTES } from '../lib/constants'
import { useAuth } from '../context/AuthContext'

const ADMIN_NAV_ITEMS = [
  {
    label: 'Overview',
    to: ROUTES.ADMIN_DASHBOARD,
    icon: LayoutDashboard,
    end: true,
  },
  {
    label: 'Verifications',
    to: ROUTES.ADMIN_VERIFICATIONS,
    icon: UserCheck,
  },
  {
    label: 'Users',
    to: ROUTES.ADMIN_USERS,
    icon: Users,
  },
  {
    label: 'Clinics',
    to: ROUTES.ADMIN_CLINICS,
    icon: Building2,
  },
]

export function AdminLayout() {
  const { isConfigured } = useAuth()

  const systemReadinessCard = (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-xs font-semibold text-slate-900">
          System Readiness
        </span>
        <Badge tone={isConfigured ? 'emerald' : 'amber'}>
          {isConfigured ? 'Connected' : 'Env Pending'}
        </Badge>
      </div>
      <ul className="mt-2.5 space-y-1.5 text-[11px] text-slate-600">
        <li className="flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-sky-600" />
          <span>Role-based routes active</span>
        </li>
        <li className="flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-sky-600" />
          <span>
            Supabase Auth:{' '}
            <strong className="font-semibold text-slate-800">
              {isConfigured ? 'Configured' : 'Awaiting .env'}
            </strong>
          </span>
        </li>
      </ul>
    </div>
  )

  return (
    <DashboardShell
      accent="slate"
      navItems={ADMIN_NAV_ITEMS}
      portalBadge={{
        label: 'Admin Console',
        tone: 'slate',
        icon: ShieldCheck,
      }}
      portalSubtitle="Governance, licensing & clinics"
      sidebarWidget={systemReadinessCard}
      userFallback={{
        name: 'Admin Preview',
        subtitle: 'Platform Governance',
      }}
    />
  )
}
