import { useEffect, useState } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { ArrowRight, Menu, ShieldCheck, X } from 'lucide-react'
import { BrandLogo } from '../components/ui/BrandLogo'
import { Button } from '../components/ui/Button'
import { ROUTES } from '../lib/constants'

const NAV_LINKS = [
  { label: 'Features', href: '/#features' },
  { label: 'Roles', href: '/#roles' },
  { label: 'Security', href: '/#security' },
]

export function PublicLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEffect(() => {
    if (!mobileMenuOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileMenuOpen])

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg focus:outline-none"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            to={ROUTES.HOME}
            aria-label="RehabCare Home"
            className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <BrandLogo showTagline />
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-8 md:flex">
            {NAV_LINKS.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="text-sm font-medium text-slate-600 transition-colors hover:text-sky-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <Link to={ROUTES.LOGIN}>
              <Button variant="ghost" size="sm">
                Log in
              </Button>
            </Link>
            <Link to={ROUTES.REGISTER_PATIENT}>
              <Button variant="primary" size="sm">
                Get Started
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="public-mobile-menu"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div
            id="public-mobile-menu"
            className="border-t border-slate-100 bg-white px-4 pt-3 pb-5 shadow-sm md:hidden"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-sky-600"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="mt-4 flex flex-col gap-2.5 border-t border-slate-100 pt-4">
              <Link to={ROUTES.LOGIN} onClick={() => setMobileMenuOpen(false)}>
                <Button variant="secondary" className="w-full justify-center">
                  Log in
                </Button>
              </Link>
              <Link to={ROUTES.REGISTER_PATIENT} onClick={() => setMobileMenuOpen(false)}>
                <Button variant="primary" className="w-full justify-center">
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>
        )}
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200/80 bg-slate-50/70">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-12">
            <div className="md:col-span-5">
              <Link to={ROUTES.HOME} className="inline-block">
                <BrandLogo showTagline />
              </Link>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-600">
                Structured occupational therapy care coordination for patients, licensed
                therapists, and clinical administrators.
              </p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-teal-200/80 bg-teal-50/80 px-3 py-1 text-xs font-medium text-teal-800">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
                Role-separated clinical care architecture
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
              <div>
                <h3 className="font-display text-xs font-semibold tracking-wider text-slate-900 uppercase">
                  Platform
                </h3>
                <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
                  <li>
                    <a href="/#features" className="hover:text-sky-600">
                      Features
                    </a>
                  </li>
                  <li>
                    <a href="/#roles" className="hover:text-sky-600">
                      Care Roles
                    </a>
                  </li>
                  <li>
                    <a href="/#security" className="hover:text-sky-600">
                      Security &amp; Trust
                    </a>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="font-display text-xs font-semibold tracking-wider text-slate-900 uppercase">
                  Workspaces
                </h3>
                <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
                  <li>
                    <Link to={ROUTES.PATIENT_DASHBOARD} className="hover:text-teal-600">
                      Patient Portal
                    </Link>
                  </li>
                  <li>
                    <Link to={ROUTES.THERAPIST_DASHBOARD} className="hover:text-sky-600">
                      Therapist Workspace
                    </Link>
                  </li>
                  <li>
                    <Link to={ROUTES.ADMIN_DASHBOARD} className="hover:text-slate-900">
                      Admin Console
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="col-span-2 sm:col-span-1">
                <h3 className="font-display text-xs font-semibold tracking-wider text-slate-900 uppercase">
                  Account
                </h3>
                <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
                  <li>
                    <Link to={ROUTES.LOGIN} className="hover:text-sky-600">
                      Sign In
                    </Link>
                  </li>
                  <li>
                    <Link to={ROUTES.REGISTER_PATIENT} className="hover:text-teal-600">
                      Patient Registration
                    </Link>
                  </li>
                  <li>
                    <Link to={ROUTES.REGISTER_THERAPIST} className="hover:text-sky-600">
                      Therapist Onboarding
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-slate-200/80 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
            <p>&copy; {new Date().getFullYear()} RehabCare. Occupational Therapy Support Platform.</p>
            <p>Designed for structured rehabilitation continuity across home and clinic.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
