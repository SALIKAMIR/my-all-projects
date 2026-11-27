import type { ReactNode } from 'react';
import { cn } from '../utils/cn';
import type { BookingStatus, EventStatus, InvoiceStatus, Priority, TaskStatus } from '../types';
import { titleCase } from '../utils/format';

export type BadgeTone = 'neutral' | 'ink' | 'positive' | 'caution' | 'critical' | 'outline';

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-subtle text-[#514c44] border-transparent',
  ink: 'bg-ink text-[#f7f5f1] border-transparent',
  positive: 'bg-[#eaf0ea] text-[#4c6a53] border-transparent',
  caution: 'bg-[#f5eee0] text-[#8a6c33] border-transparent',
  critical: 'bg-[#f6e8e5] text-[#93483d] border-transparent',
  outline: 'bg-transparent text-muted border-line-strong',
};

export function Badge({
  children,
  tone = 'neutral',
  dot,
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-[3px] text-[11px] font-medium leading-none',
        tones[tone],
        className,
      )}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" /> : null}
      {children}
    </span>
  );
}

const eventTone: Record<EventStatus, BadgeTone> = {
  INQUIRY: 'outline',
  PLANNING: 'neutral',
  QUOTATION_SENT: 'caution',
  CONFIRMED: 'ink',
  IN_PREPARATION: 'caution',
  IN_PROGRESS: 'positive',
  COMPLETED: 'positive',
  CANCELLED: 'critical',
};

const bookingTone: Record<BookingStatus, BadgeTone> = {
  INQUIRY: 'outline',
  TENTATIVE: 'neutral',
  PENDING_APPROVAL: 'caution',
  CONFIRMED: 'ink',
  COMPLETED: 'positive',
  CANCELLED: 'critical',
};

const taskTone: Record<TaskStatus, BadgeTone> = {
  TODO: 'outline',
  IN_PROGRESS: 'neutral',
  REVIEW: 'caution',
  COMPLETED: 'positive',
};

const priorityTone: Record<Priority, BadgeTone> = {
  LOW: 'outline',
  MEDIUM: 'neutral',
  HIGH: 'caution',
  CRITICAL: 'critical',
};

const invoiceTone: Record<InvoiceStatus, BadgeTone> = {
  DRAFT: 'outline',
  SENT: 'neutral',
  PARTIAL: 'caution',
  PAID: 'positive',
  OVERDUE: 'critical',
  VOID: 'critical',
};

const venueTone: Record<string, BadgeTone> = {
  ACTIVE: 'positive',
  INACTIVE: 'outline',
  MAINTENANCE: 'caution',
  ARCHIVED: 'critical',
};

const genericTone: Record<string, BadgeTone> = {
  ACTIVE: 'positive',
  INACTIVE: 'outline',
  BLACKLISTED: 'critical',
  INVITED: 'caution',
  SUSPENDED: 'critical',
};

export function EventStatusBadge({ status }: { status: EventStatus }) {
  return <Badge tone={eventTone[status] ?? 'neutral'} dot>{titleCase(status)}</Badge>;
}

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return <Badge tone={bookingTone[status] ?? 'neutral'} dot>{titleCase(status)}</Badge>;
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return <Badge tone={taskTone[status] ?? 'neutral'} dot>{titleCase(status)}</Badge>;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge tone={priorityTone[priority] ?? 'neutral'}>{titleCase(priority)}</Badge>;
}

export function InvoiceStatusBadge({ status }: { status: string }) {
  return <Badge tone={invoiceTone[status as InvoiceStatus] ?? 'neutral'} dot>{titleCase(status)}</Badge>;
}

export function VenueStatusBadge({ status }: { status: string }) {
  return <Badge tone={venueTone[status] ?? 'neutral'} dot>{titleCase(status)}</Badge>;
}

export function GenericStatusBadge({ status }: { status: string }) {
  return <Badge tone={genericTone[status] ?? 'neutral'} dot>{titleCase(status)}</Badge>;
}
