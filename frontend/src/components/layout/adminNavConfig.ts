import React from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  ClipboardEdit,
  ClipboardList,
  FileBarChart,
  FileSpreadsheet,
  GitBranch,
  GraduationCap,
  History,
  LayoutDashboard,
  PieChart,
  Settings,
  ShieldCheck,
  UserCheck,
  UserCircle,
  Users,
} from 'lucide-react';

export interface AdminSubmenuItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

export interface AdminNavCategory {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  directTo?: string;
  matchPrefixes?: string[];
  items?: AdminSubmenuItem[];
}

export const ADMIN_NAV_CATEGORIES: AdminNavCategory[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    directTo: '/admin/dashboard',
  },
  {
    id: 'academics',
    label: 'Academics',
    icon: GraduationCap,
    items: [
      { label: 'Batch Management', to: '/admin/batches', icon: GraduationCap },
      { label: 'Trainer Management', to: '/admin/trainers', icon: UserCheck },
      { label: 'Learner Management', to: '/admin/learners', icon: Users },
      { label: 'Batch Assignments', to: '/admin/assignments', icon: GitBranch },
    ],
  },
  {
    id: 'attendance',
    label: 'Attendance',
    icon: ClipboardCheck,
    directTo: '/admin/attendance/mark',
    matchPrefixes: ['/admin/attendance', '/admin/holidays'],
  },
  {
    id: 'leave-management',
    label: 'Leave Management',
    icon: CalendarCheck,
    items: [
      { label: 'Leave Requests', to: '/admin/leaves/requests', icon: ClipboardList },
      { label: 'Leave History', to: '/admin/leaves/history', icon: CalendarCheck },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: BarChart3,
    items: [
      { label: 'Daily Reports', to: '/admin/reports/daily', icon: FileSpreadsheet },
      { label: 'Monthly Reports', to: '/admin/reports/monthly', icon: BarChart3 },
      { label: 'Individual Reports', to: '/admin/reports/individual', icon: Award },
      { label: 'Batch-wise Reports', to: '/admin/reports/batches', icon: FileBarChart },
      { label: 'Attendance Analytics', to: '/admin/reports/analytics', icon: PieChart },
    ],
  },
  {
    id: 'system',
    label: 'System',
    icon: ShieldCheck,
    directTo: '/notifications',
    matchPrefixes: ['/notifications', '/admin/audit-logs'],
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    directTo: '/admin/settings',
  },
];

export const ADMIN_ATTENDANCE_SECONDARY_ITEMS: AdminSubmenuItem[] = [
  { label: 'Mark Attendance', to: '/admin/attendance/mark', icon: ClipboardCheck },
  { label: 'Attendance History', to: '/admin/attendance/history', icon: History },
  { label: 'Attendance Corrections', to: '/admin/attendance/corrections', icon: ClipboardEdit },
  { label: 'Holiday Management', to: '/admin/holidays', icon: CalendarDays },
];

export const TRAINER_NAV_CATEGORIES: AdminNavCategory[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    directTo: '/trainer/dashboard',
  },
  {
    id: 'teaching',
    label: 'Teaching',
    icon: GraduationCap,
    items: [
      { label: 'My Batches', to: '/trainer/batches', icon: GraduationCap },
      { label: 'My Learners', to: '/trainer/learners', icon: Users },
    ],
  },
  {
    id: 'attendance',
    label: 'Attendance',
    icon: ClipboardCheck,
    directTo: '/trainer/attendance/mark',
    matchPrefixes: ['/trainer/attendance'],
  },
  {
    id: 'leave-management',
    label: 'Leave Management',
    icon: CalendarCheck,
    items: [
      { label: 'Leave Requests', to: '/trainer/leaves/requests', icon: ClipboardList },
      { label: 'Leave History', to: '/trainer/leaves/history', icon: CalendarCheck },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: BarChart3,
    directTo: '/trainer/reports',
  },
  {
    id: 'account',
    label: 'Account',
    icon: UserCircle,
    items: [
      { label: 'Notifications', to: '/notifications', icon: Bell },
      { label: 'My Profile', to: '/profile', icon: UserCircle },
    ],
  },
];

export const TRAINER_ATTENDANCE_SECONDARY_ITEMS: AdminSubmenuItem[] = [
  { label: 'Mark Attendance', to: '/trainer/attendance/mark', icon: ClipboardCheck },
  { label: 'Attendance History', to: '/trainer/attendance/history', icon: History },
];

export const LEARNER_NAV_CATEGORIES: AdminNavCategory[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    directTo: '/learner/dashboard',
  },
  {
    id: 'attendance',
    label: 'My Attendance',
    icon: ClipboardCheck,
    items: [
      { label: 'Attendance Overview', to: '/learner/attendance', icon: ClipboardCheck },
      { label: 'Attendance Calendar', to: '/learner/calendar', icon: CalendarDays },
    ],
  },
  {
    id: 'leave-management',
    label: 'Leave',
    icon: CalendarCheck,
    items: [
      { label: 'Apply for Leave', to: '/learner/leaves/apply', icon: ClipboardList },
      { label: 'My Leave Applications', to: '/learner/leaves', icon: CalendarCheck },
    ],
  },
  {
    id: 'notifications',
    label: 'Notifications',
    icon: Bell,
    directTo: '/notifications',
  },
  {
    id: 'profile',
    label: 'My Profile',
    icon: UserCircle,
    directTo: '/profile',
  },
];

export function isCategoryActive(category: AdminNavCategory, pathname: string): boolean {
  if (category.matchPrefixes?.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return true;
  }
  if (category.directTo) {
    return pathname === category.directTo;
  }
  return Boolean(
    category.items?.some((item) => pathname === item.to || pathname.startsWith(`${item.to}/`))
  );
}
