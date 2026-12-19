import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { AttendanceSectionLayout } from '../../components/attendance/AttendanceSectionLayout';
import { StatusBadge } from '../../components/common/StatusBadge';
import { CardSkeleton, ConfirmDialog, ErrorState, Modal } from '../../components/common/Feedback';
import { useToast } from '../../components/common/ToastProvider';
import { api, extractErrorMessage } from '../../services/api';
import { formatReadableDate } from '../../utils/date';

interface HolidayRow {
  id: number;
  holiday_date: string;
  name: string;
  description?: string | null;
  holiday_type: 'national' | 'academy' | 'batch_specific';
  batch_id?: number | null;
  batch_name: string;
}

interface WorkingDayRow {
  day_of_week: number;
  day_name: string;
  is_working_day: boolean;
}

export const HolidayManagement: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [year, setYear] = useState(new Date().getFullYear());

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HolidayRow | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const [hDate, setHDate] = useState('');
  const [hName, setHName] = useState('');
  const [hType, setHType] = useState<'national' | 'academy' | 'batch_specific'>('academy');
  const [hBatchId, setHBatchId] = useState('');
  const [hDesc, setHDesc] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: holidaysData, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['holidays', year],
    queryFn: async () => (await api.get<{ items: HolidayRow[] }>(`/holidays?year=${year}`)).data,
  });

  const { data: settingsData } = useQuery({
    queryKey: ['academy-settings'],
    queryFn: async () => (await api.get<{ working_days: WorkingDayRow[] }>('/settings')).data,
  });

  const { data: batchesData } = useQuery({
    queryKey: ['batches-holiday'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; name: string }> }>('/batches?page=1&page_size=100')).data,
  });

  const [localWorkingDays, setLocalWorkingDays] = useState<WorkingDayRow[] | null>(null);
  const workingDays = localWorkingDays || settingsData?.working_days || [];

  const toggleDay = (dow: number) => {
    const next = workingDays.map((d) =>
      d.day_of_week === dow ? { ...d, is_working_day: !d.is_working_day } : d
    );
    setLocalWorkingDays(next);
  };

  const saveWorkingDays = async () => {
    try {
      await api.put('/settings', {
        working_days: workingDays.map((d) => ({
          day_of_week: d.day_of_week,
          is_working_day: d.is_working_day,
        })),
      });
      setLocalWorkingDays(null);
      qc.invalidateQueries({ queryKey: ['academy-settings'] });
      showToast('Weekly working-day schedule saved.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const openCreate = () => {
    setEditing(null);
    setHDate('');
    setHName('');
    setHType('academy');
    setHBatchId('');
    setHDesc('');
    setModalOpen(true);
  };

  const openEdit = (h: HolidayRow) => {
    setEditing(h);
    setHDate(h.holiday_date);
    setHName(h.name);
    setHType(h.holiday_type);
    setHBatchId(h.batch_id ? String(h.batch_id) : '');
    setHDesc(h.description || '');
    setModalOpen(true);
  };

  const handleSaveHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        holiday_date: hDate,
        name: hName,
        holiday_type: hType,
        batch_id: hType === 'batch_specific' && hBatchId ? Number(hBatchId) : null,
        description: hDesc || null,
      };
      if (editing) {
        await api.put(`/holidays/${editing.id}`, payload);
        showToast('Holiday updated.', 'success');
      } else {
        await api.post('/holidays', payload);
        showToast('Holiday added.', 'success');
      }
      setModalOpen(false);
      qc.invalidateQueries({ queryKey: ['holidays'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await api.delete(`/holidays/${deleteId}`);
      showToast('Holiday removed.', 'success');
      setDeleteId(null);
      qc.invalidateQueries({ queryKey: ['holidays'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <AppShell title="Holiday & Working Calendar Management" breadcrumbs={[{ label: 'Attendance' }, { label: 'Holidays' }]}>
      <AttendanceSectionLayout roleScope="admin">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Weekly Working Days Config */}
        <div className="lg:col-span-4 card-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-ink">Weekly Working Days</h2>
              <p className="text-xs text-muted">Non-working days are excluded from attendance totals</p>
            </div>
          </div>
          <div className="space-y-2">
            {workingDays.map((d) => (
              <label key={d.day_of_week} className="flex items-center justify-between rounded-xl border border-borderSoft px-3.5 py-2.5 cursor-pointer hover:bg-slate-50">
                <span className="text-sm font-medium text-ink">{d.day_name}</span>
                <input
                  type="checkbox"
                  checked={d.is_working_day}
                  onChange={() => toggleDay(d.day_of_week)}
                  className="h-4 w-4 rounded text-academic"
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={saveWorkingDays}
            disabled={!localWorkingDays}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-navy py-2.5 text-xs font-semibold text-white hover:bg-navy/90 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> Save Working Schedule
          </button>
        </div>

        {/* Holidays Table */}
        <div className="lg:col-span-8 space-y-4">
          <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-academic" />
              <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="h-9 rounded-lg border border-borderSoft px-3 text-sm bg-white">
                {[year - 1, year, year + 1].map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-academic px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">
              <Plus className="h-4 w-4" /> Add Holiday
            </button>
          </div>

          {isLoading ? (
            <CardSkeleton rows={5} />
          ) : isError ? (
            <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
          ) : (
            <div className="card-surface overflow-hidden">
              <table className="min-w-full divide-y divide-borderSoft text-sm">
                <thead className="bg-slate-50 text-xs text-muted uppercase">
                  <tr>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Holiday Name</th>
                    <th className="px-4 py-3 text-left">Scope</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borderSoft">
                  {!(holidaysData?.items?.length) ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-10 text-center text-xs text-muted">No holidays configured for {year}.</td>
                    </tr>
                  ) : (
                    holidaysData.items.map((h) => (
                      <tr key={h.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 text-xs font-semibold tabular-nums text-navy">{formatReadableDate(h.holiday_date)}</td>
                        <td className="px-4 py-3">
                          <p className="text-sm font-semibold text-ink">{h.name}</p>
                          {h.description && <p className="text-xs text-muted">{h.description}</p>}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status="holiday" customLabel={`${h.holiday_type.replace('_', ' ')} (${h.batch_name})`} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button type="button" onClick={() => openEdit(h)} className="rounded-lg border border-borderSoft p-1.5 text-muted hover:text-ink"><Pencil className="h-4 w-4" /></button>
                            <button type="button" onClick={() => setDeleteId(h.id)} className="rounded-lg border border-borderSoft p-1.5 text-muted hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Holiday' : 'Add Holiday'}>
        <form onSubmit={handleSaveHoliday} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Holiday Date</label>
              <input type="date" required value={hDate} onChange={(e) => setHDate(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Type</label>
              <select value={hType} onChange={(e) => setHType(e.target.value as HolidayRow['holiday_type'])} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white">
                <option value="academy">Academy-wide</option>
                <option value="national">National</option>
                <option value="batch_specific">Batch Specific</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Holiday Name</label>
            <input type="text" required value={hName} onChange={(e) => setHName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
          </div>
          {hType === 'batch_specific' && (
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Batch</label>
              <select required value={hBatchId} onChange={(e) => setHBatchId(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white">
                <option value="">Select batch...</option>
                {(batchesData?.items || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Description</label>
            <textarea rows={2} value={hDesc} onChange={(e) => setHDesc(e.target.value)} className="w-full rounded-lg border border-borderSoft p-2.5 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-borderSoft px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-academic px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
              {saving ? 'Saving...' : 'Save Holiday'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Remove Holiday"
        message="Removing this holiday will include that date in future working-day calculations. Proceed?"
        confirmLabel="Remove"
        variant="danger"
        onCancel={() => setDeleteId(null)}
        onConfirm={handleDelete}
      />
      </AttendanceSectionLayout>
    </AppShell>
  );
};
