import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  CalendarClock,
  CheckCircle2,
  Edit3,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  X,
} from 'lucide-react'
import { AppointmentsCard } from '../../components/rehab/AppointmentsCard'
import { AlertBanner } from '../../components/ui/AlertBanner'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { InputField } from '../../components/ui/InputField'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { useAuth } from '../../context/AuthContext'
import { ROLES, ROUTES, VERIFICATION_STATUS } from '../../lib/constants'
import { formatDateTime } from '../../lib/formatters'
import {
  createAppointment,
  getAssignedPatientsForTherapist,
  updateAppointment,
} from '../../services/patientManagementService'
import { profileService } from '../../services/profileService'

const APPOINTMENT_STATUSES = ['scheduled', 'rescheduled', 'completed', 'cancelled']
const ACTIVE_APPOINTMENT_STATUSES = new Set(['scheduled', 'rescheduled'])
const SESSION_MODES = [
  { value: 'telehealth', label: 'Telehealth Video Visit' },
  { value: 'in_person', label: 'In-Clinic Visit' },
]

function parseDateTimeInputSafe(value) {
  if (!value || typeof value !== 'string') return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function formatAppointmentOptionLabel(appt) {
  const name = appt.patient_name || 'Patient'
  const dateLabel = formatDateTime(appt.appointment_date, 'Date pending', {
    includeYear: true,
  })
  return `${name} — ${dateLabel} (${appt.status})`
}

function toLocalDateTimeInputValue(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const mins = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day}T${hours}:${mins}`
}

function getDefaultSlotValue() {
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  tomorrow.setHours(10, 0, 0, 0)
  return toLocalDateTimeInputValue(tomorrow)
}

export function TherapistSchedulePage() {
  const { user, role, verificationStatus, isConfigured } = useAuth()
  const [searchParams] = useSearchParams()
  const initialAppointmentId = searchParams.get('appointmentId') || ''

  const [appointments, setAppointments] = useState([])
  const [assignedPatients, setAssignedPatients] = useState([])
  const [statusFilter, setStatusFilter] = useState('All')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Schedule new appointment form
  const [createForm, setCreateForm] = useState({
    patient_id: '',
    appointment_date: getDefaultSlotValue(),
    session_mode: 'telehealth',
    notes: '',
  })
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')
  const [createSuccess, setCreateSuccess] = useState('')

  // Update / reschedule selected appointment
  const [selectedAppointmentId, setSelectedAppointmentId] = useState('')
  const [editForm, setEditForm] = useState({
    appointment_date: '',
    session_mode: 'telehealth',
    status: 'scheduled',
    notes: '',
  })
  const [updatingId, setUpdatingId] = useState(null)
  const [updateError, setUpdateError] = useState('')
  const [updateSuccess, setUpdateSuccess] = useState('')

  const resolvedStatus = verificationStatus || VERIFICATION_STATUS.PENDING
  const isVerified = !isConfigured || resolvedStatus === VERIFICATION_STATUS.VERIFIED

  const loadScheduleData = useCallback(async () => {
    if (!isConfigured || !user?.id || !isVerified) {
      setAppointments([])
      setAssignedPatients([])
      return
    }

    setLoading(true)
    setError('')
    try {
      const [apptsData, patientsData] = await Promise.all([
        profileService.getAppointmentsForUser({ userId: user.id, role: role || ROLES.THERAPIST }),
        getAssignedPatientsForTherapist(user.id),
      ])
      setAppointments(apptsData)
      setAssignedPatients(patientsData)

      setCreateForm((prev) => ({
        ...prev,
        patient_id:
          prev.patient_id && patientsData.some((p) => p.patient_id === prev.patient_id)
            ? prev.patient_id
            : patientsData[0]?.patient_id || '',
      }))
      setSelectedAppointmentId((prev) => {
        if (prev && apptsData.some((appt) => appt.id === prev)) return prev
        if (initialAppointmentId) {
          const matched = apptsData.find((appt) => appt.id === initialAppointmentId)
          if (matched) {
            setEditForm({
              appointment_date: toLocalDateTimeInputValue(matched.appointment_date),
              session_mode: matched.session_mode || 'telehealth',
              status: matched.status || 'scheduled',
              notes: matched.notes || '',
            })
            return matched.id
          }
        }
        return ''
      })
    } catch (err) {
      setError(err?.message || 'Unable to load clinical schedule.')
    } finally {
      setLoading(false)
    }
  }, [isConfigured, user?.id, role, isVerified, initialAppointmentId])

  useEffect(() => {
    loadScheduleData()
  }, [loadScheduleData])

  const filteredAppointments = useMemo(() => {
    if (statusFilter === 'All') return appointments
    return appointments.filter((item) => item.status === statusFilter)
  }, [appointments, statusFilter])

  const reschedulableAppointments = useMemo(
    () => appointments.filter((item) => ACTIVE_APPOINTMENT_STATUSES.has(item.status)),
    [appointments]
  )

  const selectedAppointment = useMemo(
    () => appointments.find((item) => item.id === selectedAppointmentId) ?? null,
    [appointments, selectedAppointmentId]
  )

  const activePatientIds = useMemo(
    () => new Set(assignedPatients.map((p) => p.patient_id)),
    [assignedPatients]
  )

  const selectedAppointmentReadOnly = useMemo(() => {
    if (!selectedAppointment) return false
    if (selectedAppointment.status === 'cancelled') return true
    if (
      selectedAppointment.status === 'completed' &&
      !activePatientIds.has(selectedAppointment.patient_id)
    ) {
      return true
    }
    return false
  }, [selectedAppointment, activePatientIds])

  const allowedEditStatuses = useMemo(() => {
    if (!selectedAppointment) return APPOINTMENT_STATUSES
    if (selectedAppointment.status === 'completed') return ['completed']
    if (selectedAppointment.status === 'cancelled') return ['cancelled']
    return APPOINTMENT_STATUSES
  }, [selectedAppointment])

  function handleSelectForEdit(appointmentId) {
    setSelectedAppointmentId(appointmentId)
    setUpdateError('')
    setUpdateSuccess('')
    const found = appointments.find((item) => item.id === appointmentId)
    if (!found) return
    setEditForm({
      appointment_date: toLocalDateTimeInputValue(found.appointment_date),
      session_mode: found.session_mode || 'telehealth',
      status: found.status || 'scheduled',
      notes: found.notes || '',
    })
  }

  async function handleCreateAppointment(event) {
    event.preventDefault()
    if (!user?.id || creating) return

    setCreateError('')
    setCreateSuccess('')

    if (!createForm.patient_id) {
      setCreateError('Please select an assigned patient.')
      return
    }

    const parsedDate = parseDateTimeInputSafe(createForm.appointment_date)
    if (!parsedDate) {
      setCreateError('Please enter a valid appointment date and time.')
      return
    }

    setCreating(true)
    try {
      await createAppointment({
        patient_id: createForm.patient_id,
        therapist_id: user.id,
        appointment_date: parsedDate.toISOString(),
        session_mode: createForm.session_mode,
        status: 'scheduled',
        notes: createForm.notes,
      })
      setCreateForm((prev) => ({ ...prev, notes: '' }))
      setCreateSuccess('Appointment scheduled and added to both therapist and patient calendars.')
      await loadScheduleData()
    } catch (err) {
      setCreateError(err?.message || 'Unable to schedule appointment.')
    } finally {
      setCreating(false)
    }
  }

  async function handleQuickStatusUpdate(appointmentId, nextStatus) {
    if (!appointmentId || updatingId) return
    setUpdatingId(appointmentId)
    setUpdateError('')
    setUpdateSuccess('')
    try {
      await updateAppointment(appointmentId, { status: nextStatus })
      setUpdateSuccess(`Appointment marked as ${nextStatus}.`)
      await loadScheduleData()
    } catch (err) {
      setUpdateError(err?.message || 'Unable to update appointment status.')
    } finally {
      setUpdatingId(null)
    }
  }

  async function handleSaveReschedule(event) {
    event.preventDefault()
    if (!selectedAppointmentId || updatingId) return

    setUpdateError('')
    setUpdateSuccess('')

    if (selectedAppointmentReadOnly) {
      setUpdateError(
        selectedAppointment?.status === 'cancelled'
          ? 'Cancelled appointments cannot be edited or reopened. Schedule a new appointment instead.'
          : 'Completed appointments without an active care relationship are read-only.'
      )
      return
    }

    const parsedDate = parseDateTimeInputSafe(editForm.appointment_date)
    if (!parsedDate) {
      setUpdateError('Please enter a valid date and time for this appointment.')
      return
    }

    if (!allowedEditStatuses.includes(editForm.status)) {
      setUpdateError(
        `Cannot change a ${selectedAppointment?.status || 'current'} appointment to ${editForm.status}.`
      )
      return
    }

    setUpdatingId(selectedAppointmentId)
    try {
      await updateAppointment(selectedAppointmentId, {
        appointment_date: parsedDate.toISOString(),
        session_mode: editForm.session_mode,
        status: editForm.status,
        notes: editForm.notes,
      })
      setSelectedAppointmentId('')
      setUpdateSuccess('Appointment updated in Supabase.')
      await loadScheduleData()
    } catch (err) {
      setUpdateError(err?.message || 'Unable to update appointment.')
    } finally {
      setUpdatingId(null)
    }
  }

  if (isConfigured && !isVerified) {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="Clinical Schedule & Appointments"
          subtitle="Manage telehealth and in-clinic visits with assigned patients"
        />
        <Card className="border-slate-200/90 bg-slate-50/50">
          <CardBody className="flex flex-col items-center justify-center py-12 text-center">
            <Lock className="h-7 w-7 text-slate-500" />
            <h3 className="mt-3 font-display text-lg font-semibold text-slate-900">
              Schedule Locked Until License Verification
            </h3>
            <p className="mt-1 max-w-md text-xs text-slate-600">
              Your therapist license status is <strong>{resolvedStatus}</strong>. Appointment
              scheduling unlocks once an administrator verifies your credentials.
            </p>
            <Link to={ROUTES.THERAPIST_DASHBOARD} className="mt-4">
              <Button variant="secondary" size="md">
                Back to Overview
              </Button>
            </Link>
          </CardBody>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Clinical Schedule & Appointments"
        subtitle="Schedule new occupational therapy visits for assigned patients and manage session status."
        action={
          <Button
            variant="secondary"
            size="md"
            onClick={loadScheduleData}
            disabled={loading || !isConfigured}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh Schedule
          </Button>
        }
      />

      {!isConfigured && (
        <IntegrationBanner
          mode="supabase"
          title="Supabase Not Configured"
          description="Connect VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to schedule and manage live appointments."
        />
      )}

      {error && (
        <AlertBanner variant="error" message={error} onRetry={loadScheduleData} />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Schedule New Appointment & Update Panel */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader
              title="Schedule Appointment"
              subtitle="Book a telehealth or in-clinic session for an assigned patient"
            />
            <CardBody>
              {assignedPatients.length === 0 ? (
                <div className="rounded-xl border border-dashed border-amber-200 bg-amber-50/50 px-4 py-6 text-center">
                  <CalendarClock className="mx-auto h-6 w-6 text-amber-500" />
                  <p className="mt-2 text-sm font-semibold text-amber-950">
                    No assigned patients found
                  </p>
                  <p className="mt-1 text-xs text-amber-800">
                    Ask an administrator to assign patients to your care team before scheduling
                    appointments.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleCreateAppointment} className="space-y-4">
                  {createError && (
                    <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {createError}
                    </p>
                  )}
                  {createSuccess && (
                    <p className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      {createSuccess}
                    </p>
                  )}

                  <InputField
                    id="schedule-patient"
                    as="select"
                    label="Assigned Patient *"
                    value={createForm.patient_id}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, patient_id: e.target.value }))
                    }
                    options={assignedPatients.map((p) => ({
                      value: p.patient_id,
                      label: `${p.full_name}${p.rehab_focus ? ` (${p.rehab_focus})` : ''}`,
                    }))}
                  />

                  <InputField
                    id="schedule-datetime"
                    type="datetime-local"
                    label="Date & Time *"
                    value={createForm.appointment_date}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, appointment_date: e.target.value }))
                    }
                    required
                  />

                  <InputField
                    id="schedule-mode"
                    as="select"
                    label="Session Mode *"
                    value={createForm.session_mode}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, session_mode: e.target.value }))
                    }
                    options={SESSION_MODES}
                  />

                  <InputField
                    id="schedule-notes"
                    as="textarea"
                    label="Session Notes (Optional)"
                    placeholder="e.g., Hand range-of-motion reassessment and home program review..."
                    value={createForm.notes}
                    onChange={(e) =>
                      setCreateForm((prev) => ({ ...prev, notes: e.target.value }))
                    }
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    className="w-full"
                    disabled={creating || !isConfigured}
                  >
                    {creating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    {creating ? 'Scheduling...' : 'Create Appointment'}
                  </Button>
                </form>
              )}
            </CardBody>
          </Card>

          {/* Reschedule / Edit Appointment Card */}
          <Card>
            <CardHeader
              title="Reschedule or Update Appointment"
              subtitle="Select an appointment to change date, mode, status, or clinical notes"
            />
            <CardBody className="space-y-4">
              {updateError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {updateError}
                </p>
              )}
              {updateSuccess && (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  {updateSuccess}
                </p>
              )}

              {appointments.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No appointments available to update yet.
                </p>
              ) : (
                <>
                  <InputField
                    id="select-appointment-edit"
                    as="select"
                    label="Select Appointment"
                    value={selectedAppointmentId}
                    onChange={(e) => handleSelectForEdit(e.target.value)}
                    options={[
                      { value: '', label: 'Choose an appointment to edit...' },
                      ...appointments.map((appt) => ({
                        value: appt.id,
                        label: formatAppointmentOptionLabel(appt),
                      })),
                    ]}
                  />

                  {selectedAppointmentId && (
                    <form onSubmit={handleSaveReschedule} className="space-y-3 border-t border-slate-100 pt-3">
                      {selectedAppointmentReadOnly && (
                        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                          {selectedAppointment?.status === 'cancelled'
                            ? 'Cancelled appointments cannot be reopened or modified. Schedule a new appointment above.'
                            : 'Completed appointments without an active patient-therapist link are read-only.'}
                        </p>
                      )}

                      <InputField
                        id="edit-appt-datetime"
                        type="datetime-local"
                        label="New Date & Time"
                        value={editForm.appointment_date}
                        onChange={(e) =>
                          setEditForm((prev) => ({
                            ...prev,
                            appointment_date: e.target.value,
                          }))
                        }
                        disabled={selectedAppointmentReadOnly}
                        required
                      />

                      <div className="grid grid-cols-2 gap-3">
                        <InputField
                          id="edit-appt-mode"
                          as="select"
                          label="Mode"
                          value={editForm.session_mode}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, session_mode: e.target.value }))
                          }
                          disabled={selectedAppointmentReadOnly}
                          options={SESSION_MODES}
                        />
                        <InputField
                          id="edit-appt-status"
                          as="select"
                          label="Status"
                          value={editForm.status}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, status: e.target.value }))
                          }
                          disabled={selectedAppointmentReadOnly || allowedEditStatuses.length <= 1}
                          options={allowedEditStatuses}
                        />
                      </div>

                      <InputField
                        id="edit-appt-notes"
                        as="textarea"
                        label="Notes"
                        value={editForm.notes}
                        onChange={(e) =>
                          setEditForm((prev) => ({ ...prev, notes: e.target.value }))
                        }
                        disabled={selectedAppointmentReadOnly}
                      />

                      <div className="flex justify-end gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedAppointmentId('')}
                          disabled={Boolean(updatingId)}
                        >
                          <X className="h-3.5 w-3.5" />
                          Close
                        </Button>
                        <Button
                          type="submit"
                          variant="teal"
                          size="sm"
                          disabled={Boolean(updatingId) || selectedAppointmentReadOnly}
                        >
                          {updatingId ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Save className="h-3.5 w-3.5" />
                          )}
                          Save Update
                        </Button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Right: Appointments List */}
        <div className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-3">
            <div className="flex flex-wrap gap-1.5">
              {['All', ...APPOINTMENT_STATUSES].map((status) => {
                const active = statusFilter === status
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                      active
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {status}
                  </button>
                )
              })}
            </div>
            <Badge tone="blue">{filteredAppointments.length} Appointments</Badge>
          </div>

          <AppointmentsCard
            appointments={filteredAppointments}
            loading={loading}
            role={ROLES.THERAPIST}
            onRefresh={isConfigured ? loadScheduleData : undefined}
            onUpdateStatus={handleQuickStatusUpdate}
            onReschedule={(appt) => handleSelectForEdit(appt.id)}
            updatingId={updatingId}
            title="Your Clinical Appointments"
            subtitle="Mark visits completed, cancel, or reschedule active appointments"
            emptyMessage="No appointments match the selected filter."
            action={
              reschedulableAppointments.length > 0 && !selectedAppointmentId ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleSelectForEdit(reschedulableAppointments[0].id)}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Reschedule
                </Button>
              ) : null
            }
          />
        </div>
      </div>
    </div>
  )
}

export default TherapistSchedulePage
