import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Calendar,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Dumbbell,
  Loader2,
  RefreshCw,
  TrendingUp,
} from 'lucide-react'
import { ProgressChartsPanel } from '../../components/rehab/ProgressChartsPanel'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { IntegrationBanner } from '../../components/ui/IntegrationBanner'
import { SectionHeader } from '../../components/ui/SectionHeader'
import { useAuth } from '../../context/AuthContext'
import { ROUTES } from '../../lib/constants'
import {
  getAssignmentsForPatient,
  getExerciseSessionsForPatient,
  getPatientProgress,
  summarizePatientMetrics,
} from '../../services/patientManagementService'

function formatDateTime(dateString) {
  if (!dateString) return 'Date unavailable'
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return dateString
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function formatDifficulty(value) {
  if (!value) return 'Standard'
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function PatientProgressPage() {
  const { user, isConfigured } = useAuth()

  const [assignments, setAssignments] = useState([])
  const [sessions, setSessions] = useState([])
  const [progressRows, setProgressRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const loadProgressData = useCallback(async () => {
    if (!isConfigured || !user?.id) {
      setAssignments([])
      setSessions([])
      setProgressRows([])
      return
    }

    setLoading(true)
    setError('')
    try {
      const [patientAssignments, patientSessions, patientProgress] = await Promise.all([
        getAssignmentsForPatient(user.id),
        getExerciseSessionsForPatient(user.id),
        getPatientProgress(user.id),
      ])
      setAssignments(patientAssignments)
      setSessions(patientSessions)
      setProgressRows(patientProgress)
    } catch (err) {
      setError(err?.message || 'Unable to load your rehabilitation progress records.')
    } finally {
      setLoading(false)
    }
  }, [isConfigured, user?.id])

  useEffect(() => {
    loadProgressData()
  }, [loadProgressData])

  const metrics = useMemo(
    () => summarizePatientMetrics(assignments, sessions, progressRows),
    [assignments, sessions, progressRows]
  )

  const orderedProgressHistory = useMemo(
    () =>
      [...progressRows].sort(
        (a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()
      ),
    [progressRows]
  )

  const totalNonCancelled = Math.max(
    0,
    metrics.totalAssignments - metrics.cancelledAssignmentsCount
  )
  const assignmentCompletionPct =
    totalNonCancelled > 0
      ? Math.round((metrics.completedAssignmentsCount / totalNonCancelled) * 100)
      : 0

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Rehabilitation Progress & Analytics"
        subtitle="Monitor daily, weekly, and monthly exercise completions, assignment adherence, and milestone progress."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link to={ROUTES.PATIENT_PROGRAM}>
              <Button variant="teal" size="lg">
                <Dumbbell className="h-4 w-4" />
                My Program
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="lg"
              onClick={loadProgressData}
              disabled={loading || !isConfigured}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        }
      />

      {!isConfigured && (
        <IntegrationBanner
          mode="supabase"
          title="Supabase Configuration Pending"
          description="Connect your Supabase project in .env to view real-time completion charts and progress history."
        />
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="md" onClick={loadProgressData}>
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white py-16 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
          Loading your progress analytics...
        </div>
      ) : (
        <>
          {/* Daily, Weekly, and Monthly Completion Summary Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card>
              <CardBody className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Daily Completion (Today)
                    </p>
                    <p className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
                      {metrics.dailyCompletedCount}
                      <span className="ml-1.5 text-base font-medium text-slate-500">
                        completed
                      </span>
                    </p>
                  </div>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                    <Calendar className="h-5 w-5" />
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  {metrics.dailySessionsCount} session{metrics.dailySessionsCount === 1 ? '' : 's'}{' '}
                  logged today • {metrics.todayCompletedCount} of {metrics.todayAssignmentsCount}{' '}
                  scheduled assignments done
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Weekly Summary (7 Days)
                    </p>
                    <p className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
                      {metrics.weeklyCompletionRate}%
                      <span className="ml-1.5 text-base font-medium text-slate-500">
                        adherence
                      </span>
                    </p>
                  </div>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                    <CalendarDays className="h-5 w-5" />
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  {metrics.weeklyCompletedCount} completed out of {metrics.weeklySessionsCount}{' '}
                  logged session{metrics.weeklySessionsCount === 1 ? '' : 's'} in the past 7 days
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Monthly Summary (30 Days)
                    </p>
                    <p className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums">
                      {metrics.monthlyCompletedCount}
                      <span className="ml-1.5 text-base font-medium text-slate-500">
                        completed
                      </span>
                    </p>
                  </div>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <CalendarRange className="h-5 w-5" />
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  {metrics.monthlySessionsCount} session{metrics.monthlySessionsCount === 1 ? '' : 's'}{' '}
                  in 30 days • {metrics.totalMinutesCompleted} total active minutes
                </p>
              </CardBody>
            </Card>
          </div>

          {/* Completed vs Pending Assignments Breakdown */}
          <Card>
            <CardHeader
              title="Completed vs Pending Assignments Breakdown"
              subtitle="Overview of your prescribed rehabilitation assignments by current status"
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="teal">
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    {metrics.completedAssignmentsCount} Completed
                  </Badge>
                  <Badge tone="blue">
                    {metrics.pendingAssignmentsCount} Pending / In Progress
                  </Badge>
                </div>
              }
            />
            <CardBody className="space-y-5">
              {metrics.totalAssignments === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-5 py-8 text-center">
                  <ClipboardCheck className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-2.5 text-sm font-semibold text-slate-800">
                    No therapist assignments recorded yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Once your occupational therapist prescribes exercises, your completed vs pending
                    breakdown will update automatically.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-700">
                        Overall Active Assignment Completion
                      </span>
                      <span className="font-bold text-teal-700 tabular-nums">
                        {metrics.completedAssignmentsCount} of {totalNonCancelled} active
                        assignments ({assignmentCompletionPct}%)
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-teal-600 transition-all duration-300"
                        style={{ width: `${assignmentCompletionPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {metrics.assignmentBreakdown.map((item) => {
                      const pct =
                        metrics.totalAssignments > 0
                          ? Math.round((item.value / metrics.totalAssignments) * 100)
                          : 0
                      return (
                        <div
                          key={item.status}
                          className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: item.color }}
                              />
                              {item.name}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                              {pct}%
                            </span>
                          </div>
                          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
                            {item.value}
                          </p>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </CardBody>
          </Card>

          {/* Recharts Analytics Panel */}
          <ProgressChartsPanel
            metrics={metrics}
            assignments={assignments}
            sessions={sessions}
            progressRows={progressRows}
            title="Session Completion Analytics"
          />

          {/* Progress Record History Table */}
          <Card>
            <CardHeader
              title="Progress Record History"
              subtitle="Chronological milestone entries automatically generated from your logged exercise sessions"
              action={
                <div className="flex items-center gap-2">
                  <Badge tone="blue">
                    <TrendingUp className="h-3.5 w-3.5" />
                    Avg {metrics.averageProgressPercentage}%
                  </Badge>
                  <Link to={ROUTES.PATIENT_SESSIONS}>
                    <Button variant="ghost" size="sm">
                      Session Logs
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              }
            />
            <CardBody>
              {orderedProgressHistory.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-5 py-10 text-center">
                  <Activity className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-3 text-base font-semibold text-slate-800">
                    No progress records logged yet
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                    Complete an exercise session in My Program to record your repetition percentage
                    and build your recovery timeline.
                  </p>
                  <div className="mt-5">
                    <Link to={ROUTES.PATIENT_PROGRAM}>
                      <Button variant="teal" size="lg">
                        <Dumbbell className="h-4 w-4" />
                        Start an Exercise
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 pr-4">Recorded At</th>
                        <th className="px-4 py-3">Exercise</th>
                        <th className="px-4 py-3">Category & Level</th>
                        <th className="px-4 py-3">Source</th>
                        <th className="py-3 pl-4 text-right">Completion</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orderedProgressHistory.map((row) => {
                        const pct = Math.min(
                          100,
                          Math.max(0, Math.round(Number(row.progress_percentage) || 0))
                        )
                        return (
                          <tr key={row.id} className="hover:bg-slate-50/70">
                            <td className="py-3.5 pr-4 text-xs font-medium text-slate-600 whitespace-nowrap">
                              {formatDateTime(row.recorded_at)}
                            </td>
                            <td className="px-4 py-3.5">
                              <Link
                                to={
                                  row.assignment_id
                                    ? `/patient/exercises/${row.exercise_id}?assignmentId=${row.assignment_id}`
                                    : `/patient/exercises/${row.exercise_id}`
                                }
                                className="font-semibold text-slate-900 hover:text-teal-700 hover:underline"
                              >
                                {row.exercise?.title || 'Rehabilitation Exercise'}
                              </Link>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {row.exercise?.category && (
                                  <Badge tone="slate">{row.exercise.category}</Badge>
                                )}
                                {row.exercise?.difficulty && (
                                  <Badge tone="blue">
                                    {formatDifficulty(row.exercise.difficulty)}
                                  </Badge>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <Badge tone={row.assignment_id ? 'teal' : 'slate'}>
                                {row.assignment_id ? (
                                  <>
                                    <CheckCircle2 className="h-3 w-3" />
                                    Assigned
                                  </>
                                ) : (
                                  'Self-Guided'
                                )}
                              </Badge>
                            </td>
                            <td className="py-3.5 pl-4 text-right">
                              <div className="inline-flex items-center justify-end gap-2.5">
                                <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                                  <div
                                    className={`h-full rounded-full ${
                                      pct >= 100 ? 'bg-emerald-600' : 'bg-sky-600'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="w-10 font-semibold text-slate-900 tabular-nums">
                                  {pct}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>
        </>
      )}
    </div>
  )
}

export default PatientProgressPage
