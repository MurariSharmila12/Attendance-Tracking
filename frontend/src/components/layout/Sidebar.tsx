import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  Calendar,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardEdit,
  ClipboardList,
  FileBarChart,
  FileSpreadsheet,
  GitBranch,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Settings,
  UserCheck,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { AdminSidebar } from './AdminSidebar';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

function getNavGroups(role: UserRole): NavGroup[] {
  if (role === 'admin') {
    return [
      {
        title: 'OVERVIEW',
        items: [{ label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard }],
      },
      {
        title: 'ACADEMIC MANAGEMENT',
        items: [
          { label: 'Batch Management', to: '/admin/batches', icon: GraduationCap },
          { label: 'Trainer Management', to: '/admin/trainers', icon: UserCheck },
          { label: 'Learner Management', to: '/admin/learners', icon: Users },
          { label: 'Batch Assignments', to: '/admin/assignments', icon: GitBranch },
        ],
      },
      {
        title: 'ATTENDANCE',
        items: [
          { label: 'Attendance Management', to: '/admin/attendance/mark', icon: ClipboardCheck },
          { label: 'Attendance History', to: '/admin/attendance/history', icon: History },
          { label: 'Attendance Corrections', to: '/admin/attendance/corrections', icon: ClipboardEdit },
          { label: 'Holiday Management', to: '/admin/holidays', icon: CalendarDays },
        ],
      },
      {
        title: 'LEAVE MANAGEMENT',
        items: [
          { label: 'Leave Requests', to: '/admin/leaves/requests', icon: ClipboardList },
          { label: 'Leave History', to: '/admin/leaves/history', icon: CalendarCheck },
        ],
      },
      {
        title: 'REPORTS AND ANALYTICS',
        items: [
          { label: 'Daily Reports', to: '/admin/reports/daily', icon: FileSpreadsheet },
          { label: 'Monthly Reports', to: '/admin/reports/monthly', icon: BarChart3 },
          { label: 'Individual Reports', to: '/admin/reports/individual', icon: Award },
          { label: 'Batch-wise Reports', to: '/admin/reports/batches', icon: FileBarChart },
        ],
      },
      {
        title: 'SYSTEM',
        items: [
          { label: 'Notifications', to: '/notifications', icon: Bell },
          { label: 'Audit Logs', to: '/admin/audit-logs', icon: Activity },
          { label: 'Settings', to: '/admin/settings', icon: Settings },
          { label: 'My Profile', to: '/profile', icon: UserCircle },
        ],
      },
    ];
  }

  if (role === 'trainer') {
    return [
      {
        title: 'TEACHING',
        items: [
          { label: 'Dashboard', to: '/trainer/dashboard', icon: LayoutDashboard },
          { label: 'My Batches', to: '/trainer/batches', icon: GraduationCap },
          { label: 'My Learners', to: '/trainer/learners', icon: Users },
        ],
      },
      {
        title: 'ATTENDANCE & LEAVE',
        items: [
          { label: 'Mark Attendance', to: '/trainer/attendance/mark', icon: ClipboardCheck },
          { label: 'Attendance History', to: '/trainer/attendance/history', icon: History },
          { label: 'Leave Requests', to: '/trainer/leaves/requests', icon: ClipboardList },
          { label: 'Leave History', to: '/trainer/leaves/history', icon: CalendarCheck },
        ],
      },
      {
        title: 'ANALYTICS & ACCOUNT',
        items: [
          { label: 'Reports', to: '/trainer/reports', icon: FileBarChart },
          { label: 'Notifications', to: '/notifications', icon: Bell },
          { label: 'My Profile', to: '/profile', icon: UserCircle },
        ],
      },
    ];
  }

  return [
    {
      title: 'ACADEMICS',
      items: [
        { label: 'Dashboard', to: '/learner/dashboard', icon: LayoutDashboard },
        { label: 'My Attendance', to: '/learner/attendance', icon: ClipboardCheck },
        { label: 'Attendance Calendar', to: '/learner/calendar', icon: Calendar },
      ],
    },
    {
      title: 'LEAVE & ACCOUNT',
      items: [
        { label: 'Apply for Leave', to: '/learner/leaves/apply', icon: ClipboardList },
        { label: 'My Leave Applications', to: '/learner/leaves', icon: CalendarCheck },
        { label: 'Notifications', to: '/notifications', icon: Bell },
        { label: 'My Profile', to: '/profile', icon: UserCircle },
      ],
    },
  ];
}

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const { user, logout } = useAuth();
  const location = useLocation();

  if (user?.role === 'admin' || user?.role === 'trainer' || user?.role === 'learner') {
    return (
      <AdminSidebar
        role={user.role}
        collapsed={collapsed}
        onToggleCollapse={onToggleCollapse}
        mobileOpen={mobileOpen}
        onCloseMobile={onCloseMobile}
      />
    );
  }

  const groups = getNavGroups(user?.role || 'learner');
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    if (user?.role === 'admin') {
      for (const grp of groups) {
        const hasActive = grp.items.some((item) => location.pathname === item.to);
        if ((grp.title === 'REPORTS AND ANALYTICS' || grp.title === 'SYSTEM') && !hasActive) {
          initial[grp.title] = true;
        }
      }
    }
    return initial;
  });

  const toggleGroup = (title: string) => {
    setClosedGroups((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  const renderContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-navy text-white select-none">
      <div className="flex items-center justify-between px-4 h-16 border-b border-white/10 shrink-0">
        <BrandLogo compact={!isMobile && collapsed} />
        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-blue-200 hover:bg-white/10 hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:inline-flex rounded-lg p-1.5 text-blue-200 hover:bg-white/10 hover:text-white transition"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2 scrollbar-thin">
        {groups.map((grp) => {
          const isGroupClosed = !collapsed && closedGroups[grp.title];
          return (
            <div key={grp.title}>
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => toggleGroup(grp.title)}
                  className="w-full flex items-center justify-between px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-blue-200/75 hover:text-white uppercase"
                >
                  <span>{grp.title}</span>
                  <ChevronDown
                    className={`h-3 w-3 transition-transform ${isGroupClosed ? '-rotate-90' : ''}`}
                  />
                </button>
              )}
              {!isGroupClosed && (
                <ul className="mt-0.5 space-y-0.5">
                  {grp.items.map((item) => {
                    const Icon = item.icon;
                    const active = location.pathname === item.to;
                    return (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          onClick={() => isMobile && onCloseMobile()}
                          title={collapsed ? item.label : undefined}
                          className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition-colors duration-150 ${
                            active
                              ? 'bg-academic text-white shadow-sm'
                              : 'text-blue-100/85 hover:bg-white/10 hover:text-white'
                          } ${collapsed && !isMobile ? 'justify-center' : ''}`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3 shrink-0">
        {(!collapsed || isMobile) && user && (
          <div className="mb-2 rounded-lg bg-white/5 px-3 py-2">
            <p className="text-xs font-semibold text-white truncate">{user.full_name}</p>
            <p className="text-[11px] text-blue-200/80 truncate">{user.role_display_name}</p>
          </div>
        )}
        <button
          type="button"
          onClick={logout}
          className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-blue-100 hover:bg-red-500/20 hover:text-red-200 transition ${
            collapsed && !isMobile ? 'justify-center' : ''
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 z-30 transition-all duration-200 border-r border-navy/20 ${
          collapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        {renderContent(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-navy/50" onClick={onCloseMobile} />
          <aside className="relative w-64 max-w-[80vw] h-full z-10 shadow-2xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
