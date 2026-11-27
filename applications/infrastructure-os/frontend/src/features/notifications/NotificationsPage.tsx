import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '@/lib/api';
import { dateTime, relative } from '@/lib/format';
import { Badge, Button, EmptyState, PageHeader, Spinner } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';

interface Notification {
  id: string;
  title: string;
  body: string | null;
  kind: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data, isLoading, error } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get<{ notifications: Notification[]; unread?: number }>('/api/notifications'),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => api.post(`/api/notifications/${id}/read`, {}),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    onError: (err) => toast.error('Could not mark as read', errorMessage(err)),
  });

  const markAll = useMutation({
    mutationFn: () => api.post('/api/notifications/read-all', {}),
    onSuccess: () => {
      toast.success('All notifications marked read');
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => toast.error('Could not update notifications', errorMessage(err)),
  });

  const notifications = data?.notifications ?? [];
  const unread = notifications.filter((item) => !item.read_at).length;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Workspace"
        title="Notifications"
        description="Server-side notification feed for approvals, assignments and warnings."
        actions={
          <Button variant="secondary" onClick={() => markAll.mutate()} loading={markAll.isPending} disabled={!unread}>
            Mark all read
          </Button>
        }
      />

      {isLoading ? (
        <Spinner label="Loading notifications" />
      ) : error ? (
        <EmptyState title="Notifications unavailable" description={errorMessage(error)} />
      ) : !notifications.length ? (
        <EmptyState title="No notifications" description="Assignments, approvals and system alerts appear here." />
      ) : (
        <div className="panel divide-y divide-hairline/70">
          {notifications.map((notification) => (
            <div key={notification.id} className={`flex items-start gap-3 px-3 py-2.5 ${notification.read_at ? 'opacity-65' : ''}`}>
              <Badge tone={notification.kind === 'warning' ? 'danger' : notification.kind === 'success' ? 'positive' : 'info'}>
                {notification.kind}
              </Badge>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-ink-soft">{notification.title}</p>
                {notification.body ? <p className="text-[11px] text-ink-muted">{notification.body}</p> : null}
                <p className="text-[10px] text-ink-faint">{dateTime(notification.created_at)} · {relative(notification.created_at)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {notification.link ? (
                  <Link to={notification.link} className="text-[11px] text-amber hover:underline">Open</Link>
                ) : null}
                {!notification.read_at ? (
                  <button
                    type="button"
                    onClick={() => markRead.mutate(notification.id)}
                    className="text-[11px] text-ink-muted hover:text-ink"
                  >
                    Mark read
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
