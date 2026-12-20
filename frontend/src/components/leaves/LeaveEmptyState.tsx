import React from 'react';
import { CalendarX2 } from 'lucide-react';

interface LeaveEmptyStateProps {
  title?: string;
  message?: string;
}

export const LeaveEmptyState: React.FC<LeaveEmptyStateProps> = ({
  title = 'No leave requests found.',
  message = 'Try adjusting your filters or date range to view matching leave applications.',
}) => (
  <div className="card-surface p-10 text-center flex flex-col items-center">
    <div className="h-12 w-12 rounded-2xl bg-slate-100 flex items-center justify-center text-muted mb-3">
      <CalendarX2 className="h-6 w-6" />
    </div>
    <h3 className="text-sm font-semibold text-ink">{title}</h3>
    <p className="text-xs text-muted mt-1 max-w-sm">{message}</p>
  </div>
);
