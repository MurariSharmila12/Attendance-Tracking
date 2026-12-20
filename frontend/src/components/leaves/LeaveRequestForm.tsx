import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FileUp } from 'lucide-react';
import { ConfirmDialog } from '../common/Feedback';
import { useToast } from '../common/ToastProvider';
import { api, extractErrorMessage } from '../../services/api';
import { todayISTString } from '../../utils/date';

interface LeaveRequestFormProps {
  applicantName?: string;
  applicantCode?: string;
  batchName?: string;
  onSuccess: () => void;
  onCancel: () => void;
}

export const LeaveRequestForm: React.FC<LeaveRequestFormProps> = ({
  applicantName,
  applicantCode,
  batchName,
  onSuccess,
  onCancel,
}) => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const today = todayISTString();

  const [leaveType, setLeaveType] = useState<'full_day' | 'half_day'>('full_day');
  const [halfDaySession, setHalfDaySession] = useState<'first_half' | 'second_half'>('first_half');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const estimatedDays = useMemo(() => {
    if (leaveType === 'half_day') return 0.5;
    if (!fromDate || !toDate || toDate < fromDate) return 0;
    const diff =
      (new Date(`${toDate}T00:00:00`).getTime() - new Date(`${fromDate}T00:00:00`).getTime()) /
      86400000;
    return Math.floor(diff) + 1;
  }, [leaveType, fromDate, toDate]);

  const validateAndConfirm = () => {
    if (!fromDate) {
      setValidationError('Please select a valid Start Date.');
      return;
    }
    if (leaveType === 'full_day' && (!toDate || toDate < fromDate)) {
      setValidationError('End Date cannot be earlier than Start Date.');
      return;
    }
    if (reason.trim().length < 3) {
      setValidationError('Please provide a reason for leave (at least 3 characters).');
      return;
    }
    setValidationError(null);
    setConfirmOpen(true);
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('leave_type', leaveType);
      fd.append('from_date', fromDate);
      fd.append('to_date', leaveType === 'half_day' ? fromDate : toDate);
      fd.append('reason', reason.trim());
      if (leaveType === 'half_day') fd.append('half_day_session', halfDaySession);
      if (file) fd.append('document', file);

      await api.post('/leaves', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      showToast('Leave request submitted successfully.', 'success');
      qc.invalidateQueries({ queryKey: ['my-leaves'] });
      qc.invalidateQueries({ queryKey: ['leaves-list'] });
      qc.invalidateQueries({ queryKey: ['learner-dashboard'] });
      onSuccess();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
      setConfirmOpen(false);
    }
  };

  return (
    <>
      <div className="max-w-2xl card-surface p-6 space-y-5">
        <div className="border-b border-borderSoft pb-3">
          <h2 className="text-base font-bold text-navy">Leave Request</h2>
          <p className="text-xs text-muted mt-0.5">Submit and manage your leave applications.</p>
        </div>

        {(applicantName || applicantCode || batchName) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-slate-50 border border-borderSoft p-4 text-xs">
            <div>
              <span className="text-muted block">Applicant</span>
              <strong className="text-ink">{applicantName || '—'}</strong>
            </div>
            <div>
              <span className="text-muted block">ID</span>
              <strong className="text-navy font-mono">{applicantCode || '—'}</strong>
            </div>
            <div>
              <span className="text-muted block">Active Batch</span>
              <strong className="text-ink">{batchName || 'Unassigned'}</strong>
            </div>
          </div>
        )}

        {validationError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-[#DC2626]">
            {validationError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Leave Type</label>
            <select
              value={leaveType}
              onChange={(e) => {
                const v = e.target.value as 'full_day' | 'half_day';
                setLeaveType(v);
                if (v === 'half_day') setToDate(fromDate);
              }}
              className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white"
            >
              <option value="full_day">Full Day</option>
              <option value="half_day">Half Day</option>
            </select>
          </div>
          {leaveType === 'half_day' && (
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Half-Day Session</label>
              <select
                value={halfDaySession}
                onChange={(e) =>
                  setHalfDaySession(e.target.value as 'first_half' | 'second_half')
                }
                className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white"
              >
                <option value="first_half">First Half (Morning)</option>
                <option value="second_half">Second Half (Afternoon)</option>
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">Start Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                if (leaveType === 'half_day' || toDate < e.target.value) setToDate(e.target.value);
              }}
              className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">End Date</label>
            <input
              type="date"
              disabled={leaveType === 'half_day'}
              min={fromDate}
              value={leaveType === 'half_day' ? fromDate : toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm disabled:bg-slate-50"
            />
          </div>
        </div>

        <div className="rounded-xl bg-lightBlueBg px-4 py-2.5 text-xs font-medium text-navy">
          Number of Days: <strong>{estimatedDays}</strong> day(s) (holidays &amp; non-working days
          are automatically excluded on submission)
        </div>

        <div>
          <label className="block text-xs font-semibold text-ink mb-1">Reason for Leave</label>
          <textarea
            rows={4}
            required
            minLength={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Describe your reason clearly..."
            className="w-full rounded-xl border border-borderSoft p-3 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-ink mb-1">
            Supporting Document (Optional — PDF, PNG, JPG)
          </label>
          <label className="flex items-center gap-3 rounded-xl border border-dashed border-borderSoft p-3 cursor-pointer hover:bg-slate-50 text-xs text-muted">
            <FileUp className="h-4 w-4 text-academic" />
            <span>{file ? file.name : 'Choose a file to attach...'}</span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-borderSoft px-4 py-2 text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              setReason('');
              setFile(null);
              setFromDate(today);
              setToDate(today);
              setValidationError(null);
            }}
            className="rounded-xl border border-borderSoft px-4 py-2 text-sm font-medium"
          >
            Reset Form
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={validateAndConfirm}
            className="rounded-xl bg-academic px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Leave Request'}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Submit Leave Request"
        message={`Submit ${leaveType.replace('_', ' ')} leave from ${fromDate} to ${
          leaveType === 'half_day' ? fromDate : toDate
        } for review?`}
        confirmLabel="Submit Leave Request"
        loading={submitting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleSubmit}
      />
    </>
  );
};
