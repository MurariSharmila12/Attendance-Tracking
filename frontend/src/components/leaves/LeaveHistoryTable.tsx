import React from 'react';
import { Eye, MessageCircle } from 'lucide-react';
import { DataTable, ColumnDef } from '../tables/DataTable';
import { LeaveEmptyState } from './LeaveEmptyState';
import { LeaveStatusBadge } from './LeaveStatusBadge';
import { formatLeaveRequestId, LeaveItem } from './types';
import { formatDateTime, formatReadableDate } from '../../utils/date';

interface LeaveHistoryTableProps {
  mode?: 'requests' | 'history';
  items: LeaveItem[];
  total: number;
  page: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  showApplicant?: boolean;
  canDecide?: boolean;
  onViewDetails?: (item: LeaveItem) => void;
  onViewReason?: (item: LeaveItem) => void;
  onCancelPending?: (id: number) => void;
  emptyMessage?: string;
}

export const LeaveHistoryTable: React.FC<LeaveHistoryTableProps> = ({
  mode = 'history',
  items,
  total,
  page,
  pageSize = 20,
  onPageChange,
  showApplicant = true,
  canDecide = false,
  onViewDetails,
  onViewReason,
  onCancelPending,
  emptyMessage,
}) => {
  if (!items.length) {
    return <LeaveEmptyState message={emptyMessage} />;
  }

  const columns: ColumnDef<LeaveItem>[] = [
    {
      key: 'request_id',
      header: 'Request ID',
      render: (r) => (
        <span className="font-mono text-xs font-semibold text-navy">
          {formatLeaveRequestId(r.id)}
        </span>
      ),
    },
    ...(showApplicant
      ? [
          {
            key: 'applicant',
            header: 'Applicant',
            render: (r: LeaveItem) => (
              <div>
                <p className="font-semibold text-xs text-ink">{r.learner_name}</p>
                <p className="text-[11px] text-muted">
                  {r.learner_code} · {r.batch_name}
                </p>
              </div>
            ),
          },
          ...(mode === 'history'
            ? [
                {
                  key: 'role',
                  header: 'Role',
                  render: (r: LeaveItem) => (
                    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-ink">
                      {r.applicant_role || 'Learner'}
                    </span>
                  ),
                },
              ]
            : []),
        ]
      : []),
    {
      key: 'leave_type',
      header: 'Leave Type',
      render: (r) => (
        <span className="text-xs font-medium capitalize text-ink">
          {r.leave_type.replace('_', ' ')}
        </span>
      ),
    },
    {
      key: 'from_date',
      header: 'From Date',
      render: (r) => <span className="text-xs tabular-nums">{formatReadableDate(r.from_date)}</span>,
    },
    {
      key: 'to_date',
      header: 'To Date',
      render: (r) => <span className="text-xs tabular-nums">{formatReadableDate(r.to_date)}</span>,
    },
    {
      key: 'duration',
      header: 'Days',
      render: (r) => (
        <span className="text-xs font-semibold tabular-nums text-ink">{r.leave_days}d</span>
      ),
    },
    {
      key: 'applied_on',
      header: 'Applied On',
      render: (r) => (
        <span className="text-xs text-muted tabular-nums">{formatDateTime(r.submitted_at)}</span>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      render: (r) => (
        <button
          type="button"
          onClick={() => (onViewReason ? onViewReason(r) : onViewDetails?.(r))}
          title="View Leave Reason"
          aria-label="View Leave Reason"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-borderSoft bg-white text-[#1D2B7B] hover:bg-[#EFF6FF] hover:border-[#1D2B7B]/30 transition"
        >
          <MessageCircle className="h-4 w-4" />
        </button>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <LeaveStatusBadge status={r.status} />,
    },
    ...(mode === 'history'
      ? [
          {
            key: 'reviewed_by',
            header: 'Reviewed By',
            render: (r: LeaveItem) => (
              <span className="text-xs font-medium text-ink">
                {r.status === 'pending'
                  ? 'Not reviewed yet'
                  : r.decided_by_name || 'Not available'}
              </span>
            ),
          },
          {
            key: 'reviewed_on',
            header: 'Reviewed On',
            render: (r: LeaveItem) => (
              <span className="text-xs text-muted tabular-nums">
                {r.status === 'pending'
                  ? '—'
                  : r.decided_at
                    ? formatDateTime(r.decided_at)
                    : 'Not available'}
              </span>
            ),
          },
          {
            key: 'remarks',
            header: 'Remarks',
            render: (r: LeaveItem) => {
              const text = r.reviewer_remarks?.trim();
              if (!text) {
                return <span className="text-xs text-muted">No remarks provided.</span>;
              }
              return (
                <button
                  type="button"
                  onClick={() => onViewReason?.(r)}
                  title={text}
                  className="max-w-[170px] truncate text-left text-xs text-ink hover:text-academic hover:underline"
                >
                  {text}
                </button>
              );
            },
          },
          ...(onCancelPending
            ? [
                {
                  key: 'cancel',
                  header: 'Action',
                  render: (r: LeaveItem) =>
                    r.status === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => onCancelPending(r.id)}
                        className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-[#DC2626] hover:bg-red-50 transition"
                      >
                        Cancel
                      </button>
                    ) : (
                      <span className="text-xs text-muted">—</span>
                    ),
                },
              ]
            : []),
        ]
      : [
          {
            key: 'action',
            header: 'Action',
            render: (r: LeaveItem) => (
              <button
                type="button"
                onClick={() => onViewDetails?.(r)}
                className="inline-flex items-center gap-1 rounded-lg bg-lightBlueBg px-2.5 py-1.5 text-xs font-semibold text-academic hover:bg-blue-100 transition"
              >
                <Eye className="h-3.5 w-3.5" />
                {r.status === 'pending' && canDecide ? 'Review' : 'Details'}
              </button>
            ),
          },
        ]),
  ];

  return (
    <DataTable
      columns={columns}
      data={items}
      total={total}
      page={page}
      pageSize={pageSize}
      onPageChange={onPageChange}
      rowKey={(r) => r.id}
    />
  );
};
