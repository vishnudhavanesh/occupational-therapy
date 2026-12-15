import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Activity, BarChart3, PieChart as PieChartIcon, TrendingUp } from 'lucide-react'
import { summarizePatientMetrics } from '../../services/patientManagementService'
import { Badge } from '../ui/Badge'
import { Card, CardBody, CardHeader } from '../ui/Card'

const TIMEFRAMES = [
  { id: 'daily', label: 'Daily (7d)' },
  { id: 'weekly', label: 'Weekly (4w)' },
  { id: 'monthly', label: 'Monthly (6m)' },
]

function ChartEmptyState({ icon: Icon, title, description }) {
  return (
    <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 text-center">
      <Icon className="h-7 w-7 text-slate-300" />
      <p className="mt-2 text-sm font-semibold text-slate-700">{title}</p>
      <p className="mt-1 max-w-xs text-xs text-slate-500">{description}</p>
    </div>
  )
}

export function ProgressChartsPanel({
  metrics = null,
  assignments = [],
  sessions = [],
  progressRows = [],
  title = 'Rehabilitation Progress Analytics',
  className = '',
}) {
  const [timeframe, setTimeframe] = useState('daily')

  const resolvedMetrics = useMemo(
    () => metrics || summarizePatientMetrics(assignments, sessions, progressRows),
    [metrics, assignments, sessions, progressRows]
  )

  const completionSeries =
    timeframe === 'weekly'
      ? resolvedMetrics.weeklySeries
      : timeframe === 'monthly'
        ? resolvedMetrics.monthlySeries
        : resolvedMetrics.dailySeries

  const nonZeroBreakdown = resolvedMetrics.assignmentBreakdown.filter((item) => item.value > 0)
  const hasSessions = resolvedMetrics.totalSessions > 0
  const hasAssignments = resolvedMetrics.totalAssignments > 0
  const hasTrajectory = resolvedMetrics.progressTrajectory.length > 0

  return (
    <div className={`space-y-6 ${className}`}>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* (a) Daily / Weekly / Monthly Session Completions */}
        <Card className="lg:col-span-7">
          <CardHeader
            title={title}
            subtitle="Completed and logged home exercise sessions from Supabase"
            action={
                <div
                  role="group"
                  aria-label="Chart timeframe"
                  className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
                >
                  {TIMEFRAMES.map((item) => {
                    const active = timeframe === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setTimeframe(item.id)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                          active
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    )
                  })}
                </div>
            }
          />
          <CardBody>
            {!hasSessions ? (
              <ChartEmptyState
                icon={BarChart3}
                title="No exercise sessions logged yet"
                description="Once exercise sessions are logged, daily, weekly, and monthly completion activity will appear here."
              />
            ) : (
              <div
                role="region"
                aria-label={`${title} bar chart`}
                className="h-64 w-full min-w-0"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={completionSeries}
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '0.75rem',
                        borderColor: '#e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="sessions"
                      name="Logged Sessions"
                      fill="#bae6fd"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="completed"
                      name="Completed"
                      fill="#0d9488"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        {/* (b) Assignment Status Breakdown */}
        <Card className="lg:col-span-5">
          <CardHeader
            title="Assignment Status Breakdown"
            subtitle="Completed vs pending and active exercise assignments"
            action={
              <Badge tone="teal">
                {resolvedMetrics.completedAssignmentsCount}/{resolvedMetrics.totalAssignments} Done
              </Badge>
            }
          />
          <CardBody>
            {!hasAssignments || nonZeroBreakdown.length === 0 ? (
              <ChartEmptyState
                icon={PieChartIcon}
                title="No exercise assignments yet"
                description="Assigned exercises and their completion statuses will appear here once prescribed by a therapist."
              />
            ) : (
              <div className="space-y-4">
                <div
                  role="region"
                  aria-label="Assignment status breakdown chart"
                  className="h-52 w-full min-w-0"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={nonZeroBreakdown}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        {nonZeroBreakdown.map((entry) => (
                          <Cell key={entry.status} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          borderRadius: '0.75rem',
                          borderColor: '#e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {nonZeroBreakdown.map((item) => (
                    <div
                      key={item.status}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5"
                    >
                      <span className="flex items-center gap-2 font-medium text-slate-700">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.name}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* (c) Progress Percentage Trajectory */}
      <Card>
        <CardHeader
          title="Progress Percentage Trajectory"
          subtitle="Recorded repetition completion percentage across logged sessions"
          action={
            hasTrajectory ? (
              <Badge tone="blue">
                <TrendingUp className="h-3.5 w-3.5" />
                Avg {resolvedMetrics.averageProgressPercentage}%
              </Badge>
            ) : null
          }
        />
        <CardBody>
          {!hasTrajectory ? (
            <ChartEmptyState
              icon={Activity}
              title="No progress milestones recorded yet"
              description="Each logged exercise session automatically records a progress entry here based on completed repetitions."
            />
          ) : (
            <div
              role="region"
              aria-label="Progress percentage trajectory chart"
              className="h-60 w-full min-w-0"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={resolvedMetrics.progressTrajectory}
                  margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="rehabProgressFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0284c7" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(val) => `${val}%`}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [`${value}%`, 'Completion']}
                    labelFormatter={(label, payload) => {
                      const item = payload?.[0]?.payload
                      return item?.exerciseTitle ? `${label} • ${item.exerciseTitle}` : label
                    }}
                    contentStyle={{
                      borderRadius: '0.75rem',
                      borderColor: '#e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="progress_percentage"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    fill="url(#rehabProgressFill)"
                    activeDot={{ r: 5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
