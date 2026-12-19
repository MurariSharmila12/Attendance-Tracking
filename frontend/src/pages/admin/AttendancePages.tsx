import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardEdit, Search } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { AttendanceMarkerView } from '../../components/attendance/AttendanceMarkerView';
import { AttendanceSectionLayout } from '../../components/attendance/AttendanceSectionLayout';
import { DataTable, ColumnDef } from '../../components/tables/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { CardSkeleton, ErrorState, Modal } from '../../components/common/Feedback';
import { useToast } from '../../components/common/ToastProvider';
import { api, extractErrorMessage } from '../../services/api';
import { formatDateTime, formatReadableDate } from '../../utils/date';

export const AttendanceManagement: React.FC = () => (
  <AppShell title="Attendance Management" breadcrumbs={[{ label: 'Attendance' }, { label: 'Mark / Manage' }]}>
    <AttendanceSectionLayout roleScope="admin">
      <AttendanceMarkerView />
    </AttendanceSectionLayout>
  </AppShell>
);

interface AttendanceHistoryRow {
  id: number;
  learner_id: number;
  learner_code: string;
  learner_name: string;
  batch_id: number;
  batch_name: string;
  attendance_date: string;
  status: 'present' | 'absent' | 'late' | 'on_leave';
  remarks?: string | null;
  is_locked_by_leave: boolean;
}

export const AttendanceHistoryPage: React.FC<{ roleScope?: 'admin' | 'trainer' }> = ({
  roleScope = 'admin',
}) => {
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [batchId, setBatchId] = useState('');
  const [status, setStatus] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const [correcting, setCorrecting] = useState<AttendanceHistoryRow | null>(null);
  const [newStatus, setNewStatus] = useState<'present' | 'absent' | 'late' | 'on_leave'>('present');
  const [newRemarks, setNewRemarks] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: batchesData } = useQuery({
    queryKey: ['batches-att-history'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; name: string }> }>('/batches?page=1&page_size=100')).data,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['attendance-history', search, batchId, status, startDate, endDate, page],
    queryFn: async () => {
      const p = new URLSearchParams({ page: String(page), page_size: '25' });
      if (search.trim()) p.set('search', search.trim());
      if (batchId) p.set('batch_id', batchId);
      if (status) p.set('status', status);
      if (startDate) p.set('start_date', startDate);
      if (endDate) p.set('end_date', endDate);
      return (await api.get<{ items: AttendanceHistoryRow[]; total: number }>(`/attendance/history?${p}`)).data;
    },
  });

  const openCorrect = (row: AttendanceHistoryRow) => {
    setCorrecting(row);
    setNewStatus(row.status);
    setNewRemarks(row.remarks || '');
    setReason('');
  };

  const handleCorrect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correcting) return;
    setSaving(true);
    try {
      const res = await api.patch(`/attendance/${correcting.id}/correct`, {
        new_status: newStatus,
        new_remarks: newRemarks || null,
        reason,
      });
      showToast(res.data.message || 'Attendance corrected and audited.', 'success');
      setCorrecting(null);
      qc.invalidateQueries({ queryKey: ['attendance-history'] });
      qc.invalidateQueries({ queryKey: ['attendance-audit-logs'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<AttendanceHistoryRow>[] = [
    { key: 'date', header: 'Date', render: (r) => <span className="text-xs font-medium tabular-nums">{formatReadableDate(r.attendance_date)}</span> },
    {
      key: 'learner',
      header: 'Learner',
      render: (r) => (
        <div>
          <p className="font-semibold text-ink text-xs">{r.learner_name}</p>
          <p className="text-[11px] text-muted">{r.learner_code}</p>
        </div>
      ),
    },
    { key: 'batch', header: 'Batch', render: (r) => <span className="text-xs">{r.batch_name}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'remarks', header: 'Remarks', render: (r) => <span className="text-xs text-muted">{r.remarks || '—'}</span> },
    {
      key: 'actions',
      header: 'Correction',
      render: (r) => (
        <button
          type="button"
          onClick={() => openCorrect(r)}
          className="inline-flex items-center gap-1 rounded-lg border border-borderSoft px-2.5 py-1 text-xs font-semibold text-ink hover:bg-lightBlueBg hover:text-academic"
        >
          <ClipboardEdit className="h-3.5 w-3.5" /> Correct
        </button>
      ),
    },
  ];

  return (
    <AppShell title="Attendance History" breadcrumbs={[{ label: roleScope === 'admin' ? 'Attendance' : 'Teaching' }, { label: 'Attendance History' }]}>
      <AttendanceSectionLayout roleScope={roleScope}>
      <div className="card-surface p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-muted absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search learner..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-borderSoft text-sm"
          />
        </div>
        <select value={batchId} onChange={(e) => { setBatchId(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white">
          <option value="">All Batches</option>
          {(batchesData?.items || []).map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white">
          <option value="">All Statuses</option>
          <option value="present">Present</option>
          <option value="absent">Absent</option>
          <option value="late">Late</option>
          <option value="on_leave">Approved Leave</option>
        </select>
        <input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-borderSoft px-3 text-sm" aria-label="From date" />
        <input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-borderSoft px-3 text-sm" aria-label="To date" />
      </div>

      {isLoading ? (
        <CardSkeleton rows={6} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data?.items || []} total={data?.total || 0} page={page} pageSize={25} onPageChange={setPage} rowKey={(r) => r.id} />
      )}

      <Modal
        open={Boolean(correcting)}
        onClose={() => setCorrecting(null)}
        title="Correct Attendance Record"
        subtitle={correcting ? `${correcting.learner_name} (${correcting.learner_code}) — ${formatReadableDate(correcting.attendance_date)}` : ''}
      >
        <form onSubmit={handleCorrect} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">New Attendance Status</label>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as AttendanceHistoryRow['status'])}
              className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white"
            >
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="late">Late</option>
              <option value="on_leave">On Leave</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Updated Remarks</label>
            <input type="text" value={newRemarks} onChange={(e) => setNewRemarks(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Audit Reason (Mandatory)</label>
            <textarea required minLength={3} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain why this attendance record is being corrected..." className="w-full rounded-lg border border-borderSoft p-2.5 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCorrecting(null)} className="rounded-lg border border-borderSoft px-4 py-2 text-sm font-medium">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-academic px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
              {saving ? 'Recording...' : 'Save Audited Correction'}
            </button>
          </div>
        </form>
      </Modal>
      </AttendanceSectionLayout>
    </AppShell>
  );
};

interface AuditRow {
  id: number;
  learner_code: string;
  learner_name: string;
  batch_name: string;
  attendance_date: string;
  old_status: string;
  new_status: string;
  reason: string;
  corrected_by_name: string;
  corrected_at: string;
}

export const AttendanceCorrectionsPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['attendance-audit-logs', page],
    queryFn: async () => (await api.get<{ items: AuditRow[]; total: number }>(`/audit-logs/attendance?page=${page}&page_size=25`)).data,
  });

  const columns: ColumnDef<AuditRow>[] = [
    { key: 'date', header: 'Att. Date', render: (r) => <span className="text-xs tabular-nums">{formatReadableDate(r.attendance_date)}</span> },
    {
      key: 'learner',
      header: 'Learner',
      render: (r) => (
        <div>
          <p className="font-semibold text-xs text-ink">{r.learner_name}</p>
          <p className="text-[11px] text-muted">{r.learner_code} · {r.batch_name}</p>
        </div>
      ),
    },
    {
      key: 'change',
      header: 'Change',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge status={r.old_status} />
          <span className="text-xs text-muted">→</span>
          <StatusBadge status={r.new_status} />
        </div>
      ),
    },
    { key: 'reason', header: 'Reason', render: (r) => <span className="text-xs text-ink">{r.reason}</span> },
    { key: 'by', header: 'Corrected By', render: (r) => <span className="text-xs font-medium">{r.corrected_by_name}</span> },
    { key: 'at', header: 'Timestamp', render: (r) => <span className="text-xs text-muted tabular-nums">{formatDateTime(r.corrected_at)}</span> },
  ];

  return (
    <AppShell title="Attendance Corrections & Audit Trail" breadcrumbs={[{ label: 'Attendance' }, { label: 'Corrections' }]}>
      <AttendanceSectionLayout roleScope="admin">
      <p className="text-xs text-muted">
        Every attendance modification is permanently recorded below with old/new values, reason, responsible user, and timestamp. To correct a record, open Attendance History and click Correct.
      </p>
      {isLoading ? (
        <CardSkeleton rows={6} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data?.items || []} total={data?.total || 0} page={page} pageSize={25} onPageChange={setPage} rowKey={(r) => r.id} />
      )}
      </AttendanceSectionLayout>
    </AppShell>
  );
};
