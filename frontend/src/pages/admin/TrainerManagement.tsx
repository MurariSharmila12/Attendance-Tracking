import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GitBranch, Pencil, Plus, Power, Search, Trash2, X } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { DataTable, ColumnDef } from '../../components/tables/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { CardSkeleton, ConfirmDialog, ErrorState, Modal } from '../../components/common/Feedback';
import { useToast } from '../../components/common/ToastProvider';
import { api, extractErrorMessage } from '../../services/api';
import { todayISTString } from '../../utils/date';

interface TrainerRow {
  id: number;
  trainer_code: string;
  full_name: string;
  email: string;
  mobile_number?: string | null;
  specialization?: string | null;
  joining_date: string;
  status: 'active' | 'inactive';
  assigned_batches: Array<{ batch_id: number; name: string }>;
  learner_count: number;
}

export const TrainerManagement: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TrainerRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TrainerRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [unassignTarget, setUnassignTarget] = useState<{
    trainer: TrainerRow;
    batch: { batch_id: number; name: string };
  } | null>(null);
  const [unassigning, setUnassigning] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [joiningDate, setJoiningDate] = useState(todayISTString());
  const [password, setPassword] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['trainers', search, statusFilter, page],
    queryFn: async () => {
      const p = new URLSearchParams({ page: String(page), page_size: '15' });
      if (search.trim()) p.set('search', search.trim());
      if (statusFilter) p.set('status', statusFilter);
      return (await api.get<{ items: TrainerRow[]; total: number }>(`/trainers?${p}`)).data;
    },
  });

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setEmail('');
    setMobile('');
    setSpecialization('');
    setJoiningDate(todayISTString());
    setPassword('');
    setFormOpen(true);
  };

  const openEdit = (t: TrainerRow) => {
    setEditing(t);
    setFullName(t.full_name);
    setEmail(t.email);
    setMobile(t.mobile_number || '');
    setSpecialization(t.specialization || '');
    setJoiningDate(t.joining_date);
    setPassword('');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/trainers/${editing.id}`, {
          full_name: fullName,
          email,
          mobile_number: mobile || null,
          specialization: specialization || null,
          joining_date: joiningDate,
        });
        showToast('Trainer details updated successfully.', 'success');
      } else {
        await api.post('/trainers', {
          full_name: fullName,
          email,
          mobile_number: mobile || null,
          specialization: specialization || null,
          joining_date: joiningDate,
          password,
        });
        showToast('Trainer added successfully.', 'success');
      }
      setFormOpen(false);
      qc.invalidateQueries({ queryKey: ['trainers'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (t: TrainerRow) => {
    const next = t.status === 'active' ? 'inactive' : 'active';
    try {
      await api.patch(`/trainers/${t.id}/status`, { status: next });
      showToast(`Trainer account marked ${next}.`, 'success');
      qc.invalidateQueries({ queryKey: ['trainers'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleDeleteTrainer = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete<{ message?: string }>(`/trainers/${deleteTarget.id}`);
      showToast(res.data?.message || 'Trainer deleted successfully.', 'success');
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ['trainers'] });
      qc.invalidateQueries({ queryKey: ['batches'] });
      qc.invalidateQueries({ queryKey: ['assignment-history'] });
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleUnassign = async () => {
    if (!unassignTarget) return;
    setUnassigning(true);
    try {
      await api.delete(
        `/trainers/${unassignTarget.trainer.id}/batches/${unassignTarget.batch.batch_id}`
      );
      showToast(
        `Removed ${unassignTarget.trainer.full_name} from ${unassignTarget.batch.name}.`,
        'success'
      );
      setUnassignTarget(null);
      qc.invalidateQueries({ queryKey: ['trainers'] });
      qc.invalidateQueries({ queryKey: ['batches'] });
      qc.invalidateQueries({ queryKey: ['assignment-history'] });
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setUnassigning(false);
    }
  };

  const columns: ColumnDef<TrainerRow>[] = [
    { key: 'code', header: 'Trainer ID', render: (r) => <span className="font-mono text-xs font-semibold text-navy">{r.trainer_code}</span> },
    {
      key: 'name',
      header: 'Trainer',
      render: (r) => (
        <div>
          <p className="font-semibold text-ink">{r.full_name}</p>
          <p className="text-xs text-muted">{r.email}</p>
        </div>
      ),
    },
    { key: 'mobile', header: 'Mobile', render: (r) => <span className="text-xs">{r.mobile_number || '—'}</span> },
    {
      key: 'batches',
      header: 'Assigned Batches',
      render: (r) =>
        r.assigned_batches.length ? (
          <div className="flex flex-wrap gap-1.5">
            {r.assigned_batches.map((b) => (
              <span
                key={b.batch_id}
                className="inline-flex items-center gap-1 rounded-md bg-lightBlueBg pl-2 pr-1 py-0.5 text-[11px] font-medium text-navy border border-blue-100"
              >
                <span>{b.name}</span>
                <button
                  type="button"
                  onClick={() => setUnassignTarget({ trainer: r, batch: b })}
                  title={`Remove Assignment (${b.name})`}
                  aria-label={`Remove Assignment ${b.name}`}
                  className="rounded p-0.5 text-navy/70 hover:bg-red-100 hover:text-[#DC2626] transition"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <span className="text-xs text-muted">Unassigned</span>
        ),
    },
    { key: 'learners', header: 'Learners', render: (r) => <span className="font-semibold tabular-nums">{r.learner_count}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openEdit(r)}
            className="rounded-lg border border-borderSoft p-1.5 text-muted hover:text-ink hover:bg-slate-50"
            title="Edit Trainer"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => toggleStatus(r)}
            className="rounded-lg border border-borderSoft p-1.5 text-muted hover:text-academic hover:bg-lightBlueBg"
            title={r.status === 'active' ? 'Deactivate Account' : 'Activate Account'}
          >
            <Power className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget(r)}
            disabled={r.status === 'inactive'}
            className="rounded-lg border border-borderSoft p-1.5 text-muted hover:text-[#DC2626] hover:bg-red-50 disabled:opacity-40 disabled:pointer-events-none"
            title="Delete Trainer"
            aria-label={`Delete Trainer ${r.full_name}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <AppShell title="Trainer Management" breadcrumbs={[{ label: 'Academic Management' }, { label: 'Trainers' }]}>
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
              placeholder="Search name, email or ID..."
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-borderSoft text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white"
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="">All Statuses</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/admin/assignments"
            className="inline-flex items-center gap-1.5 rounded-xl border border-borderSoft bg-white px-3.5 py-2.5 text-sm font-medium text-ink hover:bg-slate-50"
          >
            <GitBranch className="h-4 w-4 text-academic" /> Assign Batch
          </Link>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-academic px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Add Trainer
          </button>
        </div>
      </div>

      {isLoading ? (
        <CardSkeleton rows={5} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={data?.items || []}
          total={data?.total || 0}
          page={page}
          pageSize={15}
          onPageChange={setPage}
          rowKey={(r) => r.id}
        />
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Trainer' : 'Add New Trainer'}>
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
              <label className="block text-xs font-semibold text-ink mb-1">Specialization</label>
              <input type="text" value={specialization} onChange={(e) => setSpecialization(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Joining Date</label>
              <input type="date" required value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
            </div>
          </div>
          {!editing && (
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Initial Password</label>
              <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimum 8 characters" className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-borderSoft px-4 py-2 text-sm font-medium">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-academic px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Trainer'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Trainer?"
        message={
          deleteTarget
            ? `Are you sure you want to delete ${deleteTarget.full_name} (${deleteTarget.trainer_code})? This action may affect their batch assignments (${deleteTarget.assigned_batches.length} active) and access to the system. Historical attendance and batch records will be preserved.`
            : ''
        }
        confirmLabel="Delete Trainer"
        variant="danger"
        loading={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={handleDeleteTrainer}
      />

      <ConfirmDialog
        open={Boolean(unassignTarget)}
        title="Remove Batch Assignment"
        message={
          unassignTarget
            ? `Are you sure you want to remove Trainer ${unassignTarget.trainer.trainer_code} (${unassignTarget.trainer.full_name}) from Batch ${unassignTarget.batch.name}? The trainer will no longer be assigned to this batch.`
            : ''
        }
        confirmLabel="Confirm Removal"
        variant="danger"
        loading={unassigning}
        onCancel={() => setUnassignTarget(null)}
        onConfirm={handleUnassign}
      />
    </AppShell>
  );
};
