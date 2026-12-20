import React from 'react';
import { RotateCcw, Search } from 'lucide-react';

interface LeaveFiltersProps {
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  statusFilter: string;
  onStatusChange?: (val: string) => void;
  statusOptions?: Array<{ value: string; label: string }>;
  leaveTypeFilter: string;
  onLeaveTypeChange: (val: string) => void;
  fromDate: string;
  onFromDateChange: (val: string) => void;
  toDate: string;
  onToDateChange: (val: string) => void;
  batchId?: string;
  onBatchChange?: (val: string) => void;
  batches?: Array<{ id: number; name: string }>;
  onReset: () => void;
}

export const LeaveFilters: React.FC<LeaveFiltersProps> = ({
  search,
  onSearchChange,
  searchPlaceholder = 'Search by Request ID (e.g. LV-0001)...',
  statusFilter,
  onStatusChange,
  statusOptions = [
    { value: '', label: 'All Statuses' },
    { value: 'pending', label: 'Pending' },
    { value: 'approved', label: 'Approved' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'cancelled', label: 'Cancelled' },
  ],
  leaveTypeFilter,
  onLeaveTypeChange,
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
  batchId,
  onBatchChange,
  batches,
  onReset,
}) => {
  const hasActiveFilter = Boolean(
    search.trim() || leaveTypeFilter || fromDate || toDate || batchId
  );

  return (
    <div className="card-surface p-4 flex flex-wrap items-center gap-3">
      <div className="relative min-w-[220px] flex-1 max-w-xs">
        <Search className="h-4 w-4 text-muted absolute left-3 top-3" />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label="Search leave requests"
          className="w-full h-10 pl-9 pr-3 rounded-lg border border-borderSoft text-sm bg-white"
        />
      </div>

      {onBatchChange && batches && (
        <select
          aria-label="Filter by batch"
          value={batchId || ''}
          onChange={(e) => onBatchChange(e.target.value)}
          className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white"
        >
          <option value="">All Batches</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      )}

      {onStatusChange && (
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => onStatusChange(e.target.value)}
          className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white"
        >
          {statusOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      )}

      <select
        aria-label="Filter by leave type"
        value={leaveTypeFilter}
        onChange={(e) => onLeaveTypeChange(e.target.value)}
        className="h-10 rounded-lg border border-borderSoft px-3 text-sm bg-white"
      >
        <option value="">All Leave Types</option>
        <option value="full_day">Full Day</option>
        <option value="half_day">Half Day</option>
      </select>

      <div className="flex items-center gap-2">
        <input
          type="date"
          aria-label="Filter from date"
          value={fromDate}
          onChange={(e) => onFromDateChange(e.target.value)}
          className="h-10 rounded-lg border border-borderSoft px-2.5 text-xs bg-white"
        />
        <span className="text-xs text-muted">to</span>
        <input
          type="date"
          aria-label="Filter to date"
          min={fromDate || undefined}
          value={toDate}
          onChange={(e) => onToDateChange(e.target.value)}
          className="h-10 rounded-lg border border-borderSoft px-2.5 text-xs bg-white"
        />
      </div>

      {hasActiveFilter && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 h-10 rounded-lg border border-borderSoft bg-white px-3 text-xs font-medium text-ink hover:bg-slate-50"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </button>
      )}
    </div>
  );
};
