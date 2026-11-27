import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Badge } from '../design-system/Badge';
import { Button, ButtonLink } from '../design-system/Button';
import { Card, CardBody, CardHeader } from '../design-system/Card';
import { FilterSelect } from '../design-system/Filters';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Page } from '../components/Page';
import { useVenueOptions } from '../hooks/useLookups';
import { useAuth } from '../providers/AuthProvider';
import { ApiError } from '../services/api';
import { calendarApi } from '../services/calendar';
import { formatDate, formatTime, titleCase, toInputDate } from '../utils/format';
import { cn } from '../utils/cn';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type CalendarItem = {
  id: string;
  kind: 'event' | 'booking' | 'block' | 'task';
  title: string;
  start: string;
  end?: string | null;
  status?: string;
  href: string;
  meta?: string;
};

const KIND_TONE: Record<CalendarItem['kind'], string> = {
  event: 'bg-ink text-[#f7f5f1]',
  booking: 'bg-[#e3ddd2] text-[#4a463f]',
  block: 'bg-[#f1ece4] text-[#77716a] border border-line',
  task: 'bg-[#f5eee0] text-[#8a6c33]',
};

export default function CalendarPage() {
  const { can } = useAuth();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [venueId, setVenueId] = useState('');
  const [selected, setSelected] = useState<string>(toInputDate(new Date()));
  const venues = useVenueOptions();

  const gridStart = useMemo(() => {
    const start = new Date(cursor);
    start.setDate(1 - start.getDay());
    start.setHours(0, 0, 0, 0);
    return start;
  }, [cursor]);
  const gridEnd = useMemo(() => {
    const end = new Date(gridStart);
    end.setDate(gridStart.getDate() + 42);
    return end;
  }, [gridStart]);

  const query = useQuery({
    queryKey: ['calendar', gridStart.toISOString(), gridEnd.toISOString(), venueId],
    queryFn: () => calendarApi.get({ from: gridStart.toISOString(), to: gridEnd.toISOString(), venueId: venueId || undefined }),
  });

  const days = useMemo(() => Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return date;
  }), [gridStart]);

  const itemsByDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    const push = (dateKey: string, item: CalendarItem) => {
      const list = map.get(dateKey) ?? [];
      list.push(item);
      map.set(dateKey, list);
    };
    const data = query.data;
    if (!data) return map;
    for (const event of data.events) {
      push(toInputDate(event.startAt), {
        id: event.id,
        kind: 'event',
        title: event.title,
        start: event.startAt,
        end: event.endAt,
        status: event.status,
        href: `/events/${event.id}`,
        meta: event.venue?.name ?? undefined,
      });
    }
    for (const booking of data.bookings) {
      push(toInputDate(booking.startAt), {
        id: booking.id,
        kind: 'booking',
        title: booking.venue?.name ?? booking.reference,
        start: booking.startAt,
        end: booking.endAt,
        status: booking.status,
        href: '/bookings',
        meta: booking.client?.name ?? undefined,
      });
    }
    for (const block of data.blocks) {
      push(toInputDate(block.startAt), {
        id: block.id,
        kind: 'block',
        title: block.title,
        start: block.startAt,
        end: block.endAt,
        href: block.eventId ? `/events/${block.eventId}` : '/events',
        meta: titleCase(block.kind),
      });
    }
    for (const task of data.tasks) {
      if (!task.dueAt) continue;
      push(toInputDate(task.dueAt), {
        id: task.id,
        kind: 'task',
        title: task.title,
        start: task.dueAt,
        href: '/tasks',
        meta: task.assignee?.name ?? task.event?.title ?? undefined,
      });
    }
    for (const list of map.values()) list.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
    return map;
  }, [query.data]);

  const selectedItems = itemsByDay.get(selected) ?? [];
  const todayKey = toInputDate(new Date());
  const monthLabel = cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const shift = (delta: number) => setCursor((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));

  return (
    <Page>
      <PageHeader
        eyebrow="Workspace"
        title="Calendar"
        description="Events, venue reservations, run-of-show blocks and task deadlines on one timeline."
        actions={
          <>
            <Button variant="secondary" onClick={() => setSelected(todayKey)}>
              Today
            </Button>
            {can('events.write') ? (
              <ButtonLink to="/events?new=1" variant="primary" icon={<Plus className="h-3.5 w-3.5" />}>
                New event
              </ButtonLink>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button size="icon" variant="secondary" onClick={() => shift(-1)} aria-label="Previous month">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button size="icon" variant="secondary" onClick={() => shift(1)} aria-label="Next month">
            <ChevronRight className="h-4 w-4" />
          </Button>
          <h2 className="ml-2 font-display text-[22px] text-ink">{monthLabel}</h2>
        </div>
        <div className="flex items-center gap-3">
          <FilterSelect label="Venue" value={venueId} onChange={setVenueId} options={[{ value: '', label: 'All venues' }, ...(venues.data ?? [])]} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-ink" /> Event</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[#e3ddd2]" /> Venue booking</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm border border-line bg-[#f1ece4]" /> Run of show</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[#f5eee0]" /> Task deadline</span>
      </div>

      {query.isLoading ? (
        <LoadingBlock rows={8} />
      ) : query.isError ? (
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load the calendar'} onRetry={() => query.refetch()} />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
          <div className="card-surface overflow-hidden">
            <div className="grid grid-cols-7 border-b border-line bg-[#faf8f5]">
              {WEEKDAYS.map((day) => (
                <div key={day} className="px-3 py-2 text-[10px] font-medium uppercase tracking-[0.09em] text-faint">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {days.map((day) => {
                const key = toInputDate(day);
                const items = itemsByDay.get(key) ?? [];
                const isToday = key === todayKey;
                const isCurrentMonth = day.getMonth() === cursor.getMonth();
                const isSelected = key === selected;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelected(key)}
                    className={cn(
                      'min-h-[104px] border-b border-r border-line/80 p-2 text-left align-top transition-colors last:border-r-0',
                      !isCurrentMonth && 'bg-[#faf9f6]',
                      isSelected ? 'bg-[#f7f4ee] ring-1 ring-inset ring-line-strong' : 'hover:bg-[#faf8f5]',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-grid h-6 w-6 place-items-center rounded-full text-[11.5px] tabular-nums',
                        isToday ? 'bg-ink text-[#f7f5f1]' : isCurrentMonth ? 'text-ink' : 'text-faint',
                      )}
                    >
                      {day.getDate()}
                    </span>
                    <div className="mt-1 space-y-1">
                      {items.slice(0, 2).map((item) => (
                        <span
                          key={`${item.kind}-${item.id}`}
                          className={cn('block truncate rounded-[5px] px-1.5 py-0.5 text-[10px] leading-snug', KIND_TONE[item.kind])}
                        >
                          {item.kind === 'event' ? '' : `${formatTime(item.start)} `}
                          {item.title}
                        </span>
                      ))}
                      {items.length > 2 ? <span className="block px-1 text-[9.5px] text-faint">+{items.length - 2} more</span> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <Card className="h-fit">
            <CardHeader
              title={formatDate(selected, 'day')}
              subtitle={`${selectedItems.length} item${selectedItems.length === 1 ? '' : 's'} scheduled`}
              action={<CalendarDays className="h-4 w-4 text-faint" />}
            />
            <CardBody className="space-y-3">
              {selectedItems.length === 0 ? (
                <EmptyState compact icon={<CalendarDays className="h-4 w-4" />} title="Nothing scheduled" description="Pick another day or add an event." />
              ) : (
                selectedItems.map((item) => (
                  <Link key={`${item.kind}-${item.id}`} to={item.href} className="block rounded-lg border border-line px-3 py-2.5 transition-colors hover:bg-surface">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] tabular-nums text-faint">{formatTime(item.start)}{item.end ? ` – ${formatTime(item.end)}` : ''}</span>
                      <Badge tone={item.kind === 'event' ? 'ink' : 'outline'}>{titleCase(item.kind)}</Badge>
                    </div>
                    <p className="mt-1 text-[12.5px] font-medium leading-snug text-ink">{item.title}</p>
                    {item.meta ? <p className="mt-0.5 text-[11px] text-faint">{item.meta}</p> : null}
                  </Link>
                ))
              )}
            </CardBody>
          </Card>
        </div>
      )}
    </Page>
  );
}
