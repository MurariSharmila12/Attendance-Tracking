import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileBarChart,
  FileSpreadsheet,
  GraduationCap,
  Plane,
  Search,
  Users,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { KPICard } from '../../components/common/KPICard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { AttendanceMarkerView } from '../../components/attendance/AttendanceMarkerView';
import { AttendanceSectionLayout } from '../../components/attendance/AttendanceSectionLayout';
import {
  AttendanceTrendChart,
  BatchComparisonChart,
  TodayDonutChart,
} from '../../components/charts/AttendanceCharts';
import { DataTable, ColumnDef } from '../../components/tables/DataTable';
import { CardSkeleton, EmptyState, ErrorState } from '../../components/common/Feedback';
import { DailyReportsPage, MonthlyReportsPage, BatchReportsPage } from '../admin/ReportsPages';
import { useAuth } from '../../context/AuthContext';
import { api, extractErrorMessage } from '../../services/api';
import { formatDateTime, formatReadableDate } from '../../utils/date';

interface TrainerDashData {
  academic_date: string;
  is_today_working_day: boolean;
  today_non_working_reason?: string | null;
  latest_working_date: string;
  latest_working_day_overview: { present: number; absent: number; late: number; on_leave: number; unmarked: number; total: number };
  kpis: {
    total_assigned_batches: number;
    total_assigned_learners: number;
    present_today: number;
    absent_today: number;
    late_today: number;
    approved_leaves_today: number;
    pending_leave_applications: number;
    attendance_percentage: number | null;
    percentage_display: string;
  };
  today_overview: { present: number; absent: number; late: number; on_leave: number; unmarked: number; total: number };
  batch_comparison: Array<{ batch_id: number; batch_name: string; attendance_percentage: number | null }>;
  weekly_trend: Array<{ label: string; attendance_percentage: number | null; present: number; absent: number; late: number }>;
  batches_awaiting_attendance: Array<{ batch_id: number; batch_code: string; batch_name: string }>;
  pending_leave_requests: Array<{
    id: number;
    learner_code: string;
    learner_name: string;
    batch_name: string;
    from_date: string;
    to_date: string;
    status: string;
  }>;
  recently_submitted: Array<{
    id: number;
    batch_id: number;
    batch_name: string;
    attendance_date: string;
    total_marked: number;
    submitted_at: string;
  }>;
}

export const TrainerDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [showLatestWorking, setShowLatestWorking] = useState(true);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['trainer-dashboard'],
    queryFn: async () => (await api.get<TrainerDashData>('/dashboard/trainer')).data,
  });

  const trainerHeading = user?.full_name ? `Welcome, ${user.full_name}` : 'Welcome, Trainer';

  if (isLoading) {
    return (
      <AppShell title={trainerHeading} breadcrumbs={[{ label: 'Teaching' }, { label: 'Dashboard' }]}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => <CardSkeleton key={idx} rows={1} />)}
        </div>
      </AppShell>
    );
  }
  if (isError || !data) {
    return (
      <AppShell title={trainerHeading} breadcrumbs={[{ label: 'Teaching' }, { label: 'Dashboard' }]}>
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      </AppShell>
    );
  }

  const { kpis } = data;

  return (
    <AppShell title={trainerHeading} breadcrumbs={[{ label: 'Teaching' }, { label: 'Dashboard' }]}>
      <div className="card-surface px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-xs font-medium text-muted">
          Assigned Batches Overview
        </p>
        <button
          type="button"
          onClick={() => navigate('/trainer/attendance/mark')}
          className="inline-flex items-center gap-2 rounded-xl bg-academic px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <ClipboardCheck className="h-4 w-4" /> Quick Mark Attendance
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KPICard label="Assigned Batches" value={kpis.total_assigned_batches} icon={GraduationCap} tone="navy" onClick={() => navigate('/trainer/batches')} />
        <KPICard label="Assigned Learners" value={kpis.total_assigned_learners} icon={Users} tone="indigo" onClick={() => navigate('/trainer/learners')} />
        <KPICard label="Present Today" value={kpis.present_today} icon={CheckCircle2} tone="green" subtext={`Late today: ${kpis.late_today}`} />
        <KPICard label="Absent Today" value={kpis.absent_today} icon={XCircle} tone="red" />
        <KPICard label="Late Today" value={kpis.late_today} icon={Clock} tone="amber" />
        <KPICard label="Approved Leaves" value={kpis.approved_leaves_today} icon={Plane} tone="blue" />
        <KPICard label="Pending Leave Requests" value={kpis.pending_leave_applications} icon={Clock} tone="orange" onClick={() => navigate('/trainer/leaves/requests')} />
        <KPICard label="Batch Attendance %" value={kpis.percentage_display} icon={Award} tone="teal" onClick={() => navigate('/trainer/reports')} />
      </div>

      {/* Batches awaiting today's submission */}
      {data.batches_awaiting_attendance.length > 0 && (
        <div className="card-surface p-5 border-l-4 border-l-academic">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h3 className="text-sm font-semibold text-ink">Batches Awaiting Today&apos;s Attendance</h3>
              <p className="text-xs text-muted">Select any batch below to mark today&apos;s attendance.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {data.batches_awaiting_attendance.map((b) => (
                <button
                  key={b.batch_id}
                  type="button"
                  onClick={() => navigate(`/trainer/attendance/mark?batch_id=${b.batch_id}`)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-lightBlueBg px-3 py-1.5 text-xs font-semibold text-academic hover:bg-blue-100"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" /> {b.batch_name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 card-surface p-5">
          <div className="flex items-start justify-between gap-2 mb-2">
            <h3 className="text-sm font-semibold text-ink">
              {!data.is_today_working_day && showLatestWorking
                ? `Latest Working Day (${formatReadableDate(data.latest_working_date)})`
                : "Today's Attendance Distribution"}
            </h3>
            {!data.is_today_working_day && (
              <button
                type="button"
                onClick={() => setShowLatestWorking((v) => !v)}
                className="text-[11px] font-semibold text-academic hover:underline shrink-0"
              >
                {showLatestWorking ? 'View Today' : 'View Latest Working'}
              </button>
            )}
          </div>
          <TodayDonutChart
            overview={
              !data.is_today_working_day && showLatestWorking
                ? data.latest_working_day_overview
                : data.today_overview
            }
          />
        </div>
        <div className="lg:col-span-7 card-surface p-5">
          <h3 className="text-sm font-semibold text-ink mb-2">Weekly Attendance Trend</h3>
          <AttendanceTrendChart data={data.weekly_trend} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 card-surface p-5">
          <h3 className="text-sm font-semibold text-ink mb-2">Assigned Batch Attendance Comparison</h3>
          <BatchComparisonChart batches={data.batch_comparison} />
        </div>

        <div className="lg:col-span-6 card-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Recently Submitted Attendance</h3>
            <button type="button" onClick={() => navigate('/trainer/attendance/history')} className="text-xs font-semibold text-academic hover:underline">
              History
            </button>
          </div>
          {data.recently_submitted.length === 0 ? (
            <EmptyState title="No submissions yet" />
          ) : (
            <div className="divide-y divide-borderSoft text-xs">
              {data.recently_submitted.map((sub) => (
                <div key={sub.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-ink">{sub.batch_name}</p>
                    <p className="text-muted">{formatReadableDate(sub.attendance_date)} · {sub.total_marked} learners</p>
                  </div>
                  <span className="text-muted tabular-nums">{formatDateTime(sub.submitted_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
};

export const MyBatchesPage: React.FC = () => {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['trainer-batches'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; batch_code: string; name: string; course_name: string; start_date: string; end_date: string; status: string; total_learners: number }> }>('/batches?page=1&page_size=50')).data,
  });

  return (
    <AppShell title="My Assigned Batches" breadcrumbs={[{ label: 'Teaching' }, { label: 'My Batches' }]}>
      {isLoading ? (
        <CardSkeleton rows={4} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : !(data?.items?.length) ? (
        <div className="card-surface"><EmptyState title="No batches assigned" description="Contact an administrator to get assigned to training batches." /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {data.items.map((b) => (
            <div key={b.id} className="card-surface p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-navy">{b.batch_code}</span>
                  <StatusBadge status={b.status} />
                </div>
                <h3 className="mt-2 text-base font-bold text-ink">{b.name}</h3>
                <p className="text-xs text-muted">{b.course_name}</p>
                <div className="mt-3 space-y-1 text-xs text-ink">
                  <p>Schedule: {formatReadableDate(b.start_date)} – {formatReadableDate(b.end_date)}</p>
                  <p>Active Learners: <strong className="tabular-nums">{b.total_learners}</strong></p>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-3 border-t border-borderSoft">
                <button
                  type="button"
                  onClick={() => navigate(`/trainer/learners?batch_id=${b.id}`)}
                  className="flex-1 rounded-lg border border-borderSoft py-2 text-xs font-semibold text-ink hover:bg-slate-50"
                >
                  View Learners
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/trainer/attendance/mark?batch_id=${b.id}`)}
                  className="flex-1 rounded-lg bg-academic py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Mark Attendance
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
};

export const MyLearnersPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [batchId, setBatchId] = useState(searchParams.get('batch_id') || '');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data: batchesData } = useQuery({
    queryKey: ['trainer-batches-select'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; name: string }> }>('/batches?page=1&page_size=50')).data,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['trainer-learners', batchId, search, page],
    queryFn: async () => {
      const p = new URLSearchParams({ page: String(page), page_size: '25' });
      if (batchId) p.set('batch_id', batchId);
      if (search.trim()) p.set('search', search.trim());
      return (await api.get(`/learners?${p}`)).data;
    },
  });

  interface TrLearnerRow {
    id: number;
    learner_code: string;
    full_name: string;
    email: string;
    mobile_number?: string | null;
    active_batch_name?: string | null;
    course_name: string;
    status: string;
  }

  const columns: ColumnDef<TrLearnerRow>[] = [
    { key: 'code', header: 'Learner ID', render: (r) => <span className="font-mono text-xs font-semibold text-navy">{r.learner_code}</span> },
    { key: 'name', header: 'Full Name', render: (r) => <span className="font-semibold text-xs text-ink">{r.full_name}</span> },
    { key: 'email', header: 'Email', render: (r) => <span className="text-xs text-muted">{r.email}</span> },
    { key: 'mobile', header: 'Mobile', render: (r) => <span className="text-xs">{r.mobile_number || '—'}</span> },
    { key: 'batch', header: 'Batch', render: (r) => <span className="text-xs font-medium">{r.active_batch_name}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <AppShell title="My Learners" breadcrumbs={[{ label: 'Teaching' }, { label: 'My Learners' }]}>
      <div className="card-surface p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="h-4 w-4 text-muted absolute left-3 top-3" />
          <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search learner..." className="w-full h-10 pl-9 pr-3 rounded-lg border border-borderSoft text-sm" />
        </div>
        <select value={batchId} onChange={(e) => { setBatchId(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white">
          <option value="">All Assigned Batches</option>
          {(batchesData?.items || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>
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

export const TrainerMarkAttendancePage: React.FC = () => {
  const [params] = useSearchParams();
  const initialBatch = params.get('batch_id') ? Number(params.get('batch_id')) : undefined;
  return (
    <AppShell title="Mark Daily Attendance" breadcrumbs={[{ label: 'Teaching' }, { label: 'Mark Attendance' }]}>
      <AttendanceSectionLayout roleScope="trainer">
        <AttendanceMarkerView initialBatchId={initialBatch} />
      </AttendanceSectionLayout>
    </AppShell>
  );
};

export const TrainerReportsHubPage: React.FC = () => {
  const [tab, setTab] = useState<'daily' | 'monthly' | 'batches'>('daily');

  const tabs: Array<{
    id: 'daily' | 'monthly' | 'batches';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'daily', label: 'Daily Report', icon: FileSpreadsheet },
    { id: 'monthly', label: 'Monthly Report', icon: BarChart3 },
    { id: 'batches', label: 'Batch Report', icon: FileBarChart },
  ];

  const topNav = (
    <nav
      aria-label="Trainer reports navigation"
      className="card-surface p-1.5 flex items-center gap-1.5 overflow-x-auto no-print"
    >
      {tabs.map((item) => {
        const Icon = item.icon;
        const isActive = tab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`group relative inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-[13px] font-medium whitespace-nowrap transition-all duration-200 ${
              isActive
                ? 'bg-gradient-to-r from-[#1D2B7B] to-[#2563EB] text-white font-semibold shadow-sm'
                : 'text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1D2B7B]'
            }`}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-lg transition-colors ${
                isActive
                  ? 'bg-white/15 text-white'
                  : 'bg-slate-100 text-[#64748B] group-hover:bg-white group-hover:text-[#2563EB]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
            </span>
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      {tab === 'daily' && <DailyReportsPage roleScope="trainer" topNav={topNav} />}
      {tab === 'monthly' && <MonthlyReportsPage roleScope="trainer" topNav={topNav} />}
      {tab === 'batches' && <BatchReportsPage roleScope="trainer" topNav={topNav} />}
    </>
  );
};
