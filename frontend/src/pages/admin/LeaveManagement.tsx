import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppShell } from '../../components/layout/AppShell';
import { CardSkeleton, ConfirmDialog, ErrorState } from '../../components/common/Feedback';
import {
  LeaveDetailsModal,
  LeaveFilters,
  LeaveHistoryTable,
  LeaveItem,
  LeaveReasonModal,
} from '../../components/leaves';
import { useToast } from '../../components/common/ToastProvider';
import { api, extractErrorMessage } from '../../services/api';

export const LeaveManagementPage: React.FC<{
  mode: 'requests' | 'history';
  roleScope: 'admin' | 'trainer';
}> = ({ mode, roleScope }) => {
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [batchId, setBatchId] = useState('');
  const [statusFilter, setStatusFilter] = useState(mode === 'requests' ? 'pending' : 'decided');
  const [leaveTypeFilter, setLeaveTypeFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<LeaveItem | null>(null);
  const [reasonItem, setReasonItem] = useState<LeaveItem | null>(null);
  const [remarks, setRemarks] = useState('');
  const [confirmDecision, setConfirmDecision] = useState<'approved' | 'rejected' | null>(null);
  const [deciding, setDeciding] = useState(false);

  const { data: batchesData } = useQuery({
    queryKey: ['batches-leave-filter'],
    queryFn: async () =>
      (await api.get<{ items: Array<{ id: number; name: string }> }>('/batches?page=1&page_size=100'))
        .data,
  });

  const { data: settingsData } = useQuery({
    queryKey: ['academy-settings'],
    queryFn: async () =>
      (await api.get<{ settings: { trainer_final_leave_approval: boolean } }>('/settings')).data,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [
      'leaves-list',
      mode,
      search,
      batchId,
      statusFilter,
      leaveTypeFilter,
      fromDate,
      toDate,
      page,
    ],
    queryFn: async () => {
      const p = new URLSearchParams({ page: String(page), page_size: '20' });
      if (search.trim()) p.set('search', search.trim());
      if (batchId) p.set('batch_id', batchId);
      const effStatus = mode === 'requests' ? 'pending' : statusFilter;
      if (effStatus) p.set('status', effStatus);
      if (leaveTypeFilter) p.set('leave_type', leaveTypeFilter);
      if (fromDate) p.set('from_date', fromDate);
      if (toDate) p.set('to_date', toDate);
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
      qc.invalidateQueries({ queryKey: ['sidebar-pending-leave-count'] });
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
      qc.invalidateQueries({ queryKey: ['trainer-dashboard'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setDeciding(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setBatchId('');
    setLeaveTypeFilter('');
    setFromDate('');
    setToDate('');
    if (mode === 'history') setStatusFilter('decided');
    setPage(1);
  };

  const pageTitle = mode === 'requests' ? 'Leave Request' : 'Leave History';

  return (
    <AppShell
      title={pageTitle}
      breadcrumbs={[{ label: 'Leave Management' }, { label: pageTitle }]}
    >
      <LeaveFilters
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search Request ID, learner, or reason..."
        statusFilter={statusFilter}
        onStatusChange={
          mode === 'history'
            ? (v) => {
                setStatusFilter(v);
                setPage(1);
              }
            : undefined
        }
        statusOptions={[
          { value: 'decided', label: 'All Decided' },
          { value: '', label: 'All Statuses' },
          { value: 'approved', label: 'Approved' },
          { value: 'rejected', label: 'Rejected' },
          { value: 'cancelled', label: 'Cancelled' },
          { value: 'pending', label: 'Pending' },
        ]}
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
        batchId={batchId}
        onBatchChange={(v) => {
          setBatchId(v);
          setPage(1);
        }}
        batches={batchesData?.items || []}
        onReset={resetFilters}
      />

      {roleScope === 'trainer' && !canDecide && mode === 'requests' && (
        <div className="rounded-xl border border-blue-200 bg-lightBlueBg px-4 py-3 text-xs text-navy">
          Final leave approval authority is currently restricted to Administrators in Academy Settings.
          You can inspect applications and supporting files in read-only mode.
        </div>
      )}

      {isLoading ? (
        <CardSkeleton rows={5} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <LeaveHistoryTable
          mode={mode}
          items={data?.items || []}
          total={data?.total || 0}
          page={page}
          pageSize={20}
          onPageChange={setPage}
          showApplicant
          canDecide={canDecide}
          onViewReason={(item) => setReasonItem(item)}
          onViewDetails={(item) => {
            setSelected(item);
            setRemarks('');
          }}
          emptyMessage={
            mode === 'requests'
              ? 'No pending leave requests at the moment.'
              : 'No leave history records match your current filters.'
          }
        />
      )}

      <LeaveReasonModal item={reasonItem} onClose={() => setReasonItem(null)} />

      {mode === 'requests' && (
        <LeaveDetailsModal
          item={selected}
          onClose={() => setSelected(null)}
          canDecide={canDecide}
          remarks={remarks}
          onRemarksChange={setRemarks}
          onRequestDecision={setConfirmDecision}
        />
      )}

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
