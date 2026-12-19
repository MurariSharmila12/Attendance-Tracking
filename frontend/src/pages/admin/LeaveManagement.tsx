import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Eye, Search } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { DataTable, ColumnDef } from '../../components/tables/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { CardSkeleton, ConfirmDialog, ErrorState, SlideOverDrawer } from '../../components/common/Feedback';
import { useToast } from '../../components/common/ToastProvider';
import { api, extractErrorMessage, getApiBaseUrl, STORAGE_ACCESS_KEY } from '../../services/api';
import { formatDateTime, formatReadableDate } from '../../utils/date';

interface LeaveItem {
  id: number;
  learner_id: number;
  learner_code: string;
  learner_name: string;
  batch_id: number;
  batch_name: string;
  leave_type: string;
  half_day_session?: string | null;
  from_date: string;
  to_date: string;
  leave_days: number;
  reason: string;
  status: string;
  submitted_at: string;
  decided_by_name?: string | null;
  reviewer_remarks?: string | null;
  documents: Array<{ id: number; original_filename: string; mime_type: string }>;
  approval_history: Array<{ id: number; action: string; acted_by_name: string; remarks?: string | null; acted_at: string }>;
}

export const LeaveManagementPage: React.FC<{
  mode: 'requests' | 'history';
  roleScope: 'admin' | 'trainer';
}> = ({ mode, roleScope }) => {
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [batchId, setBatchId] = useState('');
  const [statusFilter, setStatusFilter] = useState(mode === 'requests' ? 'pending' : 'decided');
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<LeaveItem | null>(null);
  const [remarks, setRemarks] = useState('');
  const [confirmDecision, setConfirmDecision] = useState<'approved' | 'rejected' | null>(null);
  const [deciding, setDeciding] = useState(false);

  const { data: batchesData } = useQuery({
    queryKey: ['batches-leave-filter'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; name: string }> }>('/batches?page=1&page_size=100')).data,
  });

  const { data: settingsData } = useQuery({
    queryKey: ['academy-settings'],
    queryFn: async () => (await api.get<{ settings: { trainer_final_leave_approval: boolean } }>('/settings')).data,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['leaves-list', mode, search, batchId, statusFilter, page],
    queryFn: async () => {
      const p = new URLSearchParams({ page: String(page), page_size: '20' });
      if (search.trim()) p.set('search', search.trim());
      if (batchId) p.set('batch_id', batchId);
      const effStatus = mode === 'requests' ? 'pending' : statusFilter;
      if (effStatus) p.set('status', effStatus);
      return (await api.get<{ items: LeaveItem[]; total: number }>(`/leaves?${p}`)).data;
    },
  });

  const canDecide =
    roleScope === 'admin' || Boolean(settingsData?.settings?.trainer_final_leave_approval);

  const handleDecision = async () => {
    if (!selected || !confirmDecision) return;
    setDeciding(true);
    try {
      const action = confirmDecision === 'approved' ? 'approve' : 'reject';
      await api.post(`/leaves/${selected.id}/${action}`, { remarks: remarks || undefined });
      showToast(`Leave request ${confirmDecision} successfully.`, 'success');
      setConfirmDecision(null);
      setSelected(null);
      setRemarks('');
      qc.invalidateQueries({ queryKey: ['leaves-list'] });
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
      qc.invalidateQueries({ queryKey: ['trainer-dashboard'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setDeciding(false);
    }
  };

  const downloadDocument = async (leaveId: number, docId: number, filename: string) => {
    try {
      const token = localStorage.getItem(STORAGE_ACCESS_KEY);
      const res = await fetch(`${getApiBaseUrl()}/leaves/${leaveId}/documents/${docId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Unable to download document');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const columns: ColumnDef<LeaveItem>[] = [
    {
      key: 'learner',
      header: 'Learner',
      render: (r) => (
        <div>
          <p className="font-semibold text-xs text-ink">{r.learner_name}</p>
          <p className="text-[11px] text-muted">{r.learner_code}</p>
        </div>
      ),
    },
    { key: 'batch', header: 'Batch', render: (r) => <span className="text-xs">{r.batch_name}</span> },
    {
      key: 'type',
      header: 'Leave Type',
      render: (r) => (
        <span className="text-xs capitalize">
          {r.leave_type.replace('_', ' ')} ({r.leave_days}d)
        </span>
      ),
    },
    {
      key: 'dates',
      header: 'Dates',
      render: (r) => (
        <span className="text-xs tabular-nums">
          {formatReadableDate(r.from_date)}
          {r.from_date !== r.to_date && ` → ${formatReadableDate(r.to_date)}`}
        </span>
      ),
    },
    { key: 'submitted', header: 'Submitted', render: (r) => <span className="text-xs text-muted">{formatDateTime(r.submitted_at)}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'action',
      header: 'Review',
      render: (r) => (
        <button
          type="button"
          onClick={() => {
            setSelected(r);
            setRemarks('');
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-lightBlueBg px-2.5 py-1.5 text-xs font-semibold text-academic hover:bg-blue-100"
        >
          <Eye className="h-3.5 w-3.5" /> {r.status === 'pending' && canDecide ? 'Review' : 'Details'}
        </button>
      ),
    },
  ];

  const pageTitle = mode === 'requests' ? 'Pending Leave Requests' : 'Leave History';

  return (
    <AppShell title={pageTitle} breadcrumbs={[{ label: 'Leave Management' }, { label: pageTitle }]}>
      <div className="card-surface p-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="h-4 w-4 text-muted absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search learner, ID, or reason..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-borderSoft text-sm"
          />
        </div>
        <select value={batchId} onChange={(e) => { setBatchId(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white">
          <option value="">All Batches</option>
          {(batchesData?.items || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        {mode === 'history' && (
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white">
            <option value="decided">All Decided</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        )}
      </div>

      {roleScope === 'trainer' && !canDecide && mode === 'requests' && (
        <div className="rounded-xl border border-blue-200 bg-lightBlueBg px-4 py-3 text-xs text-navy">
          Final leave approval authority is currently restricted to Administrators in Academy Settings. You can inspect applications and supporting files in read-only mode.
        </div>
      )}

      {isLoading ? (
        <CardSkeleton rows={5} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <DataTable columns={columns} data={data?.items || []} total={data?.total || 0} page={page} pageSize={20} onPageChange={setPage} rowKey={(r) => r.id} />
      )}

      <SlideOverDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Leave Application Details"
        subtitle={selected ? `${selected.learner_name} (${selected.learner_code})` : ''}
      >
        {selected && (
          <div className="space-y-5 text-sm">
            <div className="rounded-xl bg-slate-50 border border-borderSoft p-4 space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-muted">Batch</span><span className="font-semibold text-ink">{selected.batch_name}</span></div>
              <div className="flex justify-between"><span className="text-muted">Status</span><StatusBadge status={selected.status} /></div>
              <div className="flex justify-between">
                <span className="text-muted">Duration</span>
                <span className="font-semibold text-ink">
                  {formatReadableDate(selected.from_date)} to {formatReadableDate(selected.to_date)} ({selected.leave_days} day)
                </span>
              </div>
              {selected.half_day_session && (
                <div className="flex justify-between">
                  <span className="text-muted">Half-Day Session</span>
                  <span className="font-semibold text-ink capitalize">{selected.half_day_session.replace('_', ' ')}</span>
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-semibold text-muted uppercase mb-1">Reason for Leave</h4>
              <p className="rounded-xl border border-borderSoft p-3 text-sm text-ink">{selected.reason}</p>
            </div>

            {selected.documents?.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-muted uppercase mb-2">Supporting Document(s)</h4>
                <div className="space-y-2">
                  {selected.documents.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => downloadDocument(selected.id, doc.id, doc.original_filename)}
                      className="w-full flex items-center justify-between rounded-xl border border-borderSoft px-3.5 py-2.5 text-xs font-medium text-academic hover:bg-lightBlueBg"
                    >
                      <span className="truncate">{doc.original_filename}</span>
                      <Download className="h-4 w-4 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selected.approval_history?.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-muted uppercase mb-2">Approval History</h4>
                <div className="space-y-2">
                  {selected.approval_history.map((h) => (
                    <div key={h.id} className="rounded-xl border border-borderSoft p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <StatusBadge status={h.action} />
                        <span className="text-muted">{formatDateTime(h.acted_at)}</span>
                      </div>
                      <p className="mt-1.5 font-medium text-ink">By {h.acted_by_name}</p>
                      {h.remarks && <p className="text-muted mt-0.5">Remarks: {h.remarks}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selected.status === 'pending' && canDecide && (
              <div className="space-y-3 border-t border-borderSoft pt-4">
                <label className="block text-xs font-semibold text-muted uppercase">Reviewer Remarks</label>
                <textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional approval or rejection remarks..." className="w-full rounded-xl border border-borderSoft p-3 text-sm" />
                <div className="flex gap-3">
                  <button type="button" onClick={() => setConfirmDecision('approved')} className="flex-1 rounded-xl bg-[#16A34A] py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
                    Approve
                  </button>
                  <button type="button" onClick={() => setConfirmDecision('rejected')} className="flex-1 rounded-xl bg-[#DC2626] py-2.5 text-sm font-semibold text-white hover:bg-red-700">
                    Reject
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </SlideOverDrawer>

      <ConfirmDialog
        open={Boolean(confirmDecision)}
        title={confirmDecision === 'approved' ? 'Approve Leave Request' : 'Reject Leave Request'}
        message={
          confirmDecision === 'approved'
            ? 'Approving will update matching eligible attendance days to On Leave and recalculate attendance percentages.'
            : 'Are you sure you want to reject this leave application?'
        }
        confirmLabel={confirmDecision === 'approved' ? 'Approve Leave' : 'Reject Leave'}
        variant={confirmDecision === 'rejected' ? 'danger' : 'primary'}
        loading={deciding}
        onCancel={() => setConfirmDecision(null)}
        onConfirm={handleDecision}
      />
    </AppShell>
  );
};
