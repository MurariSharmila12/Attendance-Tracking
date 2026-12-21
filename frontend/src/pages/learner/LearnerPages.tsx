import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plane,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../../components/layout/AppShell';
import { KPICard } from '../../components/common/KPICard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { DataTable, ColumnDef } from '../../components/tables/DataTable';
import {
  CardSkeleton,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  SlideOverDrawer,
} from '../../components/common/Feedback';
import {
  LeaveFilters,
  LeaveHistoryTable,
  LeaveItem,
  LeaveReasonModal,
  LeaveRequestForm,
} from '../../components/leaves';
import { useToast } from '../../components/common/ToastProvider';
import { useAuth } from '../../context/AuthContext';
import { api, extractErrorMessage } from '../../services/api';
import { AttendanceMetrics } from '../../types';
import { formatDateTime, formatReadableDate, getISTYearMonth, todayISTString } from '../../utils/date';

const CircularProgress: React.FC<{ percentage: number | null; label: string }> = ({
  percentage,
  label,
}) => {
  const pct = percentage ?? 0;
  const r = 46;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  const strokeColor = pct >= 85 ? '#16A34A' : pct >= 75 ? '#2563EB' : '#D97706';

  return (
    <div className="relative flex items-center justify-center w-32 h-32 mx-auto">
      <svg className="w-32 h-32 -rotate-90" viewBox="0 0 110 110">
        <circle cx="55" cy="55" r={r} stroke="#E2E8F0" strokeWidth="10" fill="none" />
        <circle
          cx="55"
          cy="55"
          r={r}
          stroke={strokeColor}
          strokeWidth="10"
          fill="none"
          strokeDasharray={circ}
          strokeDashoffset={percentage === null ? circ : offset}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-bold text-ink tabular-nums">{label}</span>
        <span className="text-[10px] font-medium text-muted uppercase">Attendance</span>
      </div>
    </div>
  );
};

export const LearnerDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['learner-dashboard'],
    queryFn: async () => (await api.get('/dashboard/learner')).data,
  });

  if (isLoading) {
    return (
      <AppShell title="Learner Dashboard" breadcrumbs={[{ label: 'Academics' }, { label: 'Dashboard' }]}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} rows={1} />)}
        </div>
      </AppShell>
    );
  }
  if (isError || !data) {
    return (
      <AppShell title="Learner Dashboard" breadcrumbs={[{ label: 'Academics' }, { label: 'Dashboard' }]}>
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      </AppShell>
    );
  }

  const m: AttendanceMetrics = data.metrics;

  return (
    <AppShell title="Learner Dashboard" breadcrumbs={[{ label: 'Academics' }, { label: 'Dashboard' }]}>
      <div className="card-surface p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <span className="text-xs font-mono font-semibold text-academic">{data.learner.learner_code}</span>
          <h2 className="text-xl font-bold text-ink mt-0.5">{data.learner.full_name}</h2>
          <p className="text-xs text-muted mt-1">
            Batch: <strong className="text-ink">{data.learner.batch_name}</strong> · Course:{' '}
            <strong className="text-ink">{data.learner.course_name}</strong> · Trainer:{' '}
            <strong className="text-ink">{data.learner.assigned_trainer}</strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate('/learner/calendar')}
            className="inline-flex items-center gap-2 rounded-xl border border-borderSoft bg-white px-4 py-2.5 text-xs font-semibold text-ink hover:bg-slate-50"
          >
            <Calendar className="h-4 w-4 text-academic" /> Attendance Calendar
          </button>
          <button
            type="button"
            onClick={() => navigate('/learner/leaves/apply')}
            className="inline-flex items-center gap-2 rounded-xl bg-academic px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <CalendarPlus className="h-4 w-4" /> Apply for Leave
          </button>
        </div>
      </div>

      {data.warning?.triggered && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-center gap-3 text-sm text-amber-900">
          <AlertTriangle className="h-5 w-5 text-[#D97706] shrink-0" />
          <span>
            Your attendance ({m.percentage_display}) is currently below the academy threshold of{' '}
            {data.warning.threshold_percent}%.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <KPICard label="Total Working Days" value={m.total_working_days} icon={Calendar} tone="navy" />
        <KPICard label="Present Days" value={m.present_days} icon={CheckCircle2} tone="green" />
        <KPICard label="Absent Days" value={m.absent_days} icon={XCircle} tone="red" />
        <KPICard label="Late Days" value={m.late_days} icon={Clock} tone="amber" />
        <KPICard label="Approved Leave Days" value={m.approved_leave_days} icon={Plane} tone="blue" />
        <KPICard label="Pending Leave Requests" value={data.pending_leave_applications} icon={Clock} tone="orange" onClick={() => navigate('/learner/leaves')} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 card-surface p-6 flex flex-col items-center justify-center text-center space-y-3">
          <CircularProgress percentage={m.attendance_percentage} label={m.percentage_display} />
          <div className="text-xs text-muted">
            Countable Working Days: <strong className="text-ink">{m.countable_working_days}</strong>
            {m.is_provisional && (
              <p className="mt-1 text-[11px] text-[#EA580C]">
                Provisional: {m.pending_leave_days + m.unmarked_days} unresolved day(s) excluded
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-8 card-surface p-5">
          <h3 className="text-sm font-semibold text-ink mb-3">Monthly Attendance Trend</h3>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthly_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month_label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} unit="%" />
                <Tooltip />
                <Bar dataKey="attendance_percentage" name="Attendance %" fill="#2563EB" radius={[6, 6, 0, 0]} barSize={36} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-borderSoft">
            <h3 className="text-sm font-semibold text-ink">Recent Attendance Records</h3>
            <button type="button" onClick={() => navigate('/learner/attendance')} className="text-xs font-semibold text-academic hover:underline">
              View all
            </button>
          </div>
          <div className="divide-y divide-borderSoft text-xs">
            {data.recent_attendance.map((r: { id: number; attendance_date: string; batch_name: string; status: string; remarks?: string }) => (
              <div key={r.id} className="px-5 py-3 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-ink">{formatReadableDate(r.attendance_date)}</p>
                  <p className="text-muted">{r.batch_name}{r.remarks ? ` · ${r.remarks}` : ''}</p>
                </div>
                <StatusBadge status={r.status} />
              </div>
            ))}
          </div>
        </div>

        <div className="card-surface overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-borderSoft">
            <h3 className="text-sm font-semibold text-ink">Recent Leave Applications</h3>
            <button type="button" onClick={() => navigate('/learner/leaves')} className="text-xs font-semibold text-academic hover:underline">
              View all
            </button>
          </div>
          <div className="divide-y divide-borderSoft text-xs">
            {!data.recent_leaves.length ? (
              <EmptyState title="No leave applications" />
            ) : (
              data.recent_leaves.map((lv: { id: number; leave_type: string; from_date: string; to_date: string; status: string }) => (
                <div key={lv.id} className="px-5 py-3 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-ink capitalize">{lv.leave_type.replace('_', ' ')}</p>
                    <p className="text-muted">
                      {formatReadableDate(lv.from_date)}
                      {lv.from_date !== lv.to_date && ` → ${formatReadableDate(lv.to_date)}`}
                    </p>
                  </div>
                  <StatusBadge status={lv.status} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
};

export const MyAttendancePage: React.FC = () => {
  const [page, setPage] = useState(1);
  const { user } = useAuth();
  const { data: summary } = useQuery({
    queryKey: ['my-att-summary'],
    queryFn: async () => (await api.get<AttendanceMetrics>('/attendance/summary')).data,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['my-att-history', page],
    queryFn: async () => (await api.get(`/attendance/history?page=${page}&page_size=25`)).data,
  });

  interface AttRow {
    id: number;
    attendance_date: string;
    batch_name: string;
    status: string;
    remarks?: string | null;
  }

  const columns: ColumnDef<AttRow>[] = [
    { key: 'date', header: 'Date', render: (r) => <span className="text-xs font-semibold tabular-nums">{formatReadableDate(r.attendance_date)}</span> },
    { key: 'batch', header: 'Batch', render: (r) => <span className="text-xs">{r.batch_name}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'remarks', header: 'Remarks', render: (r) => <span className="text-xs text-muted">{r.remarks || '—'}</span> },
  ];

  return (
    <AppShell title="My Attendance" breadcrumbs={[{ label: 'Academics' }, { label: 'My Attendance' }]}>
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
          <div className="card-surface p-3.5"><p className="text-[11px] text-muted">Learner ID</p><p className="text-sm font-bold text-navy">{user?.learner_code}</p></div>
          <div className="card-surface p-3.5"><p className="text-[11px] text-muted">Working Days</p><p className="text-lg font-bold text-ink">{summary.total_working_days}</p></div>
          <div className="card-surface p-3.5"><p className="text-[11px] text-muted">Present</p><p className="text-lg font-bold text-[#16A34A]">{summary.present_days}</p></div>
          <div className="card-surface p-3.5"><p className="text-[11px] text-muted">Late</p><p className="text-lg font-bold text-[#D97706]">{summary.late_days}</p></div>
          <div className="card-surface p-3.5"><p className="text-[11px] text-muted">Absent</p><p className="text-lg font-bold text-[#DC2626]">{summary.absent_days}</p></div>
          <div className="card-surface p-3.5"><p className="text-[11px] text-muted">Attendance %</p><p className="text-lg font-bold text-academic">{summary.percentage_display}</p></div>
        </div>
      )}

      {isLoading ? (
        <CardSkeleton rows={6} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data?.items || []} total={data?.total || 0} page={page} pageSize={25} onPageChange={setPage} rowKey={(r) => r.id} />
      )}
    </AppShell>
  );
};

interface CalendarDay {
  date: string;
  day_name: string;
  status: string;
  label: string;
  batch_name?: string | null;
  remarks?: string | null;
  leave?: {
    id: number;
    status: string;
    leave_type: string;
    half_day_session?: string | null;
    reason: string;
    reviewer_remarks?: string | null;
  } | null;
}

const CELL_STYLES: Record<string, string> = {
  present: 'bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]',
  absent: 'bg-[#FEE2E2] border-[#FCA5A5] text-[#B91C1C]',
  late: 'bg-[#FEF3C7] border-[#FCD34D] text-[#B45309]',
  on_leave: 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]',
  pending_leave: 'bg-[#FFEDD5] border-[#FDBA74] text-[#C2410C]',
  holiday: 'bg-[#F1F5F9] border-[#CBD5E1] text-[#475569]',
  non_working: 'bg-[#F1F5F9] border-[#CBD5E1] text-[#64748B]',
  unmarked: 'bg-white border-borderSoft text-ink',
  future: 'bg-slate-50/70 border-borderSoft text-muted',
  not_enrolled: 'bg-slate-50/40 border-borderSoft text-muted/60',
};

export const AttendanceCalendarPage: React.FC = () => {
  const initialYM = getISTYearMonth();
  const [year, setYear] = useState(initialYM.year);
  const [month, setMonth] = useState(initialYM.month);
  const [selectedDay, setSelectedDay] = useState<CalendarDay | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['attendance-calendar', year, month],
    queryFn: async () => (await api.get<{ days: CalendarDay[]; summary: AttendanceMetrics }>(`/attendance/calendar?year=${year}&month=${month}`)).data,
  });

  const stepMonth = (delta: number) => {
    let nm = month + delta;
    let ny = year;
    if (nm < 1) {
      nm = 12;
      ny -= 1;
    } else if (nm > 12) {
      nm = 1;
      ny += 1;
    }
    setMonth(nm);
    setYear(ny);
  };

  const firstWeekdayOffset = useMemo(() => {
    const jsDay = new Date(year, month - 1, 1).getDay(); // 0=Sun..6=Sat
    return (jsDay + 6) % 7; // Mon=0..Sun=6
  }, [year, month]);

  return (
    <AppShell title="Attendance Calendar" breadcrumbs={[{ label: 'Academics' }, { label: 'Calendar' }]}>
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => stepMonth(-1)} className="rounded-lg border border-borderSoft p-2 hover:bg-slate-50" aria-label="Previous month">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="Month" className="h-9 rounded-lg border border-borderSoft px-3 text-sm bg-white font-semibold">
            {Array.from({ length: 12 }, (_, idx) => (
              <option key={idx + 1} value={idx + 1}>{new Date(2026, idx, 1).toLocaleString('en-IN', { month: 'long' })}</option>
            ))}
          </select>
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year" className="h-9 rounded-lg border border-borderSoft px-3 text-sm bg-white font-semibold">
            {[year - 1, year, year + 1].map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <button type="button" onClick={() => stepMonth(1)} className="rounded-lg border border-borderSoft p-2 hover:bg-slate-50" aria-label="Next month">
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const cur = getISTYearMonth();
              setYear(cur.year);
              setMonth(cur.month);
            }}
            className="ml-1 rounded-lg bg-lightBlueBg px-3 py-1.5 text-xs font-semibold text-academic hover:bg-blue-100"
          >
            Today
          </button>
        </div>

        {data?.summary && (
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span>Present: <strong className="text-[#16A34A]">{data.summary.present_days}</strong></span>
            <span>Late: <strong className="text-[#D97706]">{data.summary.late_days}</strong></span>
            <span>Absent: <strong className="text-[#DC2626]">{data.summary.absent_days}</strong></span>
            <span>Leave: <strong className="text-[#2563EB]">{data.summary.approved_leave_days}</strong></span>
            <span>Monthly %: <strong className="text-navy">{data.summary.percentage_display}</strong></span>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <StatusBadge status="present" />
        <StatusBadge status="absent" />
        <StatusBadge status="late" />
        <StatusBadge status="on_leave" />
        <StatusBadge status="pending_leave" />
        <StatusBadge status="holiday" customLabel="Holiday / Non-working" />
        <StatusBadge status="unmarked" customLabel="Unmarked / Future" />
      </div>

      {isLoading ? (
        <CardSkeleton rows={6} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : data && (
        <div className="card-surface p-4 sm:p-5">
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-muted mb-2">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d}>{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: firstWeekdayOffset }).map((_, i) => <div key={`pad-${i}`} />)}
            {data.days.map((day) => {
              const dayNum = Number(day.date.split('-')[2]);
              const cls = CELL_STYLES[day.status] || CELL_STYLES.unmarked;
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`min-h-[72px] sm:min-h-[86px] rounded-xl border p-2 text-left flex flex-col justify-between transition hover:ring-2 hover:ring-academic/30 ${cls}`}
                >
                  <span className="text-xs font-bold tabular-nums">{dayNum}</span>
                  <span className="text-[10px] sm:text-[11px] font-semibold leading-tight line-clamp-2">
                    {day.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <SlideOverDrawer
        open={Boolean(selectedDay)}
        onClose={() => setSelectedDay(null)}
        title={selectedDay ? formatReadableDate(selectedDay.date) : ''}
        subtitle={selectedDay?.day_name}
      >
        {selectedDay && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl bg-slate-50 border border-borderSoft p-4 space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-muted">Date</span><span className="font-semibold text-ink">{selectedDay.date} ({selectedDay.day_name})</span></div>
              <div className="flex justify-between"><span className="text-muted">Batch</span><span className="font-semibold text-ink">{selectedDay.batch_name || '—'}</span></div>
              <div className="flex justify-between"><span className="text-muted">Status</span><StatusBadge status={selectedDay.status} customLabel={selectedDay.label} /></div>
            </div>
            {selectedDay.remarks && (
              <div>
                <p className="text-xs font-semibold text-muted uppercase">Remarks</p>
                <p className="mt-1 rounded-xl border border-borderSoft p-3 text-sm text-ink">{selectedDay.remarks}</p>
              </div>
            )}
            {selectedDay.leave && (
              <div className="rounded-xl border border-blue-200 bg-lightBlueBg/60 p-4 space-y-1.5 text-xs">
                <p className="font-semibold text-navy">Leave Request Details</p>
                <p>Type: <span className="capitalize">{selectedDay.leave.leave_type.replace('_', ' ')}</span></p>
                <p>Reason: {selectedDay.leave.reason}</p>
                {selectedDay.leave.reviewer_remarks && <p>Reviewer Remarks: {selectedDay.leave.reviewer_remarks}</p>}
              </div>
            )}
          </div>
        )}
      </SlideOverDrawer>
    </AppShell>
  );
};

export const ApplyLeavePage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <AppShell title="Leave Request" breadcrumbs={[{ label: 'Leave' }, { label: 'Leave Request' }]}>
      <LeaveRequestForm
        applicantName={user?.full_name}
        applicantCode={user?.learner_code ?? undefined}
        batchName={user?.active_batch_name ?? undefined}
        onSuccess={() => navigate('/learner/leaves')}
        onCancel={() => navigate('/learner/leaves')}
      />
    </AppShell>
  );
};

export const MyLeaveApplicationsPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [leaveTypeFilter, setLeaveTypeFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [reasonItem, setReasonItem] = useState<LeaveItem | null>(null);
  const [cancelId, setCancelId] = useState<number | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['my-leaves', search, statusFilter, leaveTypeFilter, fromDate, toDate, page],
    queryFn: async () => {
      const p = new URLSearchParams({ page: String(page), page_size: '20' });
      if (search.trim()) p.set('search', search.trim());
      if (statusFilter) p.set('status', statusFilter);
      if (leaveTypeFilter) p.set('leave_type', leaveTypeFilter);
      if (fromDate) p.set('from_date', fromDate);
      if (toDate) p.set('to_date', toDate);
      return (await api.get<{ items: LeaveItem[]; total: number }>(`/leaves?${p}`)).data;
    },
  });

  const handleCancel = async () => {
    if (!cancelId) return;
    try {
      await api.post(`/leaves/${cancelId}/cancel`);
      showToast('Pending leave request cancelled.', 'success');
      setCancelId(null);
      setReasonItem(null);
      qc.invalidateQueries({ queryKey: ['my-leaves'] });
      qc.invalidateQueries({ queryKey: ['learner-dashboard'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('');
    setLeaveTypeFilter('');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  return (
    <AppShell
      title="Leave History"
      breadcrumbs={[{ label: 'Leave' }, { label: 'Leave History' }]}
    >
      <LeaveFilters
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search Request ID or reason..."
        statusFilter={statusFilter}
        onStatusChange={(v) => {
          setStatusFilter(v);
          setPage(1);
        }}
        leaveTypeFilter={leaveTypeFilter}
        onLeaveTypeChange={(v) => {
          setLeaveTypeFilter(v);
          setPage(1);
        }}
        fromDate={fromDate}
        onFromDateChange={(v) => {
          setFromDate(v);
          setPage(1);
        }}
        toDate={toDate}
        onToDateChange={(v) => {
          setToDate(v);
          setPage(1);
        }}
        onReset={resetFilters}
      />

      {isLoading ? (
        <CardSkeleton rows={5} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <LeaveHistoryTable
          mode="history"
          items={data?.items || []}
          total={data?.total || 0}
          page={page}
          pageSize={20}
          onPageChange={setPage}
          showApplicant={false}
          onViewReason={(item) => setReasonItem(item)}
          onCancelPending={(id) => setCancelId(id)}
        />
      )}

      <LeaveReasonModal item={reasonItem} onClose={() => setReasonItem(null)} />

      <ConfirmDialog
        open={Boolean(cancelId)}
        title="Cancel Leave Application"
        message="Are you sure you want to cancel this pending leave application?"
        confirmLabel="Yes, Cancel Leave"
        variant="danger"
        onCancel={() => setCancelId(null)}
        onConfirm={handleCancel}
      />
    </AppShell>
  );
};
