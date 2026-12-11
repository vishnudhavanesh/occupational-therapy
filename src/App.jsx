import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthLayout } from './layouts/AuthLayout'
import { PublicLayout } from './layouts/PublicLayout'
import { PatientLayout } from './layouts/PatientLayout'
import { TherapistLayout } from './layouts/TherapistLayout'
import { AdminLayout } from './layouts/AdminLayout'
import { LandingPage } from './pages/LandingPage'
import { LoginPage } from './pages/auth/LoginPage'
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage'
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage'
import { PatientRegisterPage } from './pages/auth/PatientRegisterPage'
import { TherapistRegisterPage } from './pages/auth/TherapistRegisterPage'
import { PatientDashboard } from './pages/patient/PatientDashboard'
import { PatientExerciseLibraryPage } from './pages/patient/PatientExerciseLibraryPage'
import { PatientSessionsPage } from './pages/patient/PatientSessionsPage'
import { PatientProgressPage } from './pages/patient/PatientProgressPage'
import { TherapistDashboard } from './pages/therapist/TherapistDashboard'
import { TherapistPatientsPage } from './pages/therapist/TherapistPatientsPage'
import { TherapistPatientDetailPage } from './pages/therapist/TherapistPatientDetailPage'
import { TherapistAssignmentsPage } from './pages/therapist/TherapistAssignmentsPage'
import { TherapistSchedulePage } from './pages/therapist/TherapistSchedulePage'
import { AdminDashboard } from './pages/admin/AdminDashboard'
import { AdminUsersPage } from './pages/admin/AdminUsersPage'
import { AdminClinicsPage } from './pages/admin/AdminClinicsPage'
import { ExerciseDetailPage } from './pages/shared/ExerciseDetailPage'
import { ProtectedRoute } from './routes/ProtectedRoute'
import { ROLES, ROUTES } from './lib/constants'

export default function App() {
  return (
    <BrowserRouter>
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
    </BrowserRouter>
  )
}
