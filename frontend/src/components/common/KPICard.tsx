import React from 'react';
import { LucideIcon } from 'lucide-react';

interface KPICardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  tone?: 'navy' | 'blue' | 'indigo' | 'teal' | 'green' | 'red' | 'amber' | 'orange';
  subtext?: string;
  onClick?: () => void;
}

const TONE_MAP = {
  navy: { bg: 'bg-slate-100', icon: 'text-navy' },
  blue: { bg: 'bg-blue-50', icon: 'text-academic' },
  indigo: { bg: 'bg-indigo-50', icon: 'text-indigoAccent' },
  teal: { bg: 'bg-teal-50', icon: 'text-tealAccent' },
  green: { bg: 'bg-emerald-50', icon: 'text-[#16A34A]' },
  red: { bg: 'bg-red-50', icon: 'text-[#DC2626]' },
  amber: { bg: 'bg-amber-50', icon: 'text-[#D97706]' },
  orange: { bg: 'bg-orange-50', icon: 'text-[#EA580C]' },
};

export const KPICard: React.FC<KPICardProps> = ({
  label,
  value,
  icon: Icon,
  tone = 'blue',
  subtext,
  onClick,
}) => {
  const t = TONE_MAP[tone];
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`card-surface p-4 text-left w-full transition-all duration-200 ${
        onClick ? 'hover:border-[#1D2B7B]/40 hover:shadow-md cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1D2B7B]/25' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted leading-snug">{label}</p>
          <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums tracking-tight">{value}</p>
          {subtext && <p className="mt-1 text-xs text-muted truncate">{subtext}</p>}
        </div>
        <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${t.bg}`}>
          <Icon className={`h-5 w-5 ${t.icon}`} />
        </div>
      </div>
    </Wrapper>
  );
};
