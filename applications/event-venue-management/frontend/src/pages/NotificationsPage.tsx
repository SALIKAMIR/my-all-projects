import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, CheckCheck, History, Trash2 } from 'lucide-react';
import { Badge } from '../design-system/Badge';
import { Button } from '../design-system/Button';
import { Card, CardBody } from '../design-system/Card';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Tabs } from '../design-system/Tabs';
import { Pagination, TBody, TD, TH, THead, TableShell, TR } from '../design-system/Table';
import { Page } from '../components/Page';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { notificationsApi, organizationApi } from '../services/misc';
import { formatDate, relativeTime, titleCase } from '../utils/format';
import { cn } from '../utils/cn';

export default function NotificationsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('inbox');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [logPage, setLogPage] = useState(1);

  const query = useQuery({
    queryKey: ['notifications', { unreadOnly, page }],
    queryFn: () => notificationsApi.list({ unread: unreadOnly, page, pageSize: 15 }),
  });

  const logs = useQuery({
    queryKey: ['audit-logs', logPage],
    queryFn: () => organizationApi.auditLogs({ page: logPage, pageSize: 20 }),
    enabled: tab === 'activity' && can('settings.read'),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not update the notification'),
  });

  const markAll = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      toast.success('All notifications marked read');
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not mark notifications read'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => notificationsApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not remove the notification'),
  });

  return (
    <Page>
      <PageHeader
        eyebrow="Inbox"
        title="Notifications & activity"
        description="In-app alerts for bookings, tasks, invoices and team changes — plus the organization audit trail."
        actions={
          tab === 'inbox' ? (
            <Button
              variant="secondary"
              icon={<CheckCheck className="h-3.5 w-3.5" />}
              loading={markAll.isPending}
              disabled={(query.data?.unreadCount ?? 0) === 0}
              onClick={() => markAll.mutate()}
            >
              Mark all read
            </Button>
          ) : null
        }
      />

      <Tabs
        items={[
          { value: 'inbox', label: 'Notifications', count: query.data?.unreadCount },
          { value: 'activity', label: 'Activity log' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'inbox' ? (
        <>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { setUnreadOnly(false); setPage(1); }}
              className={cn('rounded-lg border px-3 py-1.5 text-[11.5px] font-medium transition-colors', !unreadOnly ? 'border-ink bg-ink text-white' : 'border-line text-muted hover:text-ink')}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => { setUnreadOnly(true); setPage(1); }}
              className={cn('rounded-lg border px-3 py-1.5 text-[11.5px] font-medium transition-colors', unreadOnly ? 'border-ink bg-ink text-white' : 'border-line text-muted hover:text-ink')}
            >
              Unread {query.data?.unreadCount ? `(${query.data.unreadCount})` : ''}
            </button>
          </div>

          {query.isLoading ? (
            <LoadingBlock rows={6} />
          ) : query.isError ? (
            <ErrorState message="Could not load notifications" onRetry={() => query.refetch()} />
          ) : (query.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              icon={unreadOnly ? <BellOff className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
              title={unreadOnly ? 'You are all caught up' : 'No notifications yet'}
              description={unreadOnly ? 'New activity will appear here.' : 'Booking requests, task assignments and finance events raise notifications here.'}
            />
          ) : (
            <Card>
              <CardBody className="divide-y divide-line p-0">
                {query.data!.items.map((notification) => (
                  <div key={notification.id} className={cn('flex items-start gap-3 px-5 py-4', !notification.readAt && 'bg-[#fbfaf7]')}>
                    <span className={cn('mt-1 h-1.5 w-1.5 shrink-0 rounded-full', notification.readAt ? 'bg-line-strong' : 'bg-ink')} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[12.5px] font-medium text-ink">{notification.title}</p>
                        <Badge tone="outline">{titleCase(notification.type)}</Badge>
                      </div>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{notification.body}</p>
                      <p className="mt-1 text-[10.5px] text-faint">{relativeTime(notification.createdAt)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {!notification.readAt ? (
                        <Button size="sm" variant="ghost" onClick={() => markRead.mutate(notification.id)} aria-label="Mark as read">
                          <CheckCheck className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                      <Button size="sm" variant="ghost" onClick={() => remove.mutate(notification.id)} aria-label="Dismiss notification">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </CardBody>
              <Pagination page={page} pageSize={15} total={query.data!.total} onPageChange={setPage} label="notifications" />
            </Card>
          )}
        </>
      ) : can('settings.read') ? (
        logs.isLoading ? (
          <LoadingBlock rows={8} />
        ) : logs.isError ? (
          <ErrorState message="Could not load the activity log" onRetry={() => logs.refetch()} />
        ) : (
          <TableShell footer={<Pagination page={logPage} pageSize={20} total={logs.data?.total ?? 0} onPageChange={setLogPage} label="entries" />}>
            <THead>
              <tr>
                <TH>Action</TH>
                <TH>Actor</TH>
                <TH>Entity</TH>
                <TH>When</TH>
              </tr>
            </THead>
            <TBody>
              {(logs.data?.items ?? []).map((entry) => (
                <TR key={entry.id}>
                  <TD>
                    <span className="font-mono text-[11.5px] text-ink">{entry.action}</span>
                    {entry.summary ? <p className="mt-0.5 max-w-[380px] truncate text-[11px] text-faint">{entry.summary}</p> : null}
                  </TD>
                  <TD className="text-[12px] text-muted">{entry.user?.name ?? 'System'}</TD>
                  <TD className="text-[12px] text-muted">{entry.entityType ? titleCase(entry.entityType) : '—'}</TD>
                  <TD className="whitespace-nowrap text-[12px] text-faint">{formatDate(entry.createdAt, 'short')}</TD>
                </TR>
              ))}
            </TBody>
          </TableShell>
        )
      ) : (
        <EmptyState icon={<History className="h-5 w-5" />} title="Activity log unavailable" description="Your role does not include access to the organization audit log." />
      )}
    </Page>
  );
}
