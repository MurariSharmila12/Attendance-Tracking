import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Calendar,
  CheckSquare,
  Download,
  ExternalLink,
  Filter,
  Flame,
  RotateCcw,
  Search,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../../components/layout/AppShell';
import { CardSkeleton, ErrorState } from '../../components/common/Feedback';
import { MonthlyStackedChart, TodayDonutChart } from '../../components/charts/AttendanceCharts';
import { api, extractErrorMessage } from '../../services/api';
import { formatReadableDate } from '../../utils/date';

interface Overview {
  present: number;
  absent: number;
  late: number;
  on_leave: number;
  unmarked: number;
  total: number;
}

interface DashboardMini {
  is_today_working_day: boolean;
  latest_working_date: string;
  latest_working_day_overview: Overview;
  today_overview: Overview;
  monthly_overview: {
    year: number;
    month: number;
    series: Array<{ week: string; present: number; absent: number; late: number; on_leave: number }>;
  };
}

interface HeatmapDay {
  date: string;
  weekday: string;
  status_type: 'working' | 'holiday' | 'non_working' | 'future' | 'unsubmitted';
  percentage: number | null;
  present: number;
  absent: number;
  late: number;
  approved_leave: number;
  unresolved: number;
}

interface LearnerAttentionRow {
  learner_id: number;
  learner_code: string;
  learner_name: string;
  batch_id: number;
  batch_name: string;
  attendance_percentage: number;
  percentage_display: string;
  absent_days: number;
  late_days: number;
  countable_days: number;
  recent_trend: 'up' | 'down' | 'stable';
  status: 'on_track' | 'needs_attention' | 'critical';
}

interface AnalyticsPayload {
  period: { start_date: string; end_date: string; prev_start_date: string; prev_end_date: string };
  filters: {
    courses: Array<{ id: number; name: string }>;
    batches: Array<{ id: number; name: string; course_id: number }>;
  };
  cards: {
    attendance_rate: {
      percentage: number | null;
      percentage_display: string;
      prev_percentage: number | null;
      delta_pp: number | null;
      countable_days: number;
    };
    below_target: {
      count: number;
      total_eligible: number;
      percent_of_eligible: number;
      target_percent: number;
      critical_percent: number;
    };
    best_batch: {
      batch_id: number;
      batch_name: string;
      percentage_display: string;
      eligible_learners: number;
      is_single_batch?: boolean;
    } | null;
    submission_status: {
      expected_submissions: number;
      completed_submissions: number;
      pending_submissions: number;
    };
  };
  trend_comparison: {
    series: Array<{ label: string; current_pct: number | null; previous_pct: number | null }>;
    summary: string | null;
  };
  heatmap: { view: 'month' | '3m' | 'year'; days: HeatmapDay[] };
  day_of_week: {
    series: Array<{
      day_of_week: number;
      day_name: string;
      short_name: string;
      attendance_percentage: number | null;
      eligible_days: number;
    }>;
    highest_day: { day_name: string; attendance_percentage: number } | null;
    lowest_day: { day_name: string; attendance_percentage: number } | null;
  };
  learners_attention: LearnerAttentionRow[];
  insights: Array<{
    id: string;
    tone: string;
    title: string;
    description: string;
    action_label: string;
    action_url: string;
  }>;
}

type DatePreset = 'today' | '7d' | '30d' | 'this_month' | 'prev_month' | 'custom';
type AnalyticsTab = 'overview' | 'patterns' | 'monitoring';

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getHeatmapCellClass(day: HeatmapDay): string {
  if (day.status_type === 'future') return 'bg-slate-50 border border-slate-200/70 text-slate-300';
  if (day.status_type === 'holiday') return 'bg-slate-200 border border-slate-300 text-slate-600';
  if (day.status_type === 'non_working') return 'bg-slate-100 border border-slate-200 text-slate-400';
  if (day.status_type === 'unsubmitted') return 'bg-white border-2 border-dashed border-amber-400 text-amber-700';
  const pct = day.percentage;
  if (pct === null) return 'bg-slate-100 border border-slate-200 text-slate-400';
  if (pct >= 90) return 'bg-[#15803D] text-white border border-[#166534]';
  if (pct >= 80) return 'bg-[#22C55E] text-white border border-[#16A34A]';
  if (pct >= 75) return 'bg-[#86EFAC] text-[#14532D] border border-[#4ADE80]';
  if (pct >= 60) return 'bg-[#FCD34D] text-[#78350F] border border-[#F59E0B]';
  return 'bg-[#FCA5A5] text-[#7F1D1D] border border-[#EF4444]';
}

export const AttendanceAnalyticsPage: React.FC = () => {
  const navigate = useNavigate();
  const now = new Date();
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('overview');
  const [preset, setPreset] = useState<DatePreset>('30d');
  const [customStart, setCustomStart] = useState(() => isoDate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [customEnd, setCustomEnd] = useState(() => isoDate(now));
  const [courseId, setCourseId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [selMonth, setSelMonth] = useState(now.getMonth() + 1);
  const [selYear, setSelYear] = useState(now.getFullYear());
  const [heatmapView, setHeatmapView] = useState<'month' | '3m' | 'year'>('month');
  const [compareMode, setCompareMode] = useState<'prev_period' | 'prev_month' | 'prev_week'>('prev_period');
  const [showLatestWorking, setShowLatestWorking] = useState(true);
  const [hoveredDay, setHoveredDay] = useState<HeatmapDay | null>(null);

  // Learner Monitoring state
  const [learnerSearch, setLearnerSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'on_track' | 'needs_attention' | 'critical'>('all');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  const { startDate, endDate } = useMemo(() => {
    const today = new Date();
    if (preset === 'today') {
      const s = isoDate(today);
      return { startDate: s, endDate: s };
    }
    if (preset === '7d') {
      const st = new Date(today);
      st.setDate(st.getDate() - 6);
      return { startDate: isoDate(st), endDate: isoDate(today) };
    }
    if (preset === 'this_month') {
      return {
        startDate: isoDate(new Date(today.getFullYear(), today.getMonth(), 1)),
        endDate: isoDate(today),
      };
    }
    if (preset === 'prev_month') {
      const pm = today.getMonth() === 0 ? 11 : today.getMonth() - 1;
      const py = today.getMonth() === 0 ? today.getFullYear() - 1 : today.getFullYear();
      return {
        startDate: isoDate(new Date(py, pm, 1)),
        endDate: isoDate(new Date(py, pm + 1, 0)),
      };
    }
    if (preset === 'custom') {
      return { startDate: customStart, endDate: customEnd };
    }
    const st = new Date(today);
    st.setDate(st.getDate() - 29);
    return { startDate: isoDate(st), endDate: isoDate(today) };
  }, [preset, customStart, customEnd]);

  const { data: dashMini } = useQuery({
    queryKey: ['admin-dashboard', '30d', selMonth, selYear],
    queryFn: async () =>
      (await api.get<DashboardMini>(`/dashboard/admin?trend_range=30d&month=${selMonth}&year=${selYear}`)).data,
  });

  const {
    data: analytics,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['admin-analytics', startDate, endDate, batchId, courseId, selMonth, selYear, heatmapView, compareMode],
    queryFn: async () => {
      const p = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        month: String(selMonth),
        year: String(selYear),
        heatmap_view: heatmapView,
        compare_mode: compareMode,
      });
      if (batchId) p.set('batch_id', batchId);
      if (courseId) p.set('course_id', courseId);
      return (await api.get<AnalyticsPayload>(`/dashboard/admin/analytics?${p}`)).data;
    },
  });

  const filteredBatches = useMemo(() => {
    const all = analytics?.filters.batches || [];
    if (!courseId) return all;
    return all.filter((b) => String(b.course_id) === courseId);
  }, [analytics, courseId]);

  const monitoredLearners = useMemo(() => {
    const raw = analytics?.learners_attention || [];
    const q = learnerSearch.trim().toLowerCase();
    const list = raw.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (q && !r.learner_name.toLowerCase().includes(q) && !r.learner_code.toLowerCase().includes(q)) return false;
      return true;
    });
    list.sort((a, b) => (sortAsc ? a.attendance_percentage - b.attendance_percentage : b.attendance_percentage - a.attendance_percentage));
    return list;
  }, [analytics, learnerSearch, statusFilter, sortAsc]);

  const pageSize = 10;
  const pagedLearners = monitoredLearners.slice((page - 1) * pageSize, page * pageSize);
  const totalPages = Math.max(1, Math.ceil(monitoredLearners.length / pageSize));

  const handleResetFilters = () => {
    setPreset('30d');
    setCourseId('');
    setBatchId('');
    setSelMonth(now.getMonth() + 1);
    setSelYear(now.getFullYear());
    setHeatmapView('month');
    setCompareMode('prev_period');
    setLearnerSearch('');
    setStatusFilter('all');
    setPage(1);
  };

  const handleExportCsv = () => {
    const rows = monitoredLearners;
    const headers = ['Learner ID', 'Learner Name', 'Batch', 'Attendance %', 'Absent Days', 'Late Days', 'Countable Days', 'Status'];
    const csvLines = [
      headers.join(','),
      ...rows.map((r) =>
        [
          r.learner_code,
          `"${r.learner_name.replace(/"/g, '""')}"`,
          `"${r.batch_name.replace(/"/g, '""')}"`,
          r.percentage_display,
          r.absent_days,
          r.late_days,
          r.countable_days,
          r.status,
        ].join(',')
      ),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance-analytics-${startDate}-to-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const breadcrumbs = [{ label: 'Reports' }, { label: 'Attendance Analytics' }];

  if (isLoading && !analytics) {
    return (
      <AppShell title="Attendance Analytics" breadcrumbs={breadcrumbs}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} rows={1} />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <CardSkeleton rows={4} />
          <CardSkeleton rows={4} />
        </div>
      </AppShell>
    );
  }

  if (isError || !analytics) {
    return (
      <AppShell title="Attendance Analytics" breadcrumbs={breadcrumbs}>
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      </AppShell>
    );
  }

  const { cards, trend_comparison, heatmap, day_of_week, insights } = analytics;
  const useLatest = dashMini ? !dashMini.is_today_working_day && showLatestWorking : false;

  return (
    <AppShell title="Attendance Analytics" breadcrumbs={breadcrumbs}>
      {/* Filter Toolbar */}
      <div className="card-surface p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy mr-1">
            <Filter className="h-3.5 w-3.5 text-[#13B5B1]" /> Filters
          </span>
          <select
            aria-label="Filter by Course"
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              setBatchId('');
              setPage(1);
            }}
            className="h-9 rounded-lg border border-borderSoft px-2.5 text-xs bg-white text-ink"
          >
            <option value="">All Courses</option>
            {analytics.filters.courses.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          <select
            aria-label="Filter by Batch"
            value={batchId}
            onChange={(e) => {
              setBatchId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-borderSoft px-2.5 text-xs bg-white text-ink"
          >
            <option value="">All Batches</option>
            {filteredBatches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>

          <select
            aria-label="Date Range Preset"
            value={preset}
            onChange={(e) => setPreset(e.target.value as DatePreset)}
            className="h-9 rounded-lg border border-borderSoft px-2.5 text-xs bg-white text-ink"
          >
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="this_month">This Month</option>
            <option value="prev_month">Previous Month</option>
            <option value="custom">Custom Date Range</option>
          </select>

          {preset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                aria-label="Custom Start Date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-9 rounded-lg border border-borderSoft px-2 text-xs bg-white"
              />
              <span className="text-xs text-muted">to</span>
              <input
                type="date"
                aria-label="Custom End Date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-9 rounded-lg border border-borderSoft px-2 text-xs bg-white"
              />
            </div>
          )}

          <select
            aria-label="Select Month"
            value={selMonth}
            onChange={(e) => setSelMonth(Number(e.target.value))}
            className="h-9 rounded-lg border border-borderSoft px-2.5 text-xs bg-white text-ink"
          >
            {Array.from({ length: 12 }, (_, idx) => (
              <option key={idx + 1} value={idx + 1}>
                {new Date(2026, idx, 1).toLocaleString('en-IN', { month: 'short' })}
              </option>
            ))}
          </select>
          <select
            aria-label="Select Year"
            value={selYear}
            onChange={(e) => setSelYear(Number(e.target.value))}
            className="h-9 rounded-lg border border-borderSoft px-2.5 text-xs bg-white text-ink"
          >
            {[selYear - 1, selYear, selYear + 1].map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-borderSoft bg-white px-3 text-xs font-medium text-ink hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-[#1D2B7B] px-3 text-xs font-semibold text-white hover:bg-[#162361]"
          >
            <Download className="h-3.5 w-3.5" /> Export Report
          </button>
        </div>
      </div>

      {/* 4 Insight Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="card-surface p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Attendance Rate</p>
              <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums">{cards.attendance_rate.percentage_display}</p>
              <p className="mt-1 text-xs flex items-center gap-1 text-muted">
                {cards.attendance_rate.delta_pp !== null ? (
                  <>
                    {cards.attendance_rate.delta_pp >= 0 ? (
                      <ArrowUpRight className="h-3.5 w-3.5 text-[#16A34A]" />
                    ) : (
                      <ArrowDownRight className="h-3.5 w-3.5 text-[#DC2626]" />
                    )}
                    <span className={cards.attendance_rate.delta_pp >= 0 ? 'text-[#16A34A] font-medium' : 'text-[#DC2626] font-medium'}>
                      {cards.attendance_rate.delta_pp >= 0 ? '+' : ''}
                      {cards.attendance_rate.delta_pp.toFixed(2)} pp
                    </span>{' '}
                    vs prior period
                  </>
                ) : (
                  'Selected period'
                )}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-50 flex items-center justify-center text-[#1D2B7B]">
              <BarChart3 className="h-5 w-5" />
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('needs_attention');
            setActiveTab('monitoring');
          }}
          className="card-surface p-4 text-left hover:border-[#1D2B7B]/40 hover:shadow-md transition"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Learners Below Target</p>
              <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums">{cards.below_target.count}</p>
              <p className="mt-1 text-xs text-muted">
                {cards.below_target.percent_of_eligible}% of {cards.below_target.total_eligible} eligible (&lt;{cards.below_target.target_percent}%)
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-red-50 flex items-center justify-center text-[#DC2626]">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>
        </button>

        <div className="card-surface p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {cards.best_batch?.is_single_batch ? 'Selected Batch Performance' : 'Best Performing Batch'}
              </p>
              <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums">
                {cards.best_batch?.percentage_display || 'N/A'}
              </p>
              <p className="mt-1 text-xs text-muted truncate">
                {cards.best_batch
                  ? `${cards.best_batch.batch_name} · ${cards.best_batch.eligible_learners} learners`
                  : 'No eligible records'}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-teal-50 flex items-center justify-center text-[#0D9488] shrink-0">
              <Award className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Submission Status</p>
              <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums">
                {cards.submission_status.completed_submissions} / {cards.submission_status.expected_submissions}
              </p>
              <p className="mt-1 text-xs text-muted">
                {cards.submission_status.pending_submissions} batch-day(s) awaiting submission
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 flex items-center justify-center text-[#16A34A]">
              <CheckSquare className="h-5 w-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-borderSoft pb-1" role="tablist" aria-label="Analytics sections">
        {[
          { id: 'overview', label: 'Overview & Comparison' },
          { id: 'patterns', label: 'Heatmap & Weekday Patterns' },
          { id: 'monitoring', label: `Learners Requiring Attention (${monitoredLearners.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id as AnalyticsTab)}
            className={`px-4 py-2 rounded-t-lg text-xs font-semibold transition border-b-2 ${
              activeTab === tab.id
                ? 'border-[#1D2B7B] text-[#1D2B7B] bg-white'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Overview & Trend Comparison */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 card-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-ink">Attendance Trend Comparison</h3>
                  <p className="text-xs text-muted">
                    {trend_comparison.summary || 'Current period vs previous equivalent period'}
                  </p>
                </div>
                <select
                  aria-label="Comparison Period"
                  value={compareMode}
                  onChange={(e) => setCompareMode(e.target.value as 'prev_period' | 'prev_month' | 'prev_week')}
                  className="h-8 rounded-lg border border-borderSoft px-2 text-xs bg-white"
                >
                  <option value="prev_period">vs Previous Period</option>
                  <option value="prev_month">vs Previous Month</option>
                  <option value="prev_week">vs Previous Week</option>
                </select>
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trend_comparison.series} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} unit="%" />
                    <Tooltip formatter={(val: unknown) => (val !== null && val !== undefined ? `${val}%` : 'N/A')} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line
                      type="monotone"
                      dataKey="current_pct"
                      name="Selected Period"
                      stroke="#1D2B7B"
                      strokeWidth={2.5}
                      dot={false}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="previous_pct"
                      name="Comparison Period"
                      stroke="#13B5B1"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      dot={false}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 card-surface p-5">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-ink">
                    {dashMini && useLatest
                      ? `Latest Working Day (${formatReadableDate(dashMini.latest_working_date)})`
                      : "Today's Attendance Overview"}
                  </h3>
                  <p className="text-xs text-muted">Present, Absent, Late, Approved Leave &amp; Unmarked</p>
                </div>
                {dashMini && !dashMini.is_today_working_day && (
                  <button
                    type="button"
                    onClick={() => setShowLatestWorking((v) => !v)}
                    className="text-[11px] font-semibold text-academic hover:underline shrink-0"
                  >
                    {showLatestWorking ? 'View Today' : 'View Latest Working'}
                  </button>
                )}
              </div>
              {dashMini && (
                <TodayDonutChart
                  overview={useLatest ? dashMini.latest_working_day_overview : dashMini.today_overview}
                />
              )}
            </div>
          </div>

        </div>
      )}

      {/* TAB 2: Interactive Heatmap, Monthly Breakdown & Day-of-Week */}
      {activeTab === 'patterns' && (
        <div className="space-y-6">
          <div className="card-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#1D2B7B]" /> Interactive Attendance Heatmap
                </h3>
                <p className="text-xs text-muted">
                  Hover any day for status counts; click any working day to open its filtered Daily Report.
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-borderSoft p-0.5 bg-slate-50">
                {([
                  ['month', 'Monthly'],
                  ['3m', 'Last 3 Months'],
                  ['year', 'Academic Year'],
                ] as const).map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setHeatmapView(v)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                      heatmapView === v ? 'bg-white text-navy shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5" role="grid" aria-label="Attendance Heatmap">
              {heatmap.days.map((day) => (
                <button
                  key={day.date}
                  type="button"
                  onMouseEnter={() => setHoveredDay(day)}
                  onFocus={() => setHoveredDay(day)}
                  onClick={() => {
                    if (day.status_type === 'working' || day.status_type === 'unsubmitted') {
                      navigate(`/admin/reports/daily?date=${day.date}`);
                    }
                  }}
                  aria-label={`${day.date} (${day.weekday}): ${
                    day.percentage !== null ? `${day.percentage}%` : day.status_type
                  }`}
                  className={`h-7 w-7 rounded-md text-[10px] font-semibold flex items-center justify-center transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-[#1D2B7B] ${getHeatmapCellClass(
                    day
                  )}`}
                >
                  {Number(day.date.slice(-2))}
                </button>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-borderSoft text-[11px]">
              <div className="flex flex-wrap items-center gap-3 text-muted">
                <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-[#15803D]" /> 90–100%</span>
                <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-[#22C55E]" /> 80–89%</span>
                <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-[#86EFAC]" /> 75–79%</span>
                <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-[#FCD34D]" /> 60–74%</span>
                <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-[#FCA5A5]" /> &lt;60%</span>
                <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-slate-200" /> Holiday/Off</span>
                <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded border-2 border-dashed border-amber-400" /> Unsubmitted</span>
              </div>

              {hoveredDay && (
                <div className="text-xs font-medium text-ink bg-slate-50 px-3 py-1.5 rounded-lg border border-borderSoft">
                  <strong>{hoveredDay.date}</strong> ({hoveredDay.weekday}) ·{' '}
                  {hoveredDay.percentage !== null ? `${hoveredDay.percentage}%` : hoveredDay.status_type} · P:{' '}
                  {hoveredDay.present} A: {hoveredDay.absent} L: {hoveredDay.late} Lv: {hoveredDay.approved_leave}{' '}
                  Unresolved: {hoveredDay.unresolved}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 card-surface p-5">
              <div className="mb-3">
                <h3 className="text-sm font-semibold text-ink">Monthly Attendance Breakdown</h3>
                <p className="text-xs text-muted">Weekly counts by status</p>
              </div>
              {dashMini && <MonthlyStackedChart data={dashMini.monthly_overview.series} />}
            </div>

            <div className="lg:col-span-5 card-surface p-5">
              <div className="mb-3">
                <h3 className="text-sm font-semibold text-ink">Day-of-Week Attendance Analysis</h3>
                <p className="text-xs text-muted">
                  {day_of_week.highest_day && day_of_week.lowest_day
                    ? `${day_of_week.highest_day.day_name} highest (${day_of_week.highest_day.attendance_percentage}%), ${day_of_week.lowest_day.day_name} lowest (${day_of_week.lowest_day.attendance_percentage}%).`
                    : 'Average attendance across configured working weekdays'}
                </p>
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={day_of_week.series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="short_name" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} unit="%" />
                    <Tooltip
                      formatter={(val: unknown, _name: unknown, props: { payload?: { eligible_days?: number } }) => [
                        `${val ?? 'N/A'}% (${props?.payload?.eligible_days ?? 0} days)`,
                        'Attendance',
                      ]}
                    />
                    <Bar dataKey="attendance_percentage" fill="#1D2B7B" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Learners Requiring Attention */}
      {activeTab === 'monitoring' && (
        <div id="learners-attention" className="card-surface overflow-hidden">
          <div className="p-4 border-b border-borderSoft flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <Users className="h-4 w-4 text-[#1D2B7B]" /> Learners Requiring Attention
              </h3>
              <p className="text-xs text-muted">
                Default targets: &ge;{cards.below_target.target_percent}% On Track, {cards.below_target.critical_percent}%–
                {cards.below_target.target_percent}% Needs Attention, &lt;{cards.below_target.critical_percent}% Critical.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={learnerSearch}
                  onChange={(e) => {
                    setLearnerSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search learner or ID..."
                  className="h-9 pl-8 pr-3 rounded-lg border border-borderSoft text-xs"
                />
              </div>
              <select
                aria-label="Filter by Attendance Status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'all' | 'on_track' | 'needs_attention' | 'critical');
                  setPage(1);
                }}
                className="h-9 rounded-lg border border-borderSoft px-2.5 text-xs bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="critical">Critical</option>
                <option value="needs_attention">Needs Attention</option>
                <option value="on_track">On Track</option>
              </select>
              <button
                type="button"
                onClick={() => setSortAsc((s) => !s)}
                className="h-9 rounded-lg border border-borderSoft px-3 text-xs font-medium bg-white hover:bg-slate-50"
              >
                Sort %: {sortAsc ? 'Low → High' : 'High → Low'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-borderSoft text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3.5 py-2.5 text-left font-semibold uppercase tracking-wider text-muted">Learner ID</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold uppercase tracking-wider text-muted">Learner Name</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold uppercase tracking-wider text-muted">Batch</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold uppercase tracking-wider text-muted">Attendance %</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold uppercase tracking-wider text-muted">Absent</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold uppercase tracking-wider text-muted">Late</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold uppercase tracking-wider text-muted">Trend</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold uppercase tracking-wider text-muted">Status</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold uppercase tracking-wider text-muted">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-borderSoft bg-white">
                {pagedLearners.map((r) => (
                  <tr key={r.learner_id} className="hover:bg-slate-50/70">
                    <td className="px-3.5 py-2.5 font-mono font-semibold text-navy">{r.learner_code}</td>
                    <td className="px-3.5 py-2.5 font-semibold text-ink">{r.learner_name}</td>
                    <td className="px-3.5 py-2.5 text-ink">{r.batch_name}</td>
                    <td className="px-3.5 py-2.5 font-bold tabular-nums text-navy">{r.percentage_display}</td>
                    <td className="px-3.5 py-2.5 tabular-nums text-[#DC2626]">{r.absent_days}</td>
                    <td className="px-3.5 py-2.5 tabular-nums text-[#D97706]">{r.late_days}</td>
                    <td className="px-3.5 py-2.5">
                      {r.recent_trend === 'up' ? (
                        <span className="inline-flex items-center gap-1 text-[#16A34A]"><TrendingUp className="h-3.5 w-3.5" /> Up</span>
                      ) : r.recent_trend === 'down' ? (
                        <span className="inline-flex items-center gap-1 text-[#DC2626]"><TrendingDown className="h-3.5 w-3.5" /> Down</span>
                      ) : (
                        <span className="text-muted">Stable</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5">
                      {r.status === 'on_track' ? (
                        <span className="rounded-full bg-emerald-50 text-[#16A34A] px-2.5 py-0.5 font-semibold">On Track</span>
                      ) : r.status === 'needs_attention' ? (
                        <span className="rounded-full bg-amber-50 text-[#D97706] px-2.5 py-0.5 font-semibold">Needs Attention</span>
                      ) : (
                        <span className="rounded-full bg-red-50 text-[#DC2626] px-2.5 py-0.5 font-semibold">Critical</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/reports/individual?learner_id=${r.learner_id}`)}
                        className="text-xs font-semibold text-[#1D2B7B] hover:underline"
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-t border-borderSoft text-xs text-muted">
            <span>
              Page {page} of {totalPages} · {monitoredLearners.length} learner(s)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-2.5 py-1 rounded border border-borderSoft bg-white disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-2.5 py-1 rounded border border-borderSoft bg-white disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
