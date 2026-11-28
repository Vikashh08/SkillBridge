import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { apiRequest } from '../api/client';
import { DashboardLayout } from '../components/DashboardLayout';

interface NotificationRow {
  id: string;
  category: string;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = useCallback(async () => {
    const data = await apiRequest<{ notifications: NotificationRow[]; unreadCount: number }>(
      '/api/notifications',
    );
    setNotifications(data.notifications);
    setUnreadCount(data.unreadCount);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    await load();
  };

  const markAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    await load();
  };

  return (
    <DashboardLayout
      title="Notifications & Activity Alerts"
      subtitle="Stay updated on application status changes, skill reviews, role approvals, and collaborations"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="text-sm font-medium text-slate-600">
          {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
        </div>
        {unreadCount > 0 && (
          <button
            onClick={() => void markAllRead()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2767B5] hover:bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <CheckCheck className="h-4 w-4" /> Mark All Read
          </button>
        )}
      </div>

      <div className="space-y-3">
        {notifications.map((n) => (
          <div
            key={n.id}
            className={`rounded-xl border p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              n.is_read
                ? 'bg-white border-slate-200'
                : 'bg-blue-50/70 border-[#2767B5]/40'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                  n.is_read ? 'bg-slate-100 text-slate-500' : 'bg-[#2767B5] text-white'
                }`}
              >
                <Bell className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-[#12203A]">{n.title}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 capitalize">
                    {n.category}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                <div className="text-[11px] text-slate-400 mt-1">
                  {new Date(n.created_at).toLocaleString()}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {n.link && (
                <Link
                  to={n.link}
                  className="text-xs font-semibold text-[#2767B5] hover:underline"
                >
                  Open →
                </Link>
              )}
              {!n.is_read && (
                <button
                  onClick={() => void markRead(n.id)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Mark Read
                </button>
              )}
            </div>
          </div>
        ))}
        {notifications.length === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            No notifications yet.
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
