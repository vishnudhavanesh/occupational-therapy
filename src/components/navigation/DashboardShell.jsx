import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Home, LogIn, LogOut, Menu, X } from 'lucide-react'
import { BrandLogo } from '../ui/BrandLogo'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { ROUTES } from '../../lib/constants'
import { useAuth } from '../../context/AuthContext'

const ACCENT_STYLES = {
  teal: {
    topbarBar: 'border-t-2 border-t-teal-600',
    navActive: 'bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200/80',
    navIconActive: 'text-teal-600',
    avatar: 'bg-teal-600 text-white',
    dot: 'bg-teal-500',
  },
  blue: {
    topbarBar: 'border-t-2 border-t-sky-600',
    navActive: 'bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-200/80',
    navIconActive: 'text-sky-600',
    avatar: 'bg-sky-600 text-white',
    dot: 'bg-sky-500',
  },
  slate: {
    topbarBar: 'border-t-2 border-t-slate-800',
    navActive: 'bg-slate-900 text-white shadow-xs',
    navIconActive: 'text-sky-300',
    avatar: 'bg-slate-800 text-white',
    dot: 'bg-sky-500',
  },
}

function getInitials(name) {
  if (!name) return 'RC'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function DashboardShell({
  navItems = [],
  accent = 'blue',
  portalBadge,
  portalSubtitle,
  sidebarWidget,
  topbarCenter,
  topbarActions,
  userFallback = { name: 'Preview User', subtitle: 'Workspace Preview' },
  outletContext,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const menuButtonRef = useRef(null)
  const closeButtonRef = useRef(null)
  const wasMobileOpenRef = useRef(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { user, profile, signOut } = useAuth()

  const theme = ACCENT_STYLES[accent] || ACCENT_STYLES.blue

  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    userFallback.name
  const displaySubtitle = profile?.email || user?.email || userFallback.subtitle

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!mobileOpen) {
      if (wasMobileOpenRef.current) {
        wasMobileOpenRef.current = false
        menuButtonRef.current?.focus()
      }
      return undefined
    }

    wasMobileOpenRef.current = true
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus()
    }, 0)

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [mobileOpen])

  const handleSignOut = async () => {
    if (!user) {
      navigate(ROUTES.LOGIN, { replace: true })
      return
    }
    setSigningOut(true)
    try {
      await signOut()
    } catch {
      // AuthContext clears local session state even if remote signOut fails.
    } finally {
      setSigningOut(false)
      navigate(ROUTES.LOGIN, { replace: true })
    }
  }

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <Link
          to={ROUTES.HOME}
          aria-label="RehabCare Home"
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <BrandLogo showTagline />
        </Link>
        {isMobile && (
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="px-5 pt-4 pb-2">
        {portalBadge && (
          <Badge tone={portalBadge.tone || 'slate'} className="w-fit">
            {portalBadge.icon && <portalBadge.icon className="h-3.5 w-3.5" />}
            {portalBadge.label}
          </Badge>
        )}
        {portalSubtitle && (
          <p className="mt-1.5 text-xs text-slate-500">{portalSubtitle}</p>
        )}
      </div>

      <nav aria-label="Dashboard navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
        {navItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={Boolean(item.end)}
              className={({ isActive }) =>
                `group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                  isActive
                    ? theme.navActive
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-3">
                    {Icon && (
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive
                            ? theme.navIconActive
                            : 'text-slate-400 group-hover:text-slate-600'
                        }`}
                      />
                    )}
                    <span>{item.label}</span>
                  </span>
                  {item.badge && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        isActive && accent === 'slate'
                          ? 'bg-white/15 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      <div className="space-y-3 border-t border-slate-100 p-4">
        {sidebarWidget}

        <div className="flex items-center justify-between gap-2 pt-1">
          <Link
            to={ROUTES.HOME}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <Home className="h-3.5 w-3.5" />
            Home
          </Link>

          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 disabled:opacity-50"
          >
            {user ? (
              <>
                <LogOut className="h-3.5 w-3.5" />
                {signingOut ? 'Signing out...' : 'Sign out'}
              </>
            ) : (
              <>
                <LogIn className="h-3.5 w-3.5" />
                Sign in
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg focus:outline-none"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 lg:border-r lg:border-slate-200/80">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        <header
          className={`sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur-md ${theme.topbarBar}`}
        >
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                ref={menuButtonRef}
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="lg:hidden">
                <Link
                  to={ROUTES.HOME}
                  aria-label="RehabCare Home"
                  className="inline-flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                >
                  <BrandLogo />
                </Link>
              </div>

              {portalBadge && (
                <div className="hidden items-center gap-2 lg:flex">
                  <span className={`h-2 w-2 rounded-full ${theme.dot}`} />
                  <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    {portalBadge.label}
                  </span>
                </div>
              )}
            </div>

            {topbarCenter && (
              <div className="hidden max-w-md flex-1 md:block">{topbarCenter}</div>
            )}

            <div className="flex items-center gap-2.5 sm:gap-3">
              {topbarActions}

              <Link
                to={ROUTES.HOME}
                className="hidden sm:inline-flex"
              >
                <Button variant="ghost" size="sm">
                  <Home className="h-3.5 w-3.5" />
                  Home
                </Button>
              </Link>

              <div className="flex items-center gap-2.5 rounded-full border border-slate-200/90 bg-slate-50/80 py-1 pr-3 pl-1.5">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${theme.avatar}`}
                >
                  {getInitials(displayName)}
                </span>
                <div className="hidden min-w-0 leading-tight sm:block">
                  <p className="max-w-32 truncate text-xs font-semibold text-slate-900">
                    {displayName}
                  </p>
                  <p className="max-w-32 truncate text-[11px] text-slate-500">
                    {displaySubtitle}
                  </p>
                </div>
              </div>

              <Button
                variant="secondary"
                size="sm"
                onClick={handleSignOut}
                disabled={signingOut}
                className="hidden sm:inline-flex"
              >
                {user ? (
                  <>
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden xl:inline">
                      {signingOut ? 'Signing out' : 'Sign out'}
                    </span>
                  </>
                ) : (
                  <>
                    <LogIn className="h-3.5 w-3.5" />
                    <span className="hidden xl:inline">Sign in</span>
                  </>
                )}
              </Button>
            </div>
          </div>

          {topbarCenter && (
            <div className="border-t border-slate-100 px-4 py-2.5 md:hidden">
              {topbarCenter}
            </div>
          )}
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            {children || <Outlet context={outletContext} />}
          </div>
        </main>
      </div>
    </div>
  )
}
