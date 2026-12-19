import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { SystemSectionLayout } from '../../components/layout/SystemSectionLayout';
import { CardSkeleton, EmptyState, ErrorState } from '../../components/common/Feedback';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/common/ToastProvider';
import { api, extractErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/date';

interface NotifRow {
  id: number;
  title: string;
  message: string;
  event_type: string;
  action_url?: string | null;
  is_read: boolean;
  created_at: string;
}

export const NotificationsPage: React.FC = () => {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { showToast } = useToast();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['notifications-page', unreadOnly, page],
    queryFn: async () => {
      const res = await api.get<{
        items: NotifRow[];
        unread_count: number;
        total: number;
      }>(`/notifications?unread_only=${unreadOnly}&page=${page}&page_size=20`);
      return res.data;
    },
  });

  const handleMarkAll = async () => {
    try {
      await api.post('/notifications/mark-all-read');
      qc.invalidateQueries({ queryKey: ['notifications-page'] });
      qc.invalidateQueries({ queryKey: ['notifications-bell'] });
      showToast('All notifications marked as read.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleOpen = async (n: NotifRow) => {
    if (!n.is_read) {
      await api.patch(`/notifications/${n.id}/read`);
      qc.invalidateQueries({ queryKey: ['notifications-page'] });
      qc.invalidateQueries({ queryKey: ['notifications-bell'] });
    }
    if (n.action_url) navigate(n.action_url);
  };

  const content = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-borderSoft bg-white p-1">
          <button
            type="button"
            onClick={() => {
              setUnreadOnly(false);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              !unreadOnly ? 'bg-navy text-white' : 'text-muted hover:text-ink'
            }`}
          >
            All ({data?.total ?? 0})
          </button>
          <button
            type="button"
            onClick={() => {
              setUnreadOnly(true);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              unreadOnly ? 'bg-navy text-white' : 'text-muted hover:text-ink'
            }`}
          >
            Unread ({data?.unread_count ?? 0})
          </button>
        </div>

        <button
          type="button"
          onClick={handleMarkAll}
          disabled={!data?.unread_count}
          className="inline-flex items-center gap-2 rounded-xl border border-borderSoft bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 disabled:opacity-50"
        >
          <CheckCheck className="h-4 w-4 text-academic" />
          Mark all as read
        </button>
      </div>

      {isLoading ? (
        <CardSkeleton rows={5} />
      ) : isError ? (
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      ) : !data?.items?.length ? (
        <div className="card-surface">
          <EmptyState
            title="No notifications to show"
            description="Notifications for attendance submissions, leave approvals, and batch updates will appear here."
          />
        </div>
      ) : (
        <div className="card-surface divide-y divide-borderSoft overflow-hidden">
          {data.items.map((n) => (
            <div
              key={n.id}
              className={`flex items-start justify-between gap-4 p-4 sm:p-5 ${
                !n.is_read ? 'bg-lightBlueBg/35' : 'bg-white'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                    !n.is_read ? 'bg-academic text-white' : 'bg-slate-100 text-muted'
                  }`}
                >
                  <Bell className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-ink">{n.title}</h3>
                    {!n.is_read && (
                      <span className="rounded-full bg-academic/10 px-2 py-0.5 text-[10px] font-semibold text-academic">
                        New
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted mt-0.5">{n.message}</p>
                  <p className="text-xs text-muted/80 mt-1.5">{formatDateTime(n.created_at)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleOpen(n)}
                className="inline-flex items-center gap-1 rounded-lg border border-borderSoft px-3 py-1.5 text-xs font-medium text-ink hover:bg-slate-50 shrink-0"
              >
                {n.action_url ? (
                  <>
                    Open <ExternalLink className="h-3.5 w-3.5" />
                  </>
                ) : (
                  'Mark read'
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );

  return (
    <AppShell title="Notifications" breadcrumbs={[{ label: 'System' }, { label: 'Notifications' }]}>
      {user?.role === 'admin' ? <SystemSectionLayout>{content}</SystemSectionLayout> : content}
    </AppShell>
  );
};
