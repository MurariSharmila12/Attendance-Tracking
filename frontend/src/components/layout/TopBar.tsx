import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  ChevronDown,
  KeyRound,
  LogOut,
  Menu,
  UserCircle,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime } from '../../utils/date';

interface TopBarProps {
  title: string;
  breadcrumbs: Array<{ label: string; to?: string }>;
  onOpenMobileMenu: () => void;
}

interface NotificationItem {
  id: number;
  title: string;
  message: string;
  is_read: boolean;
  action_url?: string | null;
  created_at: string;
}

export const TopBar: React.FC<TopBarProps> = ({ title, breadcrumbs, onOpenMobileMenu }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications-bell'],
    queryFn: async () => {
      const res = await api.get<{ items: NotificationItem[]; unread_count: number }>(
        '/notifications?page=1&page_size=6'
      );
      return res.data;
    },
    refetchInterval: 30000,
    enabled: Boolean(user),
  });

  const handleMarkRead = async (n: NotificationItem) => {
    if (!n.is_read) {
      await api.patch(`/notifications/${n.id}/read`);
      qc.invalidateQueries({ queryKey: ['notifications-bell'] });
      qc.invalidateQueries({ queryKey: ['notifications-page'] });
    }
    setNotifOpen(false);
    if (n.action_url) navigate(n.action_url);
  };

  const displayName = user?.role === 'admin' ? 'Administrator' : (user?.full_name || 'User');
  const initials =
    user?.role === 'admin'
      ? 'AD'
      : displayName
          .split(' ')
          .map((p) => p[0])
          .slice(0, 2)
          .join('')
          .toUpperCase();

  return (
    <header className="sticky top-0 z-20 h-16 bg-white border-b border-borderSoft px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden rounded-lg p-2 text-ink hover:bg-slate-100"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-[19px] sm:text-[22px] font-bold text-navy tracking-tight truncate leading-tight">{title}</h1>
          <nav className="hidden sm:flex items-center gap-1.5 text-xs text-muted truncate" aria-label="Breadcrumb">
            {breadcrumbs.map((bc, idx) => (
              <React.Fragment key={bc.label}>
                {idx > 0 && <span>/</span>}
                {bc.to ? (
                  <Link to={bc.to} className="hover:text-academic transition-colors">
                    {bc.label}
                  </Link>
                ) : (
                  <span className="text-ink/80 font-medium">{bc.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {user?.is_demo && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900">
            <span>DEMO MODE</span>
            <button
              type="button"
              onClick={logout}
              className="rounded-md bg-amber-200/80 hover:bg-amber-300 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950 transition"
            >
              Exit
            </button>
          </div>
        )}

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((o) => !o);
              setProfileOpen(false);
            }}
            className="relative rounded-lg p-2 text-muted hover:bg-slate-100 hover:text-ink transition"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5" />
            {(notifData?.unread_count || 0) > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {notifData!.unread_count > 99 ? '99+' : notifData!.unread_count}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-borderSoft bg-white shadow-xl z-40 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-borderSoft bg-slate-50">
                <span className="text-sm font-semibold text-ink">Notifications</span>
                <Link
                  to="/notifications"
                  onClick={() => setNotifOpen(false)}
                  className="text-xs font-medium text-academic hover:underline"
                >
                  View all
                </Link>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-borderSoft">
                {!notifData?.items?.length ? (
                  <div className="py-8 text-center text-xs text-muted">No notifications yet</div>
                ) : (
                  notifData.items.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleMarkRead(n)}
                      className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition ${
                        !n.is_read ? 'bg-lightBlueBg/40' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-ink">{n.title}</p>
                        {!n.is_read && <span className="h-2 w-2 rounded-full bg-academic shrink-0 mt-1" />}
                      </div>
                      <p className="text-xs text-muted mt-0.5 line-clamp-2">{n.message}</p>
                      <p className="text-[11px] text-muted/80 mt-1">{formatDateTime(n.created_at)}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((o) => !o);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2 rounded-xl border border-borderSoft px-2.5 py-1.5 hover:bg-slate-50 transition"
          >
            <div className="h-7 w-7 rounded-lg bg-navy text-white text-xs font-semibold flex items-center justify-center">
              {initials}
            </div>
            <div className="hidden sm:block text-left leading-tight">
              <p className="text-xs font-semibold text-ink max-w-[120px] truncate">{displayName}</p>
              <p className="text-[10px] font-medium text-academic uppercase tracking-wide">
                {user?.role_display_name}
              </p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-muted" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-52 rounded-xl border border-borderSoft bg-white shadow-xl py-1.5 z-40">
              <Link
                to="/profile"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink hover:bg-slate-50"
              >
                <UserCircle className="h-4 w-4 text-muted" />
                My Profile
              </Link>
              <Link
                to="/change-password"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink hover:bg-slate-50"
              >
                <KeyRound className="h-4 w-4 text-muted" />
                Change Password
              </Link>
              <div className="my-1 border-t border-borderSoft" />
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  logout();
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-[#DC2626] hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
