import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { PageLoader } from './components/ui/PageLoader'
import { AuthLayout } from './layouts/AuthLayout'
import { PublicLayout } from './layouts/PublicLayout'
import { PatientLayout } from './layouts/PatientLayout'
import { TherapistLayout } from './layouts/TherapistLayout'
import { AdminLayout } from './layouts/AdminLayout'
import { ProtectedRoute } from './routes/ProtectedRoute'
import { ROLES, ROUTES } from './lib/constants'

function lazyNamed(loader, exportName) {
  return lazy(() =>
    loader().then((module) => ({
      default: module[exportName],
    }))
  )
}

const LandingPage = lazyNamed(() => import('./pages/LandingPage'), 'LandingPage')
const LoginPage = lazyNamed(() => import('./pages/auth/LoginPage'), 'LoginPage')
const ForgotPasswordPage = lazyNamed(
  () => import('./pages/auth/ForgotPasswordPage'),
  'ForgotPasswordPage'
)
const ResetPasswordPage = lazyNamed(
  () => import('./pages/auth/ResetPasswordPage'),
  'ResetPasswordPage'
)
const PatientRegisterPage = lazyNamed(
  () => import('./pages/auth/PatientRegisterPage'),
  'PatientRegisterPage'
)
const TherapistRegisterPage = lazyNamed(
  () => import('./pages/auth/TherapistRegisterPage'),
  'TherapistRegisterPage'
)

const PatientDashboard = lazyNamed(
  () => import('./pages/patient/PatientDashboard'),
  'PatientDashboard'
)
const PatientExerciseLibraryPage = lazyNamed(
  () => import('./pages/patient/PatientExerciseLibraryPage'),
  'PatientExerciseLibraryPage'
)
const PatientSessionsPage = lazyNamed(
  () => import('./pages/patient/PatientSessionsPage'),
  'PatientSessionsPage'
)
const PatientProgressPage = lazyNamed(
  () => import('./pages/patient/PatientProgressPage'),
  'PatientProgressPage'
)

const TherapistDashboard = lazyNamed(
  () => import('./pages/therapist/TherapistDashboard'),
  'TherapistDashboard'
)
const TherapistPatientsPage = lazyNamed(
  () => import('./pages/therapist/TherapistPatientsPage'),
  'TherapistPatientsPage'
)
const TherapistPatientDetailPage = lazyNamed(
  () => import('./pages/therapist/TherapistPatientDetailPage'),
  'TherapistPatientDetailPage'
)
const TherapistAssignmentsPage = lazyNamed(
  () => import('./pages/therapist/TherapistAssignmentsPage'),
  'TherapistAssignmentsPage'
)
const TherapistSchedulePage = lazyNamed(
  () => import('./pages/therapist/TherapistSchedulePage'),
  'TherapistSchedulePage'
)

const AdminDashboard = lazyNamed(() => import('./pages/admin/AdminDashboard'), 'AdminDashboard')
const AdminUsersPage = lazyNamed(() => import('./pages/admin/AdminUsersPage'), 'AdminUsersPage')
const AdminClinicsPage = lazyNamed(
  () => import('./pages/admin/AdminClinicsPage'),
  'AdminClinicsPage'
)

const ExerciseDetailPage = lazyNamed(
  () => import('./pages/shared/ExerciseDetailPage'),
  'ExerciseDetailPage'
)

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public Landing */}
          <Route element={<PublicLayout />}>
            <Route path={ROUTES.HOME} element={<LandingPage />} />
          </Route>

          {/* Authentication & Role-Specific Registration */}
          <Route element={<AuthLayout />}>
            <Route path={ROUTES.LOGIN} element={<LoginPage />} />
            <Route path={ROUTES.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />
            <Route path={ROUTES.RESET_PASSWORD} element={<ResetPasswordPage />} />
            <Route path={ROUTES.REGISTER_PATIENT} element={<PatientRegisterPage />} />
            <Route path={ROUTES.REGISTER_THERAPIST} element={<TherapistRegisterPage />} />
          </Route>

          {/* Patient Portal (Separate PatientLayout) */}
          <Route element={<ProtectedRoute allowedRoles={[ROLES.PATIENT]} />}>
            <Route path={ROUTES.PATIENT_DASHBOARD} element={<PatientLayout />}>
              <Route index element={<PatientDashboard />} />
              <Route path="program" element={<PatientExerciseLibraryPage />} />
              <Route path="exercises/:exerciseId" element={<ExerciseDetailPage />} />
              <Route path="sessions" element={<PatientSessionsPage />} />
              <Route path="progress" element={<PatientProgressPage />} />
            </Route>
          </Route>

          {/* Therapist Workspace (Separate TherapistLayout) */}
          <Route element={<ProtectedRoute allowedRoles={[ROLES.THERAPIST]} />}>
            <Route path={ROUTES.THERAPIST_DASHBOARD} element={<TherapistLayout />}>
              <Route index element={<TherapistDashboard />} />
              <Route path="patients" element={<TherapistPatientsPage />} />
              <Route path="patients/:patientId" element={<TherapistPatientDetailPage />} />
              <Route path="plans" element={<TherapistAssignmentsPage />} />
              <Route path="exercises/:exerciseId" element={<ExerciseDetailPage />} />
              <Route path="schedule" element={<TherapistSchedulePage />} />
            </Route>
          </Route>

          {/* Admin Governance Console (Separate AdminLayout) */}
          <Route element={<ProtectedRoute allowedRoles={[ROLES.ADMIN]} />}>
            <Route path={ROUTES.ADMIN_DASHBOARD} element={<AdminLayout />}>
              <Route index element={<AdminDashboard />} />
              <Route path="verifications" element={<AdminDashboard />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="clinics" element={<AdminClinicsPage />} />
            </Route>
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
