import React from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Inbox, RefreshCw, X } from 'lucide-react';

export const CardSkeleton: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div className="card-surface p-5 animate-pulse space-y-3">
    <div className="h-4 w-40 bg-slate-200 rounded" />
    {Array.from({ length: rows }).map((_, idx) => (
      <div key={idx} className="h-10 w-full bg-slate-100 rounded-lg" />
    ))}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
    <div className="h-12 w-12 rounded-2xl bg-lightBlueBg text-academic flex items-center justify-center mb-3">
      <Inbox className="h-6 w-6" />
    </div>
    <h3 className="text-sm font-semibold text-ink">{title}</h3>
    {description && <p className="mt-1 text-xs text-muted max-w-sm">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({
  message,
  onRetry,
}) => (
  <div className="card-surface p-6 flex flex-col items-center justify-center text-center">
    <div className="h-11 w-11 rounded-full bg-red-50 text-[#DC2626] flex items-center justify-center mb-3">
      <AlertTriangle className="h-5 w-5" />
    </div>
    <h3 className="text-sm font-semibold text-ink">Unable to load data</h3>
    <p className="mt-1 text-xs text-muted max-w-md">{message}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-xs font-medium text-white hover:bg-navy/90 transition"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Retry
      </button>
    )}
  </div>
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}> = ({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) => {
  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-navy/45 backdrop-blur-[2px] p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className={`bg-white rounded-2xl border border-borderSoft shadow-2xl w-full ${maxWidth} max-h-[82vh] flex flex-col overflow-hidden`}>
        <div className="flex items-start justify-between gap-4 border-b border-borderSoft px-5 py-3.5 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-slate-100 hover:text-ink transition"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>,
    document.body
  );
};

export const SlideOverDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, children }) => {
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[120] flex justify-end bg-navy/45 backdrop-blur-[2px]" role="dialog" aria-modal="true">
      <div className="bg-white w-full max-w-xl h-full shadow-2xl border-l border-borderSoft flex flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-borderSoft px-6 py-4 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-slate-100 hover:text-ink transition"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>,
    document.body
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: 'primary' | 'danger';
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  variant = 'primary',
  loading = false,
  onCancel,
  onConfirm,
}) => (
  <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
    <p className="text-sm text-muted leading-relaxed">{message}</p>
    <div className="mt-6 flex items-center justify-end gap-3">
      <button
        type="button"
        onClick={onCancel}
        disabled={loading}
        className="rounded-lg border border-borderSoft px-4 py-2 text-sm font-medium text-ink hover:bg-slate-50 transition"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={loading}
        className={`rounded-lg px-4 py-2 text-sm font-medium text-white transition disabled:opacity-60 ${
          variant === 'danger' ? 'bg-[#DC2626] hover:bg-red-700' : 'bg-academic hover:bg-blue-700'
        }`}
      >
        {loading ? 'Processing...' : confirmLabel}
      </button>
    </div>
  </Modal>
);
