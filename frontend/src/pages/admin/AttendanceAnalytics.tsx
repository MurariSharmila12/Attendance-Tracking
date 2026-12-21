import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getISTYearMonth } from '../../utils/date';
import {
  Calendar,
  Filter,
  RotateCcw,
  Search,
  Users,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { CardSkeleton, ErrorState } from '../../components/common/Feedback';
import { api, extractErrorMessage } from '../../services/api';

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
  status: 'on_track' | 'needs_attention' | 'critical';
}

interface AnalyticsPayload {
  filters: {
    courses: Array<{ id: number; name: string }>;
    batches: Array<{ id: number; name: string; course_id: number }>;
  };
  cards: {
    below_target: {
      target_percent: number;
      critical_percent: number;
    };
  };
  heatmap: { view: string; days: HeatmapDay[] };
  learners_attention: LearnerAttentionRow[];
}

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getHeatmapCellClass(day: HeatmapDay): string {
  if (day.status_type === 'holiday' || day.status_type === 'non_working') {
    return 'bg-slate-200/80 text-slate-500';
  }
  if (day.status_type === 'future') {
    return 'bg-slate-100 text-slate-400 border border-dashed border-slate-200';
  }
  if (day.status_type === 'unsubmitted' || day.percentage === null) {
    return 'bg-amber-50 text-amber-700 border-2 border-dashed border-amber-400';
  }
  if (day.percentage >= 90) return 'bg-[#15803D] text-white';
  if (day.percentage >= 80) return 'bg-[#22C55E] text-white';
  if (day.percentage >= 75) return 'bg-[#86EFAC] text-[#14532D]';
  if (day.percentage >= 60) return 'bg-[#FCD34D] text-[#78350F]';
  return 'bg-[#FCA5A5] text-[#7F1D1D] border border-[#EF4444]';
}

export const AttendanceAnalyticsPage: React.FC = () => {
  const navigate = useNavigate();
  const initialYM = getISTYearMonth();
  const [courseId, setCourseId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [selMonth, setSelMonth] = useState(initialYM.month);
  const [selYear, setSelYear] = useState(initialYM.year);
  const [heatmapView, setHeatmapView] = useState<'month' | '3m' | 'year'>('month');
  const [hoveredDay, setHoveredDay] = useState<HeatmapDay | null>(null);

  const [learnerSearch, setLearnerSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'on_track' | 'needs_attention' | 'critical'>('all');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  const { startDate, endDate } = useMemo(() => {
    const today = new Date();
    const st = new Date(today);
    st.setDate(st.getDate() - 29);
    return { startDate: isoDate(st), endDate: isoDate(today) };
  }, []);

  const {
    data: analytics,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['admin-analytics', startDate, endDate, batchId, courseId, selMonth, selYear, heatmapView],
    queryFn: async () => {
      const p = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        month: String(selMonth),
        year: String(selYear),
        heatmap_view: heatmapView,
        compare_mode: 'prev_period',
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
    const list = analytics?.learners_attention || [];
    const q = learnerSearch.trim().toLowerCase();
    return list
      .filter((r) => (statusFilter === 'all' ? true : r.status === statusFilter))
      .filter((r) =>
        !q
          ? true
          : r.learner_name.toLowerCase().includes(q) ||
            r.learner_code.toLowerCase().includes(q) ||
            r.batch_name.toLowerCase().includes(q)
      )
      .sort((a, b) =>
        sortAsc
          ? a.attendance_percentage - b.attendance_percentage
          : b.attendance_percentage - a.attendance_percentage
      );
  }, [analytics, learnerSearch, statusFilter, sortAsc]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(monitoredLearners.length / pageSize));
  const pagedLearners = monitoredLearners.slice((page - 1) * pageSize, page * pageSize);

  const handleResetFilters = () => {
    const cur = getISTYearMonth();
    setCourseId('');
    setBatchId('');
    setSelMonth(cur.month);
    setSelYear(cur.year);
    setHeatmapView('month');
    setLearnerSearch('');
    setStatusFilter('all');
    setPage(1);
  };

  if (isLoading) {
    return (
      <AppShell
        title="Attendance Analytics"
        breadcrumbs={[{ label: 'Reports' }, { label: 'Attendance Analytics' }]}
      >
        <CardSkeleton rows={8} />
      </AppShell>
    );
  }

  if (isError || !analytics) {
    return (
      <AppShell
        title="Attendance Analytics"
        breadcrumbs={[{ label: 'Reports' }, { label: 'Attendance Analytics' }]}
      >
        <ErrorState
          message={extractErrorMessage(error) || 'Unable to load Attendance Analytics.'}
          onRetry={() => refetch()}
        />
      </AppShell>
    );
  }

  const { cards, heatmap } = analytics;

  return (
    <AppShell
      title="Attendance Analytics"
      breadcrumbs={[{ label: 'Reports' }, { label: 'Attendance Analytics' }]}
    >
      {/* Filter Toolbar */}
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy mr-1">
            <Filter className="h-3.5 w-3.5 text-[#13B5B1]" /> Filters
          </div>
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
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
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
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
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
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleResetFilters}
          className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-borderSoft bg-white px-3 text-xs font-medium text-ink hover:bg-slate-50"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
        </button>
      </div>

      {/* 1. Attendance Heatmap */}
      <div className="card-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#1D2B7B]" /> Attendance Heatmap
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

      {/* 2. Learners Requiring Attention */}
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
    </AppShell>
  );
};
