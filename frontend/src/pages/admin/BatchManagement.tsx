import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Eye,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { DataTable, ColumnDef } from '../../components/tables/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import {
  CardSkeleton,
  ErrorState,
  Modal,
  SlideOverDrawer,
} from '../../components/common/Feedback';
import { useToast } from '../../components/common/ToastProvider';
import { api, extractErrorMessage } from '../../services/api';
import { formatReadableDate } from '../../utils/date';

interface BatchRow {
  id: number;
  batch_code: string;
  name: string;
  course_id: number;
  course_name: string;
  start_date: string;
  end_date: string;
  status: 'active' | 'completed' | 'inactive';
  description?: string | null;
  total_learners: number;
  assigned_trainers: Array<{ trainer_id: number; trainer_code: string; full_name: string }>;
}

export const BatchManagement: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BatchRow | null>(null);
  const [detailBatchId, setDetailBatchId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState('');
  const [courseId, setCourseId] = useState<string>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState<'active' | 'completed' | 'inactive'>('active');
  const [description, setDescription] = useState('');

  const { data: coursesData } = useQuery({
    queryKey: ['courses-list'],
    queryFn: async () => (await api.get<{ items: Array<{ id: number; name: string; code: string }> }>('/courses')).data,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['batches', search, statusFilter, page],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), page_size: '15' });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      return (await api.get<{ items: BatchRow[]; total: number; page: number; page_size: number }>(`/batches?${params}`)).data;
    },
  });

  const { data: detailData } = useQuery({
    queryKey: ['batch-detail', detailBatchId],
    queryFn: async () => (await api.get(`/batches/${detailBatchId}`)).data,
    enabled: Boolean(detailBatchId),
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCourseId(String(coursesData?.items?.[0]?.id || ''));
    setStartDate('');
    setEndDate('');
    setStatus('active');
    setDescription('');
    setFormOpen(true);
  };

  const openEdit = (b: BatchRow) => {
    setEditing(b);
    setName(b.name);
    setCourseId(String(b.course_id));
    setStartDate(b.start_date);
    setEndDate(b.end_date);
    setStatus(b.status);
    setDescription(b.description || '');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        name,
        course_id: Number(courseId),
        start_date: startDate,
        end_date: endDate,
        status,
        description: description || null,
      };
      if (editing) {
        await api.put(`/batches/${editing.id}`, payload);
        showToast('Batch updated successfully.', 'success');
      } else {
        await api.post('/batches', payload);
        showToast('Batch created successfully.', 'success');
      }
      setFormOpen(false);
      qc.invalidateQueries({ queryKey: ['batches'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (b: BatchRow, nextStatus: string) => {
    try {
      await api.patch(`/batches/${b.id}/status`, { status: nextStatus });
      showToast(`Batch status updated to ${nextStatus}.`, 'success');
      qc.invalidateQueries({ queryKey: ['batches'] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const columns: ColumnDef<BatchRow>[] = [
    { key: 'code', header: 'Batch ID', render: (r) => <span className="font-mono text-xs font-semibold text-navy">{r.batch_code}</span> },
    {
      key: 'name',
      header: 'Batch Name',
      render: (r) => (
        <div>
          <p className="font-semibold text-ink">{r.name}</p>
          <p className="text-xs text-muted">{r.course_name}</p>
        </div>
      ),
    },
    {
      key: 'dates',
      header: 'Duration',
      render: (r) => (
        <span className="text-xs tabular-nums text-ink">
          {formatReadableDate(r.start_date)} — {formatReadableDate(r.end_date)}
        </span>
      ),
    },
    {
      key: 'trainers',
      header: 'Assigned Trainer(s)',
      render: (r) =>
        r.assigned_trainers.length ? (
          <span className="text-xs text-ink">{r.assigned_trainers.map((t) => t.full_name).join(', ')}</span>
        ) : (
          <span className="text-xs text-muted">Unassigned</span>
        ),
    },
    {
      key: 'learners',
      header: 'Learners',
      render: (r) => <span className="font-semibold tabular-nums">{r.total_learners}</span>,
    },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDetailBatchId(r.id)}
            className="rounded-lg border border-borderSoft p-1.5 text-muted hover:text-academic hover:bg-lightBlueBg"
            title="View Batch Details"
          >
            <Eye className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => openEdit(r)}
            className="rounded-lg border border-borderSoft p-1.5 text-muted hover:text-ink hover:bg-slate-50"
            title="Edit Batch"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <select
            aria-label={`Change status for ${r.name}`}
            value={r.status}
            onChange={(e) => handleStatusChange(r, e.target.value)}
            className="h-8 rounded-lg border border-borderSoft px-2 text-xs bg-white"
          >
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      ),
    },
  ];

  return (
    <AppShell title="Batch Management" breadcrumbs={[{ label: 'Academic Management' }, { label: 'Batches' }]}>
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
              placeholder="Search batch name or ID..."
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
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-borderSoft p-0.5 bg-slate-50">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md ${viewMode === 'table' ? 'bg-white shadow-sm text-navy' : 'text-muted'}`}
              aria-label="Table view"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`p-1.5 rounded-md ${viewMode === 'cards' ? 'bg-white shadow-sm text-navy' : 'text-muted'}`}
              aria-label="Card view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-academic px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Create Batch
          </button>
        </div>
      </div>

      {isLoading ? (
        <CardSkeleton rows={5} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : viewMode === 'table' ? (
        <DataTable
          columns={columns}
          data={data?.items || []}
          total={data?.total || 0}
          page={page}
          pageSize={15}
          onPageChange={setPage}
          rowKey={(r) => r.id}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(data?.items || []).map((b) => (
            <div key={b.id} className="card-surface p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-semibold text-navy">{b.batch_code}</span>
                  <StatusBadge status={b.status} />
                </div>
                <h3 className="mt-2 text-base font-bold text-ink">{b.name}</h3>
                <p className="text-xs text-muted">{b.course_name}</p>
                <div className="mt-3 text-xs text-ink space-y-1">
                  <p>
                    Duration: {formatReadableDate(b.start_date)} – {formatReadableDate(b.end_date)}
                  </p>
                  <p>Learners: {b.total_learners}</p>
                  <p>
                    Trainers:{' '}
                    {b.assigned_trainers.length
                      ? b.assigned_trainers.map((t) => t.full_name).join(', ')
                      : 'Unassigned'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-borderSoft">
                <button
                  type="button"
                  onClick={() => setDetailBatchId(b.id)}
                  className="flex-1 rounded-lg bg-lightBlueBg py-2 text-xs font-semibold text-academic hover:bg-blue-100"
                >
                  View Learners & Summary
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  className="rounded-lg border border-borderSoft px-3 py-2 text-xs font-semibold text-ink hover:bg-slate-50"
                >
                  Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Batch Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Batch' : 'Create New Batch'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Batch Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. AI Academy Batch-2"
              className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Course</label>
            <select
              required
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white"
            >
              {(coursesData?.items || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Start Date</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">End Date</label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'active' | 'completed' | 'inactive')}
              className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white"
            >
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-borderSoft p-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-borderSoft px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-academic px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Batch'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Batch Detail Drawer */}
      <SlideOverDrawer
        open={Boolean(detailBatchId)}
        onClose={() => setDetailBatchId(null)}
        title={detailData?.name || 'Batch Details'}
        subtitle={detailData ? `${detailData.batch_code} · ${detailData.course_name}` : ''}
      >
        {detailData && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-borderSoft p-4 text-xs">
              <div>
                <p className="text-muted">Batch Attendance %</p>
                <p className="text-lg font-bold text-navy mt-0.5">
                  {detailData.attendance_summary?.percentage_display || 'N/A'}
                </p>
              </div>
              <div>
                <p className="text-muted">Active Learners</p>
                <p className="text-lg font-bold text-ink mt-0.5">{detailData.total_learners}</p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-muted uppercase mb-2">Enrolled Learners</h4>
              <div className="divide-y divide-borderSoft border border-borderSoft rounded-xl overflow-hidden">
                {!detailData.learners?.length ? (
                  <p className="p-4 text-xs text-muted text-center">No active learners assigned yet.</p>
                ) : (
                  detailData.learners.map(
                    (lrn: {
                      learner_id: number;
                      learner_code: string;
                      full_name: string;
                      percentage_display: string;
                    }) => (
                      <div key={lrn.learner_id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                        <div>
                          <p className="font-semibold text-ink">{lrn.full_name}</p>
                          <p className="text-muted">{lrn.learner_code}</p>
                        </div>
                        <span className="font-semibold text-academic tabular-nums">{lrn.percentage_display}</span>
                      </div>
                    )
                  )
                )}
              </div>
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </AppShell>
  );
};
