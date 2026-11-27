import { Bell, Check, Clock, ExternalLink } from 'lucide-react'
import { Link } from 'react-router'

import { Badge, Button, Card, EmptyState, PageHeader, Skeleton, useToast } from '../components/ui'
import { api, useApiMutation, useNotifications } from '../lib/api'
import { relativeTime } from '../lib/format'

export function NotificationsPage() {
  const { data, isLoading } = useNotifications()
  const toast = useToast()
  const items = data?.items ?? []

  const markAllRead = useApiMutation(() => api('/system/notifications/read-all', { method: 'POST' }), ['notifications'], {
    onSuccess: () => toast('All notifications marked as read', 'success'),
  })

  return (
    <div className="mx-auto max-w-[1000px] p-6 lg:p-8 space-y-6">
      <PageHeader
        title="Notifications"
        subtitle="Real-time alerts, lead assignments, deal closures, and system task events."
        actions={
          items.length > 0 && (
            <Button variant="secondary" loading={markAllRead.isPending} onClick={() => markAllRead.mutate(undefined)}>
              <Check className="size-4" />
              Mark All as Read
            </Button>
          )
        }
      />

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={<Bell />} title="All caught up" description="You have no notifications or pending pipeline alerts." />
        ) : (
          <div className="divide-y divide-[#EAECF0] dark:divide-[#1F2937]">
            {items.map((n) => (
              <div
                key={n.id}
                className="flex items-start justify-between gap-4 p-4 hover:bg-[#F8FAFC] dark:hover:bg-[#1F2937]/50"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#101828] dark:text-white">{n.title}</span>
                    {!n.read_at && <Badge tone="accent">New</Badge>}
                  </div>
                  <p className="text-[13px] text-[#667085] dark:text-[#94A3B8]">{n.body}</p>
                  <div className="flex items-center gap-1 text-[11.5px] text-[#98A2B3]">
                    <Clock className="size-3" />
                    {relativeTime(n.created_at)}
                  </div>
                </div>

                {n.link && (
                  <Link
                    to={n.link}
                    className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#2563EB] hover:underline"
                  >
                    View <ExternalLink className="size-3.5" />
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
