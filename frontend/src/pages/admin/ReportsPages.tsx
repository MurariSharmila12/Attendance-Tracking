import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet, Printer, RotateCcw, Search } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { DataTable, ColumnDef } from '../../components/tables/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { BatchComparisonChart } from '../../components/charts/AttendanceCharts';
import { CardSkeleton, EmptyState, ErrorState } from '../../components/common/Feedback';
import { useToast } from '../../components/common/ToastProvider';
import { api, extractErrorMessage, getApiBaseUrl, STORAGE_ACCESS_KEY } from '../../services/api';
import { getISTYearMonth, todayISTString } from '../../utils/date';

async function triggerReportDownload(
  params: URLSearchParams,
  fallbackName: string,
  showToast: (msg: string, v?: 'success' | 'error' | 'info') => void
) {
  try {
    const token = localStorage.getItem(STORAGE_ACCESS_KEY);
    const res = await fetch(`${getApiBaseUrl()}/reports/export?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Failed to export report');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fallbackName;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Report exported successfully.', 'success');
  } catch (err) {
    showToast(extractErrorMessage(err), 'error');
  }
}

export const DailyReportsPage: React.FC<{
  roleScope?: 'admin' | 'trainer';
  topNav?: React.ReactNode;
}> = ({
  roleScope = 'admin',
  topNav,
}) => {
  const { showToast } = useToast();
  const [attDate, setAttDate] = useState(todayISTString());
  const [batchId, setBatchId] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data: batchesData } = useQuery({
    queryKey: ['batches-rep'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; name: string }> }>('/batches?page=1&page_size=100')).data,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['daily-report', attDate, batchId, status, search, page],
    queryFn: async () => {
      const p = new URLSearchParams({ attendance_date: attDate, page: String(page), page_size: '25' });
      if (batchId) p.set('batch_id', batchId);
      if (status) p.set('status', status);
      if (search.trim()) p.set('search', search.trim());
      return (await api.get(`/reports/daily?${p}`)).data;
    },
  });

  const exportFile = (format: 'xlsx' | 'csv') => {
    const p = new URLSearchParams({ report_type: 'daily', format, attendance_date: attDate });
    if (batchId) p.set('batch_id', batchId);
    if (status) p.set('status', status);
    if (search.trim()) p.set('search', search.trim());
    triggerReportDownload(p, `daily_attendance_${attDate}.${format}`, showToast);
  };

  interface DailyRow {
    learner_id: number;
    learner_code: string;
    learner_name: string;
    batch_id: number;
    batch_name: string;
    attendance_date: string;
    status: string;
    remarks: string;
  }

  const columns: ColumnDef<DailyRow>[] = [
    { key: 'code', header: 'Learner ID', render: (r) => <span className="font-mono text-xs font-semibold text-navy">{r.learner_code}</span> },
    { key: 'name', header: 'Learner Name', render: (r) => <span className="font-semibold text-xs text-ink">{r.learner_name}</span> },
    { key: 'batch', header: 'Batch', render: (r) => <span className="text-xs">{r.batch_name}</span> },
    { key: 'date', header: 'Date', render: (r) => <span className="text-xs tabular-nums">{r.attendance_date}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'remarks', header: 'Remarks', render: (r) => <span className="text-xs text-muted">{r.remarks || '—'}</span> },
  ];

  const summary = data?.summary || {};

  return (
    <AppShell title="Daily Attendance Report" breadcrumbs={[{ label: roleScope === 'admin' ? 'Reports' : 'Analytics' }, { label: 'Daily Report' }]}>
      {topNav}
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <input type="date" value={attDate} onChange={(e) => { setAttDate(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-borderSoft px-3 text-sm" />
          <select value={batchId} onChange={(e) => { setBatchId(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white">
            <option value="">All Batches</option>
            {(batchesData?.items || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white">
            <option value="">All Statuses</option>
            <option value="present">Present</option>
            <option value="absent">Absent</option>
            <option value="late">Late</option>
            <option value="on_leave">On Leave</option>
            <option value="pending_leave">Pending Leave</option>
            <option value="unmarked">Unmarked</option>
          </select>
          <div className="relative min-w-[180px]">
            <Search className="h-4 w-4 text-muted absolute left-3 top-3" />
            <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search learner..." className="h-10 pl-9 pr-3 rounded-lg border border-borderSoft text-sm" />
          </div>
          <button
            type="button"
            onClick={() => { setBatchId(''); setStatus(''); setSearch(''); setPage(1); }}
            className="inline-flex items-center gap-1 rounded-lg border border-borderSoft px-3 h-10 text-xs font-medium text-muted hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Clear
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => exportFile('xlsx')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700">
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
          </button>
          <button type="button" onClick={() => exportFile('csv')} className="inline-flex items-center gap-1.5 rounded-lg border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50">
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50">
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
        {[
          { label: 'Total', value: summary.total_learners ?? 0 },
          { label: 'Present', value: summary.present ?? 0 },
          { label: 'Absent', value: summary.absent ?? 0 },
          { label: 'Late', value: summary.late ?? 0 },
          { label: 'Approved Leave', value: summary.on_leave ?? 0 },
          { label: 'Pending / Unmarked', value: summary.pending_or_unmarked ?? 0 },
        ].map((s) => (
          <div key={s.label} className="card-surface px-4 py-3">
            <p className="text-[11px] font-medium text-muted">{s.label}</p>
            <p className="text-xl font-bold text-ink tabular-nums mt-0.5">{s.value}</p>
          </div>
        ))}
      </div>

      {isLoading ? (
        <CardSkeleton rows={6} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data?.items || []} total={data?.total || 0} page={page} pageSize={25} onPageChange={setPage} rowKey={(r) => `${r.learner_id}-${r.batch_id}`} />
      )}
    </AppShell>
  );
};

export const MonthlyReportsPage: React.FC<{
  roleScope?: 'admin' | 'trainer';
  topNav?: React.ReactNode;
}> = ({
  roleScope = 'admin',
  topNav,
}) => {
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();
  const initialYM = getISTYearMonth();
  const [month, setMonth] = useState(initialYM.month);
  const [year, setYear] = useState(initialYM.year);
  const [batchId, setBatchId] = useState(searchParams.get('batch_id') || '');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('learner_name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const { data: batchesData } = useQuery({
    queryKey: ['batches-rep'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; name: string }> }>('/batches?page=1&page_size=100')).data,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['monthly-report', year, month, batchId, search, sortBy, sortDir, page],
    queryFn: async () => {
      const p = new URLSearchParams({
        year: String(year),
        month: String(month),
        sort_by: sortBy,
        sort_dir: sortDir,
        page: String(page),
        page_size: '25',
      });
      if (batchId) p.set('batch_id', batchId);
      if (search.trim()) p.set('search', search.trim());
      return (await api.get(`/reports/monthly?${p}`)).data;
    },
  });

  const exportFile = (format: 'xlsx' | 'csv') => {
    const p = new URLSearchParams({ report_type: 'monthly', format, year: String(year), month: String(month) });
    if (batchId) p.set('batch_id', batchId);
    if (search.trim()) p.set('search', search.trim());
    triggerReportDownload(p, `monthly_attendance_${year}_${String(month).padStart(2, '0')}.${format}`, showToast);
  };

  interface MonthlyRow {
    learner_id: number;
    learner_code: string;
    learner_name: string;
    batch_id: number;
    batch_name: string;
    total_working_days: number;
    present_days: number;
    absent_days: number;
    late_days: number;
    approved_leave_days: number;
    countable_working_days: number;
    percentage_display: string;
    unresolved_records: number;
  }

  const columns: ColumnDef<MonthlyRow>[] = [
    { key: 'code', header: 'Learner ID', render: (r) => <span className="font-mono text-xs font-semibold text-navy">{r.learner_code}</span> },
    { key: 'name', header: 'Learner Name', render: (r) => <span className="font-semibold text-xs text-ink">{r.learner_name}</span> },
    { key: 'batch', header: 'Batch', render: (r) => <span className="text-xs">{r.batch_name}</span> },
    { key: 'work', header: 'Working', render: (r) => <span className="tabular-nums text-xs">{r.total_working_days}</span> },
    { key: 'pres', header: 'Present', render: (r) => <span className="tabular-nums text-xs font-semibold text-[#16A34A]">{r.present_days}</span> },
    { key: 'late', header: 'Late', render: (r) => <span className="tabular-nums text-xs text-[#D97706]">{r.late_days}</span> },
    { key: 'abs', header: 'Absent', render: (r) => <span className="tabular-nums text-xs text-[#DC2626]">{r.absent_days}</span> },
    { key: 'lv', header: 'Leave', render: (r) => <span className="tabular-nums text-xs text-[#2563EB]">{r.approved_leave_days}</span> },
    { key: 'cnt', header: 'Countable', render: (r) => <span className="tabular-nums text-xs font-medium">{r.countable_working_days}</span> },
    { key: 'pct', header: 'Attendance %', render: (r) => <span className="tabular-nums text-xs font-bold text-navy">{r.percentage_display}</span> },
    { key: 'unres', header: 'Unresolved', render: (r) => <span className="tabular-nums text-xs text-muted">{r.unresolved_records}</span> },
  ];

  return (
    <AppShell title="Monthly Attendance Report" breadcrumbs={[{ label: roleScope === 'admin' ? 'Reports' : 'Analytics' }, { label: 'Monthly Report' }]}>
      {topNav}
      <div className="card-surface p-3.5 flex flex-wrap items-center justify-between gap-2.5 no-print">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <select value={month} onChange={(e) => { setMonth(Number(e.target.value)); setPage(1); }} className="h-9 rounded-lg border border-borderSoft px-2.5 text-[13px] bg-white">
            {Array.from({ length: 12 }, (_, idx) => (
              <option key={idx + 1} value={idx + 1}>{new Date(2026, idx, 1).toLocaleString('en-IN', { month: 'long' })}</option>
            ))}
          </select>
          <select value={year} onChange={(e) => { setYear(Number(e.target.value)); setPage(1); }} className="h-9 rounded-lg border border-borderSoft px-2.5 text-[13px] bg-white">
            {[year - 1, year, year + 1].map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <select value={batchId} onChange={(e) => { setBatchId(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-borderSoft px-2.5 text-[13px] bg-white">
            <option value="">All Batches</option>
            {(batchesData?.items || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search learner..." className="h-9 w-40 px-2.5 rounded-lg border border-borderSoft text-[13px]" />
          <select value={`${sortBy}:${sortDir}`} onChange={(e) => { const [sb, sd] = e.target.value.split(':'); setSortBy(sb); setSortDir(sd as 'asc' | 'desc'); }} className="h-9 rounded-lg border border-borderSoft px-2.5 text-[13px] bg-white">
            <option value="learner_name:asc">Name (A-Z)</option>
            <option value="attendance_percentage:desc">Attendance % (High-Low)</option>
            <option value="attendance_percentage:asc">Attendance % (Low-High)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => exportFile('xlsx')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"><FileSpreadsheet className="h-3.5 w-3.5" /> Excel</button>
          <button type="button" onClick={() => exportFile('csv')} className="inline-flex items-center gap-1.5 rounded-lg border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50"><Download className="h-3.5 w-3.5" /> CSV</button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50"><Printer className="h-3.5 w-3.5" /> Print</button>
        </div>
      </div>

      {isLoading ? (
        <CardSkeleton rows={6} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data?.items || []} total={data?.total || 0} page={page} pageSize={25} onPageChange={setPage} rowKey={(r) => `${r.learner_id}-${r.batch_id}`} />
      )}
    </AppShell>
  );
};

export const IndividualReportsPage: React.FC<{ roleScope?: 'admin' | 'trainer' }> = ({
  roleScope = 'admin',
}) => {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const learnerId = searchParams.get('learner_id') || '';

  const setLearnerId = (id: string) => {
    if (id) {
      setSearchParams({ learner_id: id });
    } else {
      setSearchParams({});
    }
  };

  const { data: learnersData } = useQuery({
    queryKey: ['learners-ind-rep'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; full_name: string; learner_code: string; active_batch_name?: string }> }>('/learners?page=1&page_size=200')).data,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['individual-report', learnerId],
    queryFn: async () => (await api.get(`/reports/individual/${learnerId}`)).data,
    enabled: Boolean(learnerId),
  });

  const exportFile = (format: 'xlsx' | 'csv') => {
    if (!learnerId) return;
    const p = new URLSearchParams({ report_type: 'individual', format, learner_id: learnerId });
    triggerReportDownload(p, `individual_report_${learnerId}.${format}`, showToast);
  };

  return (
    <AppShell title="Individual Learner Report" breadcrumbs={[{ label: roleScope === 'admin' ? 'Reports' : 'Analytics' }, { label: 'Individual Report' }]}>
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <select value={learnerId} onChange={(e) => setLearnerId(e.target.value)} className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white min-w-[280px]">
          <option value="">Select a learner...</option>
          {(learnersData?.items || []).map((l) => (
            <option key={l.id} value={l.id}>{l.full_name} ({l.learner_code}) — {l.active_batch_name || 'Unassigned'}</option>
          ))}
        </select>

        {learnerId && (
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => exportFile('xlsx')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"><FileSpreadsheet className="h-3.5 w-3.5" /> Excel</button>
            <button type="button" onClick={() => exportFile('csv')} className="inline-flex items-center gap-1.5 rounded-lg border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50"><Download className="h-3.5 w-3.5" /> CSV</button>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50"><Printer className="h-3.5 w-3.5" /> Print</button>
          </div>
        )}
      </div>

      {!learnerId ? (
        <div className="card-surface">
          <EmptyState title="Select a learner" description="Choose any learner above to inspect their comprehensive attendance and leave summary." />
        </div>
      ) : isLoading ? (
        <CardSkeleton rows={6} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : data && (
        <div className="space-y-6">
          <div className="card-surface p-5 grid grid-cols-1 md:grid-cols-5 gap-4">
            <div className="md:col-span-2">
              <p className="text-xs text-muted">{data.learner.learner_code} · {data.learner.course_name}</p>
              <h2 className="text-lg font-bold text-ink mt-0.5">{data.learner.full_name}</h2>
              <p className="text-xs text-muted mt-1">Batch: {data.learner.batch_name} · Joined {data.learner.joining_date}</p>
            </div>
            <div><p className="text-xs text-muted">Attendance %</p><p className="text-2xl font-bold text-navy">{data.summary.percentage_display}</p></div>
            <div><p className="text-xs text-muted">Present / Late</p><p className="text-xl font-bold text-[#16A34A]">{data.summary.present_days} / {data.summary.late_days}</p></div>
            <div><p className="text-xs text-muted">Absent / Leave</p><p className="text-xl font-bold text-ink">{data.summary.absent_days} / {data.summary.approved_leave_days}</p></div>
          </div>

          <div className="card-surface overflow-hidden">
            <div className="px-5 py-3.5 border-b border-borderSoft font-semibold text-sm text-ink">Monthly Attendance Summary</div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-borderSoft text-xs">
                <thead className="bg-slate-50 text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Month</th>
                    <th className="px-4 py-2.5 text-left">Working</th>
                    <th className="px-4 py-2.5 text-left">Present</th>
                    <th className="px-4 py-2.5 text-left">Late</th>
                    <th className="px-4 py-2.5 text-left">Absent</th>
                    <th className="px-4 py-2.5 text-left">Leave</th>
                    <th className="px-4 py-2.5 text-left">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borderSoft">
                  {data.monthly_breakdown.map((m: { month: string; working_days: number; present_days: number; late_days: number; absent_days: number; approved_leave_days: number; percentage_display: string }) => (
                    <tr key={m.month}>
                      <td className="px-4 py-2.5 font-semibold text-ink">{m.month}</td>
                      <td className="px-4 py-2.5 tabular-nums">{m.working_days}</td>
                      <td className="px-4 py-2.5 tabular-nums text-[#16A34A]">{m.present_days}</td>
                      <td className="px-4 py-2.5 tabular-nums text-[#D97706]">{m.late_days}</td>
                      <td className="px-4 py-2.5 tabular-nums text-[#DC2626]">{m.absent_days}</td>
                      <td className="px-4 py-2.5 tabular-nums text-[#2563EB]">{m.approved_leave_days}</td>
                      <td className="px-4 py-2.5 tabular-nums font-bold text-navy">{m.percentage_display}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};

export const BatchReportsPage: React.FC<{
  roleScope?: 'admin' | 'trainer';
  topNav?: React.ReactNode;
}> = ({
  roleScope = 'admin',
  topNav,
}) => {
  const { showToast } = useToast();
  const [status, setStatus] = useState('active');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['batch-wise-report', status],
    queryFn: async () => (await api.get(`/reports/batch-wise?${status ? `status=${status}` : ''}`)).data,
  });

  const exportFile = (format: 'xlsx' | 'csv') => {
    const p = new URLSearchParams({ report_type: 'batch', format });
    if (status) p.set('status', status);
    triggerReportDownload(p, `batch_wise_attendance.${format}`, showToast);
  };

  return (
    <AppShell title="Batch-wise Attendance Report" breadcrumbs={[{ label: roleScope === 'admin' ? 'Reports' : 'Analytics' }, { label: 'Batch-wise Report' }]}>
      {topNav}
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white">
          <option value="">All Batches</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="inactive">Inactive</option>
        </select>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => exportFile('xlsx')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"><FileSpreadsheet className="h-3.5 w-3.5" /> Excel</button>
          <button type="button" onClick={() => exportFile('csv')} className="inline-flex items-center gap-1.5 rounded-lg border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50"><Download className="h-3.5 w-3.5" /> CSV</button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50"><Printer className="h-3.5 w-3.5" /> Print</button>
        </div>
      </div>

      {isLoading ? (
        <CardSkeleton rows={5} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : data && (
        <div className="space-y-6">
          <div className="card-surface p-5">
            <h3 className="text-sm font-semibold text-ink mb-3">Batch Attendance Percentage Comparison</h3>
            <BatchComparisonChart
              batches={(data.items || []).map((b: { batch_id: number; batch_name: string; average_attendance_percentage: number | null }) => ({
                batch_id: b.batch_id,
                batch_name: b.batch_name,
                attendance_percentage: b.average_attendance_percentage,
              }))}
            />
          </div>

          <div className="card-surface overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-borderSoft text-xs">
                <thead className="bg-slate-50 text-muted uppercase">
                  <tr>
                    <th className="px-4 py-3 text-left">Batch</th>
                    <th className="px-4 py-3 text-left">Assigned Trainer(s)</th>
                    <th className="px-4 py-3 text-left">Learners</th>
                    <th className="px-4 py-3 text-left">Present</th>
                    <th className="px-4 py-3 text-left">Absent</th>
                    <th className="px-4 py-3 text-left">Late</th>
                    <th className="px-4 py-3 text-left">Leave</th>
                    <th className="px-4 py-3 text-left">Avg %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borderSoft">
                  {(data.items || []).map((b: { batch_id: number; batch_name: string; batch_code: string; assigned_trainer: string; total_learners: number; total_present: number; total_absent: number; total_late: number; total_approved_leave: number; percentage_display: string }) => (
                    <tr key={b.batch_id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{b.batch_name}</p>
                        <p className="text-[11px] text-muted">{b.batch_code}</p>
                      </td>
                      <td className="px-4 py-3 text-ink">{b.assigned_trainer}</td>
                      <td className="px-4 py-3 tabular-nums font-semibold">{b.total_learners}</td>
                      <td className="px-4 py-3 tabular-nums text-[#16A34A]">{b.total_present}</td>
                      <td className="px-4 py-3 tabular-nums text-[#DC2626]">{b.total_absent}</td>
                      <td className="px-4 py-3 tabular-nums text-[#D97706]">{b.total_late}</td>
                      <td className="px-4 py-3 tabular-nums text-[#2563EB]">{b.total_approved_leave}</td>
                      <td className="px-4 py-3 tabular-nums font-bold text-navy">{b.percentage_display}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
