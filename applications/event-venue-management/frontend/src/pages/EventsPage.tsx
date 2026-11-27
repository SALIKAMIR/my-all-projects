import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarPlus, ChevronRight, Copy, Plus } from 'lucide-react';
import { EventStatusBadge, PriorityBadge } from '../design-system/Badge';
import { Button, ButtonLink } from '../design-system/Button';
import { FilterBar, FilterSelect, ResetFiltersButton, SearchInput } from '../design-system/Filters';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Pagination, RowActions, TBody, TD, TH, THead, TableShell, TR } from '../design-system/Table';
import { Page } from '../components/Page';
import { EventFormModal } from '../components/EventFormModal';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { eventsApi } from '../services/events';
import { formatDate, formatRange, money, number } from '../utils/format';

const STATUSES = [
  { value: 'INQUIRY', label: 'Inquiry' },
  { value: 'PLANNING', label: 'Planning' },
  { value: 'QUOTATION_SENT', label: 'Quotation sent' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'IN_PREPARATION', label: 'In preparation' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export default function EventsPage() {
  const { can, organization } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const debounced = useDebounce(search, 300);
  const currency = organization?.currency ?? 'USD';

  const query = useQuery({
    queryKey: ['events', { q: debounced, status, priority, page }],
    queryFn: () => eventsApi.list({ q: debounced, status: status || undefined, priority: priority || undefined, page, pageSize: 12 }),
  });

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setFormOpen(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => setPage(1), [debounced, status, priority]);

  const duplicate = async (id: string) => {
    try {
      await eventsApi.duplicate(id);
      toast.success('Event duplicated for next week');
      query.refetch();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Could not duplicate the event');
    }
  };

  const hasFilters = Boolean(search || status || priority);

  return (
    <Page>
      <PageHeader
        eyebrow="Manage"
        title="Events"
        description="Every production in the pipeline — from first inquiry to post-event close-out."
        actions={
          can('events.write') ? (
            <Button variant="primary" onClick={() => setFormOpen(true)} icon={<Plus className="h-3.5 w-3.5" />}>
              New event
            </Button>
          ) : null
        }
      />

      <FilterBar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search by title or code…" ariaLabel="Search events" />
        <FilterSelect
          label="Stage"
          value={status}
          onChange={setStatus}
          options={[{ value: '', label: 'All stages' }, ...STATUSES]}
        />
        <FilterSelect
          label="Priority"
          value={priority}
          onChange={setPriority}
          options={[
            { value: '', label: 'All priorities' },
            { value: 'LOW', label: 'Low' },
            { value: 'MEDIUM', label: 'Medium' },
            { value: 'HIGH', label: 'High' },
            { value: 'CRITICAL', label: 'Critical' },
          ]}
        />
        <ResetFiltersButton show={hasFilters} onClick={() => { setSearch(''); setStatus(''); setPriority(''); }} />
      </FilterBar>

      {query.isLoading ? (
        <LoadingBlock rows={7} />
      ) : query.isError ? (
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load events'} onRetry={() => query.refetch()} />
      ) : query.data && query.data.items.length > 0 ? (
        <TableShell
          footer={
            <Pagination page={page} pageSize={12} total={query.data.total} onPageChange={setPage} label="events" />
          }
        >
          <THead>
            <tr>
              <TH>Event</TH>
              <TH>Dates</TH>
              <TH>Client</TH>
              <TH>Venue</TH>
              <TH>Guests</TH>
              <TH>Budget</TH>
              <TH>Stage</TH>
              <TH className="text-right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {query.data.items.map((event) => (
              <TR key={event.id}>
                <TD>
                  <Link to={`/events/${event.id}`} className="group block max-w-[240px]">
                    <p className="truncate font-medium text-ink group-hover:underline">{event.title}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wide text-faint">{event.code}</span>
                      <PriorityBadge priority={event.priority} />
                    </div>
                  </Link>
                </TD>
                <TD className="whitespace-nowrap text-[12px] text-muted">{formatRange(event.startAt, event.endAt)}</TD>
                <TD className="text-[12px] text-muted">{event.client?.name ?? '—'}</TD>
                <TD className="text-[12px] text-muted">{event.venue?.name ?? '—'}</TD>
                <TD className="tabular-nums text-[12px] text-muted">{number(event.expectedGuests)}</TD>
                <TD className="tabular-nums text-[12px] text-ink">{money(event.budget, currency, { decimals: false })}</TD>
                <TD>
                  <EventStatusBadge status={event.status} />
                </TD>
                <TD>
                  <RowActions>
                    {can('events.write') ? (
                      <Button size="sm" variant="ghost" onClick={() => duplicate(event.id)} aria-label="Duplicate event">
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                    <ButtonLink to={`/events/${event.id}`} size="sm" variant="ghost" aria-label="Open event">
                      <ChevronRight className="h-3.5 w-3.5" />
                    </ButtonLink>
                  </RowActions>
                </TD>
              </TR>
            ))}
          </TBody>
        </TableShell>
      ) : (
        <EmptyState
          icon={<CalendarPlus className="h-5 w-5" />}
          title={hasFilters ? 'No events match these filters' : 'No events yet'}
          description={hasFilters ? 'Try a different stage, priority or search term.' : 'Create your first event to start planning venues, teams and budgets.'}
          action={
            can('events.write') ? (
              <Button onClick={() => setFormOpen(true)} icon={<Plus className="h-3.5 w-3.5" />}>
                New event
              </Button>
            ) : null
          }
        />
      )}

      <p className="text-[11px] text-faint">
        {query.data ? `${formatDate(new Date())} · ${query.data.total} event${query.data.total === 1 ? '' : 's'} in this workspace` : null}
      </p>

      <EventFormModal open={formOpen} onClose={() => setFormOpen(false)} />
    </Page>
  );
}
