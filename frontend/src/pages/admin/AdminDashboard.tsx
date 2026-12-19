import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Award,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileBarChart,
  GraduationCap,
  Plane,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { KPICard } from '../../components/common/KPICard';
import { StatusBadge } from '../../components/common/StatusBadge';
import {
  CardSkeleton,
  ConfirmDialog,
  ErrorState,
  SlideOverDrawer,
} from '../../components/common/Feedback';
import {
  AttendanceTrendChart,
  BatchComparisonChart,
} from '../../components/charts/AttendanceCharts';
import { useToast } from '../../components/common/ToastProvider';
import { api, extractErrorMessage } from '../../services/api';
import { formatDateTime, formatReadableDate } from '../../utils/date';

interface AdminDashboardData {
  academic_date: string;
  is_today_working_day: boolean;
  today_non_working_reason?: string | null;
  latest_working_date: string;
  latest_working_day_overview: { present: number; absent: number; late: number; on_leave: number; unmarked: number; total: number };
  kpis: {
    total_learners: number;
    total_trainers: number;
    active_batches: number;
    present_today: number;
    absent_today: number;
    late_today: number;
    approved_leave_today: number;
    pending_leave_applications: number;
    overall_attendance_percentage: number | null;
    overall_percentage_display: string;
    deltas: {
      present_vs_yesterday: number | null;
      attendance_vs_prev_month: number | null;
    };
  };
  attendance_trends: Array<{ label: string; attendance_percentage: number | null; present: number; absent: number; late: number }>;
  today_overview: { present: number; absent: number; late: number; on_leave: number; unmarked: number; total: number };
  batch_comparison: Array<{ batch_id: number; batch_name: string; attendance_percentage: number | null; total_learners: number }>;
  monthly_overview: { year: number; month: number; series: Array<{ week: string; present: number; absent: number; late: number; on_leave: number }> };
  pending_leave_requests: Array<{
    id: number;
    learner_id: number;
    learner_code: string;
    learner_name: string;
    batch_name: string;
    leave_type: string;
    from_date: string;
    to_date: string;
    submitted_at: string;
    status: string;
  }>;
  recent_activity: Array<{
    id: number;
    action: string;
    summary: string;
    actor_name: string;
    created_at: string;
  }>;
}

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const now = new Date();
  const [trendRange, setTrendRange] = useState<'7d' | '30d' | 'monthly'>('30d');
  const selMonth = now.getMonth() + 1;
  const selYear = now.getFullYear();
  const [selectedLeaveId, setSelectedLeaveId] = useState<number | null>(null);
  const [decisionRemarks, setDecisionRemarks] = useState('');
  const [confirmDecision, setConfirmDecision] = useState<'approved' | 'rejected' | null>(null);
  const [deciding, setDeciding] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin-dashboard', trendRange, selMonth, selYear],
    queryFn: async () => {
      const res = await api.get<AdminDashboardData>(
        `/dashboard/admin?trend_range=${trendRange}&month=${selMonth}&year=${selYear}`
      );
      return res.data;
    },
  });

  const { data: leaveDetail } = useQuery({
    queryKey: ['leave-detail', selectedLeaveId],
    queryFn: async () => {
      const res = await api.get(`/leaves/${selectedLeaveId}`);
      return res.data;
    },
    enabled: Boolean(selectedLeaveId),
  });

  const handleLeaveDecision = async () => {
    if (!selectedLeaveId || !confirmDecision) return;
    setDeciding(true);
    try {
      const action = confirmDecision === 'approved' ? 'approve' : 'reject';
      await api.post(`/leaves/${selectedLeaveId}/${action}`, { remarks: decisionRemarks || undefined });
      showToast(`Leave request ${confirmDecision} successfully.`, 'success');
      setConfirmDecision(null);
      setSelectedLeaveId(null);
      setDecisionRemarks('');
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setDeciding(false);
    }
  };

  if (isLoading) {
    return (
      <AppShell title="Welcome, Administrator" breadcrumbs={[{ label: 'Overview' }, { label: 'Dashboard' }]}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <CardSkeleton key={i} rows={1} />
          ))}
        </div>
      </AppShell>
    );
  }

  if (isError || !data) {
    return (
      <AppShell title="Welcome, Administrator" breadcrumbs={[{ label: 'Overview' }, { label: 'Dashboard' }]}>
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      </AppShell>
    );
  }

  const { kpis } = data;
  const monthDelta = kpis.deltas.attendance_vs_prev_month;
  const deltaText =
    monthDelta !== null
      ? `${monthDelta >= 0 ? '+' : ''}${monthDelta.toFixed(2)}% vs last month`
      : 'Current month to date';

  return (
    <AppShell title="Welcome, Administrator" breadcrumbs={[{ label: 'Overview' }, { label: 'Dashboard' }]}>
      <div className="card-surface px-4 py-3 flex flex-wrap xl:flex-nowrap items-center gap-2">
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 w-full">
          <button
            type="button"
            onClick={() => navigate('/admin/learners')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50 whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5 text-academic" /> Add Learner
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/trainers')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50 whitespace-nowrap"
          >
            <UserCheck className="h-3.5 w-3.5 text-indigoAccent" /> Add Trainer
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/batches')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50 whitespace-nowrap"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-tealAccent" /> Create Batch
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/attendance/mark')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-academic px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <ClipboardCheck className="h-3.5 w-3.5" /> Mark Attendance
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/leaves/requests')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-2 text-xs font-semibold text-white hover:bg-navy/90 whitespace-nowrap"
          >
            <ClipboardList className="h-3.5 w-3.5" /> Review Leave
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/reports/monthly')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50 whitespace-nowrap"
          >
            <FileBarChart className="h-3.5 w-3.5 text-navy" /> Generate Report
          </button>
        </div>
      </div>

      {/* 8 Mandatory KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KPICard
          label="Total Learners"
          value={kpis.total_learners}
          icon={Users}
          tone="navy"
          subtext="Active academy learners"
          onClick={() => navigate('/admin/learners')}
        />
        <KPICard
          label="Total Trainers"
          value={kpis.total_trainers}
          icon={UserCheck}
          tone="indigo"
          subtext="Active faculty members"
          onClick={() => navigate('/admin/trainers')}
        />
        <KPICard
          label="Active Batches"
          value={kpis.active_batches}
          icon={GraduationCap}
          tone="teal"
          subtext="Running training cohorts"
          onClick={() => navigate('/admin/batches')}
        />
        <KPICard
          label="Present Today"
          value={kpis.present_today}
          icon={CheckCircle2}
          tone="green"
          subtext={`Late today: ${kpis.late_today} (counted attended)`}
          onClick={() => navigate('/admin/attendance/history')}
        />
        <KPICard
          label="Absent Today"
          value={kpis.absent_today}
          icon={XCircle}
          tone="red"
          subtext={
            kpis.deltas.present_vs_yesterday !== null
              ? `Present delta vs yesterday: ${kpis.deltas.present_vs_yesterday >= 0 ? '+' : ''}${kpis.deltas.present_vs_yesterday}`
              : "Today's recorded absences"
          }
          onClick={() => navigate('/admin/reports/daily')}
        />
        <KPICard
          label="Approved Leave Today"
          value={kpis.approved_leave_today}
          icon={Plane}
          tone="blue"
          subtext="Excluded from countable days"
          onClick={() => navigate('/admin/leaves/history')}
        />
        <KPICard
          label="Pending Leave Requests"
          value={kpis.pending_leave_applications}
          icon={Clock}
          tone="orange"
          subtext="Awaiting reviewer decision"
          onClick={() => navigate('/admin/leaves/requests')}
        />
        <KPICard
          label="Overall Attendance %"
          value={kpis.overall_percentage_display}
          icon={Award}
          tone="blue"
          subtext={deltaText}
          onClick={() => navigate('/admin/reports/monthly')}
        />
      </div>

      {/* Charts: Attendance Trends + Batch-wise Comparison (other charts live in Reports > Attendance Analytics) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">Attendance Trends</h3>
              <p className="text-xs text-muted">Daily academy attendance percentage across working days</p>
            </div>
            <div className="inline-flex rounded-lg border border-borderSoft p-0.5 bg-slate-50">
              {(['7d', '30d', 'monthly'] as const).map((rng) => (
                <button
                  key={rng}
                  type="button"
                  onClick={() => setTrendRange(rng)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                    trendRange === rng ? 'bg-white text-navy shadow-sm' : 'text-muted hover:text-ink'
                  }`}
                >
                  {rng === '7d' ? 'Last 7 Days' : rng === '30d' ? 'Last 30 Days' : '90-Day View'}
                </button>
              ))}
            </div>
          </div>
          <AttendanceTrendChart data={data.attendance_trends} />
        </div>

        <div className="card-surface p-5">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-ink">Batch-wise Attendance Comparison</h3>
            <p className="text-xs text-muted">Click any batch bar to inspect batch-wise reports</p>
          </div>
          <BatchComparisonChart
            batches={data.batch_comparison}
            onSelectBatch={(batchId) => navigate(`/admin/reports/monthly?batch_id=${batchId}`)}
          />
        </div>
      </div>

      {/* Bottom Row: Pending Leave Requests + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 card-surface overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-borderSoft">
            <div>
              <h3 className="text-sm font-semibold text-ink">Pending Leave Requests</h3>
              <p className="text-xs text-muted">Review and act on pending learner leave applications</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/leaves/requests')}
              className="text-xs font-semibold text-academic hover:underline"
            >
              View all
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-borderSoft text-xs">
              <thead className="bg-slate-50 text-muted uppercase">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Learner</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Batch</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Dates</th>
                  <th className="px-4 py-2.5 text-left font-semibold">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-borderSoft">
                {data.pending_leave_requests.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted">
                      No pending leave requests right now.
                    </td>
                  </tr>
                ) : (
                  data.pending_leave_requests.map((lv) => (
                    <tr key={lv.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{lv.learner_name}</p>
                        <p className="text-[11px] text-muted">{lv.learner_code}</p>
                      </td>
                      <td className="px-4 py-3 text-ink">{lv.batch_name}</td>
                      <td className="px-4 py-3 text-ink tabular-nums">
                        {formatReadableDate(lv.from_date)}
                        {lv.from_date !== lv.to_date && ` → ${formatReadableDate(lv.to_date)}`}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={lv.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedLeaveId(lv.id);
                            setDecisionRemarks('');
                          }}
                          className="rounded-lg bg-lightBlueBg px-2.5 py-1 font-semibold text-academic hover:bg-blue-100"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 card-surface p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-ink">Recent Academy Activity</h3>
            <button
              type="button"
              onClick={() => navigate('/admin/audit-logs')}
              className="text-xs font-semibold text-academic hover:underline"
            >
              Audit Logs
            </button>
          </div>
          <div className="space-y-3">
            {data.recent_activity.map((act) => (
              <div key={act.id} className="flex items-start gap-3 text-xs">
                <div className="h-7 w-7 rounded-lg bg-slate-100 text-navy flex items-center justify-center shrink-0 mt-0.5">
                  <Activity className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-ink font-medium">{act.summary}</p>
                  <p className="text-[11px] text-muted mt-0.5">
                    {act.actor_name} · {formatDateTime(act.created_at)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Review Leave Slide-Over Drawer */}
      <SlideOverDrawer
        open={Boolean(selectedLeaveId)}
        onClose={() => setSelectedLeaveId(null)}
        title="Review Leave Application"
        subtitle={leaveDetail ? `${leaveDetail.learner_name} (${leaveDetail.learner_code})` : 'Loading...'}
      >
        {leaveDetail && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl bg-slate-50 border border-borderSoft p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted">Batch</span>
                <span className="font-semibold text-ink">{leaveDetail.batch_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Type</span>
                <span className="font-semibold text-ink capitalize">
                  {leaveDetail.leave_type.replace('_', ' ')} ({leaveDetail.leave_days} day)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Dates</span>
                <span className="font-semibold text-ink">
                  {formatReadableDate(leaveDetail.from_date)} to {formatReadableDate(leaveDetail.to_date)}
                </span>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-muted uppercase">Reason</p>
              <p className="mt-1 text-sm text-ink bg-white border border-borderSoft rounded-xl p-3">
                {leaveDetail.reason}
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-muted uppercase mb-1.5">
                Reviewer Remarks
              </label>
              <textarea
                rows={3}
                value={decisionRemarks}
                onChange={(e) => setDecisionRemarks(e.target.value)}
                placeholder="Optional remarks for learner..."
                className="w-full rounded-xl border border-borderSoft p-3 text-sm"
              />
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDecision('approved')}
                className="flex-1 rounded-xl bg-[#16A34A] py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Approve Leave
              </button>
              <button
                type="button"
                onClick={() => setConfirmDecision('rejected')}
                className="flex-1 rounded-xl bg-[#DC2626] py-2.5 text-sm font-semibold text-white hover:bg-red-700"
              >
                Reject Leave
              </button>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      <ConfirmDialog
        open={Boolean(confirmDecision)}
        title={confirmDecision === 'approved' ? 'Approve Leave Request' : 'Reject Leave Request'}
        message={
          confirmDecision === 'approved'
            ? 'Approving this request will automatically mark eligible dates as On Leave and recalculate attendance.'
            : 'Are you sure you want to reject this leave request?'
        }
        confirmLabel={confirmDecision === 'approved' ? 'Confirm Approval' : 'Confirm Rejection'}
        variant={confirmDecision === 'rejected' ? 'danger' : 'primary'}
        loading={deciding}
        onCancel={() => setConfirmDecision(null)}
        onConfirm={handleLeaveDecision}
      />
    </AppShell>
  );
};
