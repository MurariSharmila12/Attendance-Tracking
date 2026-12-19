import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  ADMIN_ATTENDANCE_SECONDARY_ITEMS,
  TRAINER_ATTENDANCE_SECONDARY_ITEMS,
} from '../layout/adminNavConfig';

interface AttendanceSectionLayoutProps {
  roleScope?: 'admin' | 'trainer';
  children: React.ReactNode;
}

export const AttendanceSectionLayout: React.FC<AttendanceSectionLayoutProps> = ({
  roleScope = 'admin',
  children,
}) => {
  const items =
    roleScope === 'trainer'
      ? TRAINER_ATTENDANCE_SECONDARY_ITEMS
      : ADMIN_ATTENDANCE_SECONDARY_ITEMS;

  return (
    <div className="space-y-5">
      <nav
        aria-label="Attendance secondary navigation"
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
