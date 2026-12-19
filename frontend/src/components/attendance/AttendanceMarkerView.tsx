import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarOff,
  CheckCircle2,
  Lock,
  RotateCcw,
  Search,
  Send,
} from 'lucide-react';
import { SearchableSelect } from '../common/SearchableSelect';
import { StatusBadge } from '../common/StatusBadge';
import { CardSkeleton, ConfirmDialog, EmptyState, ErrorState } from '../common/Feedback';
import { useToast } from '../common/ToastProvider';
import { api, extractErrorMessage } from '../../services/api';
import { todayISTString } from '../../utils/date';

type MarkStatus = 'present' | 'absent' | 'late' | 'on_leave';

interface EligibleLearner {
  serial_number: number;
  learner_id: number;
  learner_code: string;
  full_name: string;
  email: string;
  attendance_id?: number | null;
  status?: MarkStatus | null;
  remarks?: string | null;
  is_locked: boolean;
  leave_info?: {
    leave_id: number;
    status: string;
    leave_type: string;
    half_day_session?: string | null;
    reason: string;
  } | null;
}

interface EligibleResponse {
  batch_id: number;
  batch_name: string;
  batch_code: string;
  attendance_date: string;
  is_working_day: boolean;
  non_working_reason?: string | null;
  already_submitted: boolean;
  learners: EligibleLearner[];
}

export const AttendanceMarkerView: React.FC<{ initialBatchId?: number }> = ({ initialBatchId }) => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const today = todayISTString();

  const [batchId, setBatchId] = useState<string>(initialBatchId ? String(initialBatchId) : '');
  const [attendanceDate, setAttendanceDate] = useState<string>(today);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [draftStatus, setDraftStatus] = useState<Record<number, MarkStatus | ''>>({});
  const [draftRemarks, setDraftRemarks] = useState<Record<number, string>>({});
  const [dirty, setDirty] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { data: batchesData } = useQuery({
    queryKey: ['attendance-batches'],
    queryFn: async () =>
      (await api.get<{ items: Array<{ id: number; name: string; batch_code: string; status: string }> }>('/batches?page=1&page_size=100')).data,
  });

  useEffect(() => {
    if (!batchId && batchesData?.items?.length) {
      const firstActive = batchesData.items.find((b) => b.status === 'active') || batchesData.items[0];
      if (firstActive) setBatchId(String(firstActive.id));
    }
  }, [batchesData, batchId]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['eligible-learners', batchId, attendanceDate],
    queryFn: async () =>
      (
        await api.get<EligibleResponse>(
          `/attendance/eligible-learners?batch_id=${batchId}&attendance_date=${attendanceDate}`
        )
      ).data,
    enabled: Boolean(batchId && attendanceDate),
  });

  useEffect(() => {
    if (data?.learners) {
      const nextSt: Record<number, MarkStatus | ''> = {};
      const nextRem: Record<number, string> = {};
      data.learners.forEach((l) => {
        nextSt[l.learner_id] = l.status || '';
        nextRem[l.learner_id] = l.remarks || '';
      });
      setDraftStatus(nextSt);
      setDraftRemarks(nextRem);
      setDirty(false);
    }
  }, [data]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const setLearnerStatus = (learnerId: number, st: MarkStatus, locked: boolean) => {
    if (locked) return;
    setDraftStatus((prev) => ({ ...prev, [learnerId]: st }));
    setDirty(true);
  };

  const handleMarkAllPresent = () => {
    if (!data) return;
    const next = { ...draftStatus };
    data.learners.forEach((l) => {
      if (!l.is_locked) {
        next[l.learner_id] = 'present';
      }
    });
    setDraftStatus(next);
    setDirty(true);
  };

  const handleClearUnsaved = () => {
    if (!data) return;
    const nextSt: Record<number, MarkStatus | ''> = {};
    const nextRem: Record<number, string> = {};
    data.learners.forEach((l) => {
      nextSt[l.learner_id] = l.status || '';
      nextRem[l.learner_id] = l.remarks || '';
    });
    setDraftStatus(nextSt);
    setDraftRemarks(nextRem);
    setDirty(false);
  };

  const counters = useMemo(() => {
    const counts = {
      total: data?.learners.length || 0,
      present: 0,
      absent: 0,
      late: 0,
      approvedLeave: 0,
      pendingLeave: 0,
      unmarked: 0,
    };
    data?.learners.forEach((l) => {
      const st = draftStatus[l.learner_id];
      if (st === 'present') counts.present += 1;
      else if (st === 'absent') counts.absent += 1;
      else if (st === 'late') counts.late += 1;
      else if (st === 'on_leave') counts.approvedLeave += 1;
      else {
        counts.unmarked += 1;
        if (l.leave_info?.status === 'pending') counts.pendingLeave += 1;
      }
    });
    return counts;
  }, [data, draftStatus]);

  const filteredLearners = useMemo(() => {
    if (!data?.learners) return [];
    const q = search.trim().toLowerCase();
    return data.learners.filter((l) => {
      const matchesQ =
        !q || l.full_name.toLowerCase().includes(q) || l.learner_code.toLowerCase().includes(q);
      const st = draftStatus[l.learner_id] || 'unmarked';
      const matchesSt = !statusFilter || st === statusFilter;
      return matchesQ && matchesSt;
    });
  }, [data, search, statusFilter, draftStatus]);

  const markedEntries = useMemo(() => {
    if (!data) return [];
    return data.learners
      .filter((l) => Boolean(draftStatus[l.learner_id]))
      .map((l) => ({
        learner_id: l.learner_id,
        status: draftStatus[l.learner_id] as MarkStatus,
        remarks: draftRemarks[l.learner_id] || null,
      }));
  }, [data, draftStatus, draftRemarks]);

  const handleSubmit = async () => {
    if (!batchId || !markedEntries.length) return;
    setSubmitting(true);
    try {
      const idempotencyKey = `${batchId}-${attendanceDate}-${Date.now()}`;
      const res = await api.post('/attendance/submit', {
        batch_id: Number(batchId),
        attendance_date: attendanceDate,
        idempotency_key: idempotencyKey,
        entries: markedEntries,
      });
      showToast(res.data.message || 'Attendance submitted successfully.', 'success');
      setConfirmOpen(false);
      setDirty(false);
      qc.invalidateQueries({ queryKey: ['eligible-learners'] });
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
      qc.invalidateQueries({ queryKey: ['trainer-dashboard'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const batchOptions = (batchesData?.items || []).map((b) => ({
    value: b.id,
    label: b.name,
    sublabel: `${b.batch_code} · ${b.status}`,
  }));

  return (
    <div className="space-y-5">
      {/* Step 1 & 2 Selection Bar */}
      <div className="card-surface p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div className="md:col-span-5">
          <label className="block text-xs font-semibold text-ink mb-1.5">1. Select Batch</label>
          <SearchableSelect
            options={batchOptions}
            value={batchId}
            onChange={(val) => setBatchId(val)}
            placeholder="Search and select batch..."
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs font-semibold text-ink mb-1.5">2. Attendance Date (IST)</label>
          <input
            type="date"
            max={today}
            value={attendanceDate}
            onChange={(e) => setAttendanceDate(e.target.value)}
            className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white"
          />
        </div>
        <div className="md:col-span-4 flex flex-wrap items-center gap-2 justify-start md:justify-end">
          <button
            type="button"
            disabled={!data?.is_working_day || !data?.learners?.length}
            onClick={handleMarkAllPresent}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Mark All Present
          </button>
          <button
            type="button"
            disabled={!dirty}
            onClick={handleClearUnsaved}
            className="inline-flex items-center gap-1.5 rounded-lg border border-borderSoft bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear Unsaved
          </button>
        </div>
      </div>

      {/* Live Counters Summary Strip */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { label: 'Total Learners', value: counters.total, color: 'text-navy' },
            { label: 'Present', value: counters.present, color: 'text-[#16A34A]' },
            { label: 'Absent', value: counters.absent, color: 'text-[#DC2626]' },
            { label: 'Late', value: counters.late, color: 'text-[#D97706]' },
            { label: 'Approved Leave', value: counters.approvedLeave, color: 'text-[#2563EB]' },
            { label: 'Pending Leave', value: counters.pendingLeave, color: 'text-[#EA580C]' },
            { label: 'Unmarked', value: counters.unmarked, color: 'text-muted' },
          ].map((c) => (
            <div key={c.label} className="card-surface px-3.5 py-3">
              <p className="text-[11px] font-medium text-muted truncate">{c.label}</p>
              <p className={`text-xl font-bold tabular-nums mt-0.5 ${c.color}`}>{c.value}</p>
            </div>
          ))}
        </div>
      )}

      {data && !data.is_working_day && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900">
          <div className="flex items-center gap-3">
            <CalendarOff className="h-5 w-5 shrink-0 text-[#D97706]" />
            <span>
              <strong>Non-Working / Holiday:</strong> {data.non_working_reason}. Attendance marking is disabled for this date.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const d = new Date(`${attendanceDate}T00:00:00`);
              d.setDate(d.getDate() - 1);
              if (d.getDay() === 0) d.setDate(d.getDate() - 1);
              setAttendanceDate(d.toISOString().slice(0, 10));
            }}
            className="rounded-lg bg-white border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            Jump to Previous Working Day
          </button>
        </div>
      )}

      {dirty && (
        <div className="rounded-xl border border-blue-200 bg-lightBlueBg px-4 py-2.5 flex items-center gap-2 text-xs font-medium text-navy">
          <AlertTriangle className="h-4 w-4 text-academic" />
          You have unsaved attendance selections. Click Submit Attendance to save records to MySQL.
        </div>
      )}

      {/* Filter & Search Table Toolbar */}
      <div className="card-surface overflow-hidden">
        <div className="p-4 border-b border-borderSoft flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="h-4 w-4 text-muted absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search learner name or ID..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-borderSoft bg-white text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-borderSoft px-3 text-xs bg-white font-medium"
          >
            <option value="">All Statuses</option>
            <option value="present">Present</option>
            <option value="absent">Absent</option>
            <option value="late">Late</option>
            <option value="on_leave">On Leave</option>
            <option value="unmarked">Unmarked</option>
          </select>
        </div>

        {isLoading ? (
          <div className="p-5">
            <CardSkeleton rows={6} />
          </div>
        ) : isError ? (
          <div className="p-5">
            <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
          </div>
        ) : !filteredLearners.length ? (
          <EmptyState
            title="No eligible learners found"
            description="Ensure the batch has active learners assigned on the selected date."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-borderSoft text-sm">
              <thead className="bg-slate-50 text-xs text-muted uppercase">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold w-14">#</th>
                  <th className="px-4 py-3 text-left font-semibold">Learner ID</th>
                  <th className="px-4 py-3 text-left font-semibold">Learner Name</th>
                  <th className="px-4 py-3 text-left font-semibold">Attendance Status</th>
                  <th className="px-4 py-3 text-left font-semibold">Leave Info</th>
                  <th className="px-4 py-3 text-left font-semibold">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-borderSoft bg-white">
                {filteredLearners.map((l) => {
                  const cur = draftStatus[l.learner_id] || '';
                  const disabledRow = l.is_locked || !data?.is_working_day;
                  return (
                    <tr key={l.learner_id} className={l.is_locked ? 'bg-blue-50/35' : 'hover:bg-slate-50/70'}>
                      <td className="px-4 py-3 text-xs text-muted tabular-nums">{l.serial_number}</td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-navy">{l.learner_code}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink text-sm">{l.full_name}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="inline-flex rounded-xl border border-borderSoft bg-slate-50 p-1 gap-1">
                          {(
                            [
                              { key: 'present', label: 'Present', active: 'bg-[#16A34A] text-white' },
                              { key: 'absent', label: 'Absent', active: 'bg-[#DC2626] text-white' },
                              { key: 'late', label: 'Late', active: 'bg-[#D97706] text-white' },
                              { key: 'on_leave', label: 'On Leave', active: 'bg-[#2563EB] text-white' },
                            ] as const
                          ).map((opt) => {
                            const isSelected = cur === opt.key;
                            const isLockedNonLeave = l.is_locked && opt.key !== 'on_leave';
                            const isManualLeaveBlocked = !l.is_locked && opt.key === 'on_leave' && l.leave_info?.status !== 'approved';
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                disabled={disabledRow || isLockedNonLeave || isManualLeaveBlocked}
                                onClick={() => setLearnerStatus(l.learner_id, opt.key, l.is_locked)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                                  isSelected
                                    ? opt.active
                                    : 'text-muted hover:text-ink hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {l.leave_info ? (
                          <div className="flex items-center gap-1.5">
                            <StatusBadge
                              status={l.leave_info.status === 'approved' ? 'on_leave' : 'pending_leave'}
                            />
                            {l.is_locked && (
                              <span title="Locked by approved leave" aria-label="Locked by approved leave">
                                <Lock className="h-3.5 w-3.5 text-academic" />
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          disabled={disabledRow}
                          value={draftRemarks[l.learner_id] || ''}
                          onChange={(e) => {
                            setDraftRemarks((prev) => ({ ...prev, [l.learner_id]: e.target.value }));
                            setDirty(true);
                          }}
                          placeholder="Optional remarks..."
                          className="w-full min-w-[160px] h-8 px-2.5 rounded-lg border border-borderSoft text-xs disabled:bg-slate-50"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Table Footer Submit Bar (non-overlapping) */}
      {data?.is_working_day && data.learners.length > 0 && (
        <div className="card-surface px-5 py-4 flex flex-wrap items-center justify-between gap-4 border-academic/30">
          <div className="text-xs text-ink">
            <span className="font-semibold">{markedEntries.length}</span> of{' '}
            <span className="font-semibold">{data.learners.length}</span> learners marked for{' '}
            <span className="font-semibold text-navy">{data.batch_name}</span> ({attendanceDate})
          </div>
          <button
            type="button"
            disabled={!markedEntries.length}
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-academic px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Submit Attendance
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Verify & Submit Attendance"
        message={`Submit attendance for ${markedEntries.length} learner(s) in ${data?.batch_name} on ${attendanceDate}? Present: ${counters.present}, Absent: ${counters.absent}, Late: ${counters.late}, On Leave: ${counters.approvedLeave}.`}
        confirmLabel="Submit to Database"
        loading={submitting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleSubmit}
      />
    </div>
  );
};
