import React from 'react';
import { NavLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Activity, Bell } from 'lucide-react';
import { api } from '../../services/api';

interface SystemSectionLayoutProps {
  children: React.ReactNode;
}

export const SystemSectionLayout: React.FC<SystemSectionLayoutProps> = ({ children }) => {
  const { data: notifMeta } = useQuery({
    queryKey: ['notifications-bell'],
    queryFn: async () =>
      (await api.get<{ unread_count: number }>('/notifications?page=1&page_size=1')).data,
    staleTime: 15000,
  });

  const unread = notifMeta?.unread_count ?? 0;

  const items = [
    {
      to: '/notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unread > 0 ? unread : null,
    },
    {
      to: '/admin/audit-logs',
      label: 'Audit Logs',
      icon: Activity,
      badge: null,
    },
  ];

  return (
    <div className="space-y-5">
      <nav
        aria-label="System secondary navigation"
        className="card-surface p-1.5 flex items-center gap-1.5 overflow-x-auto no-print"
      >
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `group relative inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-[13px] font-medium whitespace-nowrap transition-all duration-200 ${
                  isActive
                    ? 'bg-gradient-to-r from-[#1D2B7B] to-[#2563EB] text-white font-semibold shadow-sm'
                    : 'text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1D2B7B]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-lg transition-colors ${
                      isActive
                        ? 'bg-white/15 text-white'
                        : 'bg-slate-100 text-[#64748B] group-hover:bg-white group-hover:text-[#2563EB]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                  </span>
                  <span>{item.label}</span>
                  {item.badge !== null && (
                    <span
                      className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold tabular-nums ${
                        isActive ? 'bg-[#13B5B1] text-white' : 'bg-[#13B5B1]/15 text-[#0F9A96]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="w-full space-y-6">{children}</div>
    </div>
  );
};
