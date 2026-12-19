import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Eye, Pencil, Plus, Power, Search } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { DataTable, ColumnDef } from '../../components/tables/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { CardSkeleton, ErrorState, Modal, SlideOverDrawer } from '../../components/common/Feedback';
import { useToast } from '../../components/common/ToastProvider';
import { api, extractErrorMessage } from '../../services/api';
import { formatReadableDate, todayISTString } from '../../utils/date';

interface LearnerRow {
  id: number;
  learner_code: string;
  full_name: string;
  email: string;
  mobile_number?: string | null;
  course_id: number;
  course_name: string;
  joining_date: string;
  status: 'active' | 'inactive';
  active_batch_id?: number | null;
  active_batch_name?: string | null;
}

export const LearnerManagement: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LearnerRow | null>(null);
  const [transferTarget, setTransferTarget] = useState<LearnerRow | null>(null);
  const [detailLearnerId, setDetailLearnerId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [courseId, setCourseId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [joiningDate, setJoiningDate] = useState(todayISTString());
  const [password, setPassword] = useState('');

  const [targetBatchId, setTargetBatchId] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(todayISTString());
  const [transferReason, setTransferReason] = useState('');

  const { data: coursesData } = useQuery({
    queryKey: ['courses-list'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; name: string }> }>('/courses')).data,
  });

  const { data: batchesData } = useQuery({
    queryKey: ['batches-all-filter'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; name: string; status: string }> }>('/batches?page=1&page_size=100')).data,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['learners', search, batchFilter, statusFilter, page],
    queryFn: async () => {
      const p = new URLSearchParams({ page: String(page), page_size: '20' });
      if (search.trim()) p.set('search', search.trim());
      if (batchFilter) p.set('batch_id', batchFilter);
      if (statusFilter) p.set('status', statusFilter);
      return (await api.get<{ items: LearnerRow[]; total: number }>(`/learners?${p}`)).data;
    },
  });

  const { data: detailData } = useQuery({
    queryKey: ['learner-detail', detailLearnerId],
    queryFn: async () => (await api.get(`/learners/${detailLearnerId}`)).data,
    enabled: Boolean(detailLearnerId),
  });

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setEmail('');
    setMobile('');
    setCourseId(String(coursesData?.items?.[0]?.id || ''));
    setBatchId(String(batchesData?.items?.find((b) => b.status === 'active')?.id || ''));
    setJoiningDate(todayISTString());
    setPassword('');
    setFormOpen(true);
  };

  const openEdit = (l: LearnerRow) => {
    setEditing(l);
    setFullName(l.full_name);
    setEmail(l.email);
    setMobile(l.mobile_number || '');
    setCourseId(String(l.course_id));
    setJoiningDate(l.joining_date);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/learners/${editing.id}`, {
          full_name: fullName,
          email,
          mobile_number: mobile || null,
          course_id: Number(courseId),
          joining_date: joiningDate,
        });
        showToast('Learner details updated.', 'success');
      } else {
        await api.post('/learners', {
          full_name: fullName,
          email,
          mobile_number: mobile || null,
          course_id: Number(courseId),
          batch_id: batchId ? Number(batchId) : null,
          joining_date: joiningDate,
          password,
        });
        showToast('Learner registered successfully.', 'success');
      }
      setFormOpen(false);
      qc.invalidateQueries({ queryKey: ['learners'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    setSaving(true);
    try {
      await api.post('/assignments/transfer', {
        learner_id: transferTarget.id,
        target_batch_id: Number(targetBatchId),
        effective_date: effectiveDate,
        reason: transferReason,
      });
      showToast('Learner transferred successfully. Historical records preserved.', 'success');
      setTransferTarget(null);
      setTransferReason('');
      qc.invalidateQueries({ queryKey: ['learners'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (l: LearnerRow) => {
    const next = l.status === 'active' ? 'inactive' : 'active';
    try {
      await api.patch(`/learners/${l.id}/status`, { status: next });
      showToast(`Learner account marked ${next}.`, 'success');
      qc.invalidateQueries({ queryKey: ['learners'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const columns: ColumnDef<LearnerRow>[] = [
    { key: 'code', header: 'Learner ID', render: (r) => <span className="font-mono text-xs font-semibold text-navy">{r.learner_code}</span> },
    {
      key: 'name',
      header: 'Learner',
      render: (r) => (
        <div>
          <p className="font-semibold text-ink">{r.full_name}</p>
          <p className="text-xs text-muted">{r.email}</p>
        </div>
      ),
    },
    { key: 'batch', header: 'Active Batch', render: (r) => <span className="text-xs font-medium text-ink">{r.active_batch_name || 'Unassigned'}</span> },
    { key: 'course', header: 'Course', render: (r) => <span className="text-xs text-muted">{r.course_name}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setDetailLearnerId(r.id)} className="rounded-lg border border-borderSoft p-1.5 text-muted hover:text-academic hover:bg-lightBlueBg" title="View Profile & History">
            <Eye className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => openEdit(r)} className="rounded-lg border border-borderSoft p-1.5 text-muted hover:text-ink hover:bg-slate-50" title="Edit Learner">
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setTransferTarget(r);
              setTargetBatchId('');
              setEffectiveDate(todayISTString());
            }}
            className="rounded-lg border border-borderSoft p-1.5 text-muted hover:text-indigoAccent hover:bg-indigo-50"
            title="Transfer Batch"
          >
            <ArrowRightLeft className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => toggleStatus(r)} className="rounded-lg border border-borderSoft p-1.5 text-muted hover:text-red-600 hover:bg-red-50" title="Toggle Active Status">
            <Power className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <AppShell title="Learner Management" breadcrumbs={[{ label: 'Academic Management' }, { label: 'Learners' }]}>
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="h-4 w-4 text-muted absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, ID or email..."
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-borderSoft text-sm"
            />
          </div>
          <select
            value={batchFilter}
            onChange={(e) => {
              setBatchFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white"
          >
            <option value="">All Batches</option>
            {(batchesData?.items || []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-academic px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Register Learner
        </button>
      </div>

      {isLoading ? (
        <CardSkeleton rows={6} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={data?.items || []}
          total={data?.total || 0}
          page={page}
          pageSize={20}
          onPageChange={setPage}
          rowKey={(r) => r.id}
        />
      )}

      {/* Register / Edit Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Learner' : 'Register New Learner'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Full Name</label>
            <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Email</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Mobile Number</label>
              <input type="text" value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Course</label>
              <select required value={courseId} onChange={(e) => setCourseId(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white">
                {(coursesData?.items || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Joining Date</label>
              <input type="date" required value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
            </div>
          </div>
          {!editing && (
            <>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Assign to Batch</label>
                <select value={batchId} onChange={(e) => setBatchId(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white">
                  <option value="">Unassigned (assign later)</option>
                  {(batchesData?.items || []).filter((b) => b.status === 'active').map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Initial Password</label>
                <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimum 8 characters" className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
              </div>
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-borderSoft px-4 py-2 text-sm font-medium">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-academic px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Register Learner'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title="Transfer Learner Batch"
        subtitle={transferTarget ? `${transferTarget.full_name} (${transferTarget.learner_code})` : ''}
      >
        <form onSubmit={handleTransfer} className="space-y-4">
          <p className="text-xs text-muted bg-lightBlueBg rounded-lg p-3">
            Previous attendance and leave records in <strong>{transferTarget?.active_batch_name || 'prior batch'}</strong> will be preserved intact.
          </p>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Target Active Batch</label>
            <select required value={targetBatchId} onChange={(e) => setTargetBatchId(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white">
              <option value="">Select destination batch...</option>
              {(batchesData?.items || [])
                .filter((b) => b.status === 'active' && b.id !== transferTarget?.active_batch_id)
                .map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Effective Date</label>
            <input type="date" required value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Transfer Reason</label>
            <input type="text" required minLength={3} value={transferReason} onChange={(e) => setTransferReason(e.target.value)} placeholder="e.g. Schedule realignment" className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTransferTarget(null)} className="rounded-lg border border-borderSoft px-4 py-2 text-sm font-medium">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-indigoAccent px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Transferring...' : 'Confirm Transfer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Learner Profile Drawer */}
      <SlideOverDrawer
        open={Boolean(detailLearnerId)}
        onClose={() => setDetailLearnerId(null)}
        title={detailData?.full_name || 'Learner Profile'}
        subtitle={detailData ? `${detailData.learner_code} · ${detailData.course_name}` : ''}
      >
        {detailData && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-borderSoft p-4">
              <div>
                <p className="text-muted">Attendance %</p>
                <p className="text-lg font-bold text-navy mt-0.5">{detailData.attendance_summary?.percentage_display}</p>
              </div>
              <div>
                <p className="text-muted">Present / Working</p>
                <p className="text-lg font-bold text-ink mt-0.5">
                  {detailData.attendance_summary?.present_days} / {detailData.attendance_summary?.countable_working_days}
                </p>
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-muted uppercase mb-2">Enrollment & Transfer History</h4>
              <div className="space-y-2">
                {detailData.batch_history?.map((h: { id: number; batch_name: string; assigned_from: string; assigned_to?: string | null; is_active: boolean; transfer_reason?: string | null }) => (
                  <div key={h.id} className="rounded-xl border border-borderSoft p-3 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-ink">{h.batch_name}</p>
                      <p className="text-muted">
                        {formatReadableDate(h.assigned_from)} → {h.assigned_to ? formatReadableDate(h.assigned_to) : 'Present'}
                      </p>
                      {h.transfer_reason && <p className="text-[11px] text-muted mt-0.5">Reason: {h.transfer_reason}</p>}
                    </div>
                    <StatusBadge status={h.is_active ? 'active' : 'completed'} customLabel={h.is_active ? 'Current' : 'Past'} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </AppShell>
  );
};
