import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { relative } from '@/lib/format';

interface NotificationRow {
  id: string;
  title: string;
  body: string | null;
  kind: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get<{ notifications: NotificationRow[]; unread: number }>('/api/notifications'),
    refetchInterval: 60_000,
  });

  const markAll = useMutation({
    mutationFn: () => api.post('/api/notifications/read-all'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markOne = useMutation({
    mutationFn: (id: string) => api.post(`/api/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const unread = data?.unread ?? 0;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative flex h-8 w-8 items-center justify-center rounded-md border border-hairline-strong bg-surface-raised text-ink-muted hover:text-ink"
        aria-label={`Notifications (${unread} unread)`}
        aria-expanded={open}
      >
        <Bell className="h-4 w-4" />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber px-1 text-[9px] font-bold text-[#1a1205]">
            {unread > 9 ? '9+' : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-30 mt-1 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-lg border border-hairline-strong bg-surface-panel shadow-2xl">
          <div className="flex items-center justify-between border-b border-hairline px-3 py-2">
            <p className="text-xs font-medium text-ink">Notifications</p>
            <button
              type="button"
              onClick={() => markAll.mutate()}
              className="flex items-center gap-1 text-[11px] text-ink-muted hover:text-ink"
            >
              <CheckCheck className="h-3 w-3" /> Mark all read
            </button>
          </div>
          <div className="max-h-[340px] overflow-y-auto scroll-thin">
            {!data?.notifications.length ? (
              <p className="px-3 py-8 text-center text-xs text-ink-muted">You are all caught up.</p>
            ) : (
              data.notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`border-b border-hairline/60 px-3 py-2.5 ${notification.read_at ? '' : 'bg-amber/5'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-ink">{notification.title}</p>
                    <span className="shrink-0 text-[10px] text-ink-faint">{relative(notification.created_at)}</span>
                  </div>
                  {notification.body ? (
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-ink-muted">{notification.body}</p>
                  ) : null}
                  <div className="mt-1.5 flex items-center gap-3">
                    {notification.link ? (
                      <Link
                        to={notification.link}
                        onClick={() => {
                          markOne.mutate(notification.id);
                          setOpen(false);
                        }}
                        className="text-[11px] text-amber hover:underline"
                      >
                        Open
                      </Link>
                    ) : null}
                    {!notification.read_at ? (
                      <button
                        type="button"
                        onClick={() => markOne.mutate(notification.id)}
                        className="text-[11px] text-ink-faint hover:text-ink-soft"
                      >
                        Mark read
                      </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-hairline px-3 py-2 text-center text-[11px] text-ink-muted hover:text-ink"
          >
            View all notifications
          </Link>
        </div>
      ) : null}
    </div>
  );
}
