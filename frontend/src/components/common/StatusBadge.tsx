import React from 'react';
import {
  Ban,
  CalendarOff,
  CheckCircle2,
  Clock,
  HelpCircle,
  Plane,
  XCircle,
} from 'lucide-react';

interface StatusConfig {
  label: string;
  bg: string;
  text: string;
  border: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const STATUS_MAP: Record<string, StatusConfig> = {
  present: {
    label: 'Present',
    bg: 'bg-[#DCFCE7]',
    text: 'text-[#15803D]',
    border: 'border-[#BBF7D0]',
    Icon: CheckCircle2,
  },
  absent: {
    label: 'Absent',
    bg: 'bg-[#FEE2E2]',
    text: 'text-[#B91C1C]',
    border: 'border-[#FECACA]',
    Icon: XCircle,
  },
  late: {
    label: 'Late',
    bg: 'bg-[#FEF3C7]',
    text: 'text-[#B45309]',
    border: 'border-[#FDE68A]',
    Icon: Clock,
  },
  on_leave: {
    label: 'Approved Leave',
    bg: 'bg-[#DBEAFE]',
    text: 'text-[#1D4ED8]',
    border: 'border-[#BFDBFE]',
    Icon: Plane,
  },
  approved: {
    label: 'Approved',
    bg: 'bg-[#DBEAFE]',
    text: 'text-[#1D4ED8]',
    border: 'border-[#BFDBFE]',
    Icon: CheckCircle2,
  },
  pending: {
    label: 'Pending',
    bg: 'bg-[#FFEDD5]',
    text: 'text-[#C2410C]',
    border: 'border-[#FED7AA]',
    Icon: Clock,
  },
  pending_leave: {
    label: 'Pending Leave',
    bg: 'bg-[#FFEDD5]',
    text: 'text-[#C2410C]',
    border: 'border-[#FED7AA]',
    Icon: Clock,
  },
  holiday: {
    label: 'Holiday',
    bg: 'bg-[#F1F5F9]',
    text: 'text-[#475569]',
    border: 'border-[#CBD5E1]',
    Icon: CalendarOff,
  },
  non_working: {
    label: 'Non-Working',
    bg: 'bg-[#F1F5F9]',
    text: 'text-[#475569]',
    border: 'border-[#CBD5E1]',
    Icon: CalendarOff,
  },
  rejected: {
    label: 'Rejected',
    bg: 'bg-[#FEE2E2]',
    text: 'text-[#B91C1C]',
    border: 'border-[#FECACA]',
    Icon: XCircle,
  },
  cancelled: {
    label: 'Cancelled',
    bg: 'bg-[#F1F5F9]',
    text: 'text-[#475569]',
    border: 'border-[#CBD5E1]',
    Icon: Ban,
  },
  active: {
    label: 'Active',
    bg: 'bg-[#DCFCE7]',
    text: 'text-[#15803D]',
    border: 'border-[#BBF7D0]',
    Icon: CheckCircle2,
  },
  inactive: {
    label: 'Inactive',
    bg: 'bg-[#F1F5F9]',
    text: 'text-[#475569]',
    border: 'border-[#CBD5E1]',
    Icon: Ban,
  },
  completed: {
    label: 'Completed',
    bg: 'bg-[#DBEAFE]',
    text: 'text-[#1D4ED8]',
    border: 'border-[#BFDBFE]',
    Icon: CheckCircle2,
  },
  unmarked: {
    label: 'Unmarked',
    bg: 'bg-[#F8FAFC]',
    text: 'text-[#64748B]',
    border: 'border-[#E2E8F0]',
    Icon: HelpCircle,
  },
};

export const StatusBadge: React.FC<{ status?: string | null; customLabel?: string }> = ({
  status,
  customLabel,
}) => {
  const key = (status || 'unmarked').toLowerCase();
  const cfg = STATUS_MAP[key] || {
    label: key.replace(/_/g, ' '),
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-200',
    Icon: HelpCircle,
  };
  const { Icon } = cfg;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${cfg.bg} ${cfg.text} ${cfg.border}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{customLabel || cfg.label}</span>
    </span>
  );
};
