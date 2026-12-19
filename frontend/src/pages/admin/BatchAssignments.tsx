import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, CheckCircle2, History, UserCheck, Users } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ConfirmDialog } from '../../components/common/Feedback';
import { useToast } from '../../components/common/ToastProvider';
import { api, extractErrorMessage } from '../../services/api';
import { formatReadableDate, todayISTString } from '../../utils/date';

export const BatchAssignments: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [tab, setTab] = useState<'trainers' | 'learners' | 'transfer' | 'history'>('trainers');

  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [selectedTrainers, setSelectedTrainers] = useState<number[]>([]);
  const [replaceExisting, setReplaceExisting] = useState(false);

  const [learnerBatchId, setLearnerBatchId] = useState('');
  const [selectedLearners, setSelectedLearners] = useState<number[]>([]);

  const [transferLearnerId, setTransferLearnerId] = useState('');
  const [transferBatchId, setTransferBatchId] = useState('');
  const [transferDate, setTransferDate] = useState(todayISTString());
  const [transferReason, setTransferReason] = useState('');

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { data: batchesData } = useQuery({
    queryKey: ['batches-assign'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; name: string; batch_code: string; status: string }> }>('/batches?page=1&page_size=100')).data,
  });

  const { data: trainersData } = useQuery({
    queryKey: ['trainers-assign'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; full_name: string; trainer_code: string; status: string }> }>('/trainers?page=1&page_size=100&status=active')).data,
  });

  const { data: learnersData } = useQuery({
    queryKey: ['learners-assign'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; full_name: string; learner_code: string; active_batch_name?: string | null; active_batch_id?: number | null }> }>('/learners?page=1&page_size=200&status=active')).data,
  });

  const { data: historyData } = useQuery({
    queryKey: ['assignment-history'],
    queryFn: async () => (await api.get('/assignments/history')).data,
  });

  const toggleItem = (list: number[], setList: React.Dispatch<React.SetStateAction<number[]>>, id: number) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleAssignTrainers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId || !selectedTrainers.length) return;
    setSubmitting(true);
    try {
      await api.post('/assignments/trainers', {
        batch_id: Number(selectedBatchId),
        trainer_ids: selectedTrainers,
        replace_existing: replaceExisting,
      });
      showToast('Trainer(s) assigned to batch successfully.', 'success');
      setSelectedTrainers([]);
      qc.invalidateQueries({ queryKey: ['assignment-history'] });
      qc.invalidateQueries({ queryKey: ['batches'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignLearners = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!learnerBatchId || !selectedLearners.length) return;
    setSubmitting(true);
    try {
      await api.post('/assignments/learners', {
        batch_id: Number(learnerBatchId),
        learner_ids: selectedLearners,
      });
      showToast('Learner(s) assigned to batch successfully.', 'success');
      setSelectedLearners([]);
      qc.invalidateQueries({ queryKey: ['assignment-history'] });
      qc.invalidateQueries({ queryKey: ['learners-assign'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransfer = async () => {
    setSubmitting(true);
    try {
      await api.post('/assignments/transfer', {
        learner_id: Number(transferLearnerId),
        target_batch_id: Number(transferBatchId),
        effective_date: transferDate,
        reason: transferReason,
      });
      showToast('Learner transferred cleanly with historical attendance preserved.', 'success');
      setConfirmOpen(false);
      setTransferReason('');
      qc.invalidateQueries({ queryKey: ['assignment-history'] });
      qc.invalidateQueries({ queryKey: ['learners-assign'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="Batch Assignments" breadcrumbs={[{ label: 'Academic Management' }, { label: 'Batch Assignments' }]}>
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'trainers', label: 'Trainer-to-Batch', icon: UserCheck },
          { key: 'learners', label: 'Learner-to-Batch', icon: Users },
          { key: 'transfer', label: 'Learner Transfer', icon: ArrowRightLeft },
          { key: 'history', label: 'Assignment History', icon: History },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                tab === t.key ? 'bg-navy text-white shadow-sm' : 'bg-white border border-borderSoft text-muted hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'trainers' && (
        <form onSubmit={handleAssignTrainers} className="card-surface p-6 space-y-5 w-full">
          <h2 className="text-base font-semibold text-ink">Assign Trainer(s) to Batch</h2>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Select Batch</label>
            <select
              required
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white"
            >
              <option value="">Choose a batch...</option>
              {(batchesData?.items || []).map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.batch_code})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-2">Select Active Trainers</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-80 overflow-y-auto border border-borderSoft rounded-xl p-3.5">
              {(trainersData?.items || []).map((tr) => (
                <label key={tr.id} className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-50 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={selectedTrainers.includes(tr.id)}
                    onChange={() => toggleItem(selectedTrainers, setSelectedTrainers, tr.id)}
                    className="h-4 w-4 rounded text-academic"
                  />
                  <div>
                    <p className="font-semibold text-ink">{tr.full_name}</p>
                    <p className="text-muted">{tr.trainer_code}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-muted cursor-pointer">
            <input type="checkbox" checked={replaceExisting} onChange={(e) => setReplaceExisting(e.target.checked)} className="h-4 w-4 rounded" />
            Replace existing trainer assignments on this batch
          </label>

          <div className="flex justify-end">
            <button type="submit" disabled={submitting || !selectedTrainers.length} className="inline-flex items-center gap-2 rounded-xl bg-academic px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? 'Assigning...' : 'Save Trainer Assignment'}
            </button>
          </div>
        </form>
      )}

      {tab === 'learners' && (
        <form onSubmit={handleAssignLearners} className="card-surface p-6 space-y-5 w-full">
          <h2 className="text-base font-semibold text-ink">Assign Unassigned Learners to Batch</h2>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Target Active Batch</label>
            <select
              required
              value={learnerBatchId}
              onChange={(e) => setLearnerBatchId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white"
            >
              <option value="">Choose active batch...</option>
              {(batchesData?.items || []).filter((b) => b.status === 'active').map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.batch_code})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-2">Unassigned Active Learners</label>
            <div className="max-h-64 overflow-y-auto border border-borderSoft rounded-xl p-3 space-y-1">
              {(learnersData?.items || []).filter((l) => !l.active_batch_id).length === 0 ? (
                <p className="text-xs text-muted py-4 text-center">All active learners currently belong to an active batch. Use Learner Transfer to move them.</p>
              ) : (
                (learnersData?.items || [])
                  .filter((l) => !l.active_batch_id)
                  .map((l) => (
                    <label key={l.id} className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-50 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={selectedLearners.includes(l.id)}
                        onChange={() => toggleItem(selectedLearners, setSelectedLearners, l.id)}
                        className="h-4 w-4 rounded text-academic"
                      />
                      <span className="font-semibold text-ink">{l.full_name}</span>
                      <span className="text-muted">({l.learner_code})</span>
                    </label>
                  ))
              )}
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={submitting || !selectedLearners.length} className="rounded-xl bg-academic px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              Assign Selected Learners
            </button>
          </div>
        </form>
      )}

      {tab === 'transfer' && (
        <div className="card-surface p-6 space-y-4 w-full">
          <h2 className="text-base font-semibold text-ink">Transfer Learner Between Batches</h2>
          <p className="text-xs text-muted">
            A learner can have only one active batch at a time. Transferring closes the current enrollment and opens the new batch while preserving historical attendance and leave records.
          </p>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Select Learner</label>
            <select value={transferLearnerId} onChange={(e) => setTransferLearnerId(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white">
              <option value="">Choose learner...</option>
              {(learnersData?.items || []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.full_name} ({l.learner_code}) — Current: {l.active_batch_name || 'None'}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Target Active Batch</label>
              <select value={transferBatchId} onChange={(e) => setTransferBatchId(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white">
                <option value="">Choose destination batch...</option>
                {(batchesData?.items || []).filter((b) => b.status === 'active').map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Effective Date</label>
              <input type="date" value={transferDate} onChange={(e) => setTransferDate(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Reason for Transfer</label>
            <input type="text" value={transferReason} onChange={(e) => setTransferReason(e.target.value)} placeholder="e.g. Track change / cohort balance" className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={!transferLearnerId || !transferBatchId || transferReason.trim().length < 3}
              onClick={() => setConfirmOpen(true)}
              className="rounded-xl bg-indigoAccent px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              Review & Transfer
            </button>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card-surface overflow-hidden">
            <div className="px-5 py-3.5 border-b border-borderSoft font-semibold text-sm text-ink">
              Learner Enrollment & Transfer History
            </div>
            <div className="overflow-x-auto max-h-[480px]">
              <table className="min-w-full divide-y divide-borderSoft text-xs">
                <thead className="bg-slate-50 text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Learner</th>
                    <th className="px-4 py-2.5 text-left">Batch</th>
                    <th className="px-4 py-2.5 text-left">Span</th>
                    <th className="px-4 py-2.5 text-left">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borderSoft">
                  {(historyData?.learner_assignments || []).map((row: { id: number; learner_name: string; learner_code: string; batch_name: string; assigned_from: string; assigned_to?: string | null; is_active: boolean }) => (
                    <tr key={row.id}>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-ink">{row.learner_name}</p>
                        <p className="text-muted">{row.learner_code}</p>
                      </td>
                      <td className="px-4 py-2.5 text-ink">{row.batch_name}</td>
                      <td className="px-4 py-2.5 tabular-nums text-muted">
                        {formatReadableDate(row.assigned_from)} → {row.assigned_to ? formatReadableDate(row.assigned_to) : 'Present'}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={row.is_active ? 'active' : 'completed'} customLabel={row.is_active ? 'Active' : 'Closed'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card-surface overflow-hidden">
            <div className="px-5 py-3.5 border-b border-borderSoft font-semibold text-sm text-ink">
              Trainer Assignment History
            </div>
            <div className="overflow-x-auto max-h-[480px]">
              <table className="min-w-full divide-y divide-borderSoft text-xs">
                <thead className="bg-slate-50 text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Trainer</th>
                    <th className="px-4 py-2.5 text-left">Batch</th>
                    <th className="px-4 py-2.5 text-left">From</th>
                    <th className="px-4 py-2.5 text-left">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borderSoft">
                  {(historyData?.trainer_assignments || []).map((row: { id: number; trainer_name: string; trainer_code: string; batch_name: string; assigned_from: string; is_active: boolean }) => (
                    <tr key={row.id}>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-ink">{row.trainer_name}</p>
                        <p className="text-muted">{row.trainer_code}</p>
                      </td>
                      <td className="px-4 py-2.5 text-ink">{row.batch_name}</td>
                      <td className="px-4 py-2.5 tabular-nums text-muted">{formatReadableDate(row.assigned_from)}</td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={row.is_active ? 'active' : 'inactive'} customLabel={row.is_active ? 'Active' : 'Ended'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Learner Batch Transfer"
        message="This will close the learner's current active batch enrollment and assign them to the target batch while preserving all historical records."
        confirmLabel="Confirm Transfer"
        loading={submitting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleTransfer}
      />
    </AppShell>
  );
};
