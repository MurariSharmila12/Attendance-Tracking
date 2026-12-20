import React from 'react';
import { Download } from 'lucide-react';
import { SlideOverDrawer } from '../common/Feedback';
import { LeaveStatusBadge } from './LeaveStatusBadge';
import { formatLeaveRequestId, LeaveItem } from './types';
import { formatDateTime, formatReadableDate } from '../../utils/date';
import { getApiBaseUrl, STORAGE_ACCESS_KEY } from '../../services/api';
import { useToast } from '../common/ToastProvider';

interface LeaveDetailsModalProps {
  item: LeaveItem | null;
  onClose: () => void;
  canDecide?: boolean;
  remarks?: string;
  onRemarksChange?: (val: string) => void;
  onRequestDecision?: (decision: 'approved' | 'rejected') => void;
  canCancel?: boolean;
  onRequestCancel?: (id: number) => void;
}

export const LeaveDetailsModal: React.FC<LeaveDetailsModalProps> = ({
  item,
  onClose,
  canDecide = false,
  remarks = '',
  onRemarksChange,
  onRequestDecision,
  canCancel = false,
  onRequestCancel,
}) => {
  const { showToast } = useToast();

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
      showToast(err instanceof Error ? err.message : 'Unable to download document', 'error');
    }
  };

  return (
    <SlideOverDrawer
      open={Boolean(item)}
      onClose={onClose}
      title={item ? `Leave Application ${formatLeaveRequestId(item.id)}` : 'Leave Application Details'}
      subtitle={item ? `${item.learner_name} (${item.learner_code})` : ''}
    >
      {item && (
        <div className="space-y-5 text-sm">
          <div className="rounded-xl bg-slate-50 border border-borderSoft p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">Request ID</span>
              <span className="font-mono font-semibold text-navy">{formatLeaveRequestId(item.id)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Batch</span>
              <span className="font-semibold text-ink">{item.batch_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Leave Type</span>
              <span className="font-semibold text-ink capitalize">{item.leave_type.replace('_', ' ')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Status</span>
              <LeaveStatusBadge status={item.status} />
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Duration</span>
              <span className="font-semibold text-ink">
                {formatReadableDate(item.from_date)} to {formatReadableDate(item.to_date)} ({item.leave_days} day(s))
              </span>
            </div>
            {item.half_day_session && (
              <div className="flex justify-between">
                <span className="text-muted">Half-Day Session</span>
                <span className="font-semibold text-ink capitalize">
                  {item.half_day_session.replace('_', ' ')}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted">Applied On</span>
              <span className="font-medium text-ink">{formatDateTime(item.submitted_at)}</span>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-muted uppercase mb-1">Reason for Leave</h4>
            <p className="rounded-xl border border-borderSoft p-3 text-sm text-ink">{item.reason}</p>
          </div>

          {item.reviewer_remarks && (
            <div>
              <h4 className="text-xs font-semibold text-muted uppercase mb-1">Reviewer Remarks</h4>
              <p className="rounded-xl border border-borderSoft bg-slate-50/70 p-3 text-sm text-ink">
                {item.reviewer_remarks}
              </p>
            </div>
          )}

          {item.documents?.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-muted uppercase mb-2">Supporting Document(s)</h4>
              <div className="space-y-2">
                {item.documents.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => downloadDocument(item.id, doc.id, doc.original_filename)}
                    className="w-full flex items-center justify-between rounded-xl border border-borderSoft px-3.5 py-2.5 text-xs font-medium text-academic hover:bg-lightBlueBg transition"
                  >
                    <span className="truncate">{doc.original_filename}</span>
                    <Download className="h-4 w-4 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {item.approval_history?.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-muted uppercase mb-2">Approval History</h4>
              <div className="space-y-2">
                {item.approval_history.map((h) => (
                  <div key={h.id} className="rounded-xl border border-borderSoft p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <LeaveStatusBadge status={h.action} />
                      <span className="text-muted">{formatDateTime(h.acted_at)}</span>
                    </div>
                    <p className="mt-1.5 font-medium text-ink">By {h.acted_by_name}</p>
                    {h.remarks && <p className="text-muted mt-0.5">Remarks: {h.remarks}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {item.status === 'pending' && canDecide && onRequestDecision && (
            <div className="space-y-3 border-t border-borderSoft pt-4">
              <label className="block text-xs font-semibold text-muted uppercase">Reviewer Remarks</label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => onRemarksChange?.(e.target.value)}
                placeholder="Optional approval or rejection remarks..."
                className="w-full rounded-xl border border-borderSoft p-3 text-sm"
              />
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => onRequestDecision('approved')}
                  className="flex-1 rounded-xl bg-[#16A34A] py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => onRequestDecision('rejected')}
                  className="flex-1 rounded-xl bg-[#DC2626] py-2.5 text-sm font-semibold text-white hover:bg-red-700 transition"
                >
                  Reject
                </button>
              </div>
            </div>
          )}

          {item.status === 'pending' && canCancel && onRequestCancel && (
            <div className="border-t border-borderSoft pt-4">
              <button
                type="button"
                onClick={() => onRequestCancel(item.id)}
                className="w-full rounded-xl border border-red-200 bg-red-50 py-2.5 text-sm font-semibold text-[#DC2626] hover:bg-red-100 transition"
              >
                Cancel Pending Request
              </button>
            </div>
          )}
        </div>
      )}
    </SlideOverDrawer>
  );
};
