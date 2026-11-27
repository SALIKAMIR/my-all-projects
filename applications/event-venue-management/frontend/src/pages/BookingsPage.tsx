import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarCheck, MoreHorizontal, Pencil, Plus } from 'lucide-react';
import { BookingStatusBadge } from '../design-system/Badge';
import { Button } from '../design-system/Button';
import { Dropdown, DropdownItem, DropdownLabel } from '../design-system/Dropdown';
import { FilterBar, FilterSelect, ResetFiltersButton, SearchInput } from '../design-system/Filters';
import { Field, Input, Select, Textarea } from '../design-system/Field';
import { Modal } from '../design-system/Modal';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Pagination, RowActions, TBody, TD, TH, THead, TableShell, TR } from '../design-system/Table';
import { Page } from '../components/Page';
import { BookingFormModal } from '../components/BookingFormModal';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { BOOKING_STATUSES, bookingsApi } from '../services/bookings';
import type { Booking, BookingStatus } from '../types';
import { formatRange, money, number, titleCase } from '../utils/format';

export default function BookingsPage() {
  const { can, organization } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Booking | null>(null);
  const [transitionFor, setTransitionFor] = useState<Booking | null>(null);
  const [transitionDraft, setTransitionDraft] = useState<{ status: BookingStatus; reason: string }>({ status: 'CONFIRMED', reason: '' });
  const debounced = useDebounce(search, 300);
  const currency = organization?.currency ?? 'USD';

  const query = useQuery({
    queryKey: ['bookings', { q: debounced, status, page }],
    queryFn: () => bookingsApi.list({ q: debounced, status: status || undefined, page, pageSize: 12 }),
  });

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setFormOpen(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => setPage(1), [debounced, status]);

  const transition = useMutation({
    mutationFn: () => bookingsApi.transition(transitionFor!.id, { status: transitionDraft.status, reason: transitionDraft.reason || undefined }),
    onSuccess: () => {
      toast.success(`Booking moved to ${titleCase(transitionDraft.status)}`);
      setTransitionFor(null);
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['venues'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not update the booking'),
  });

  const hasFilters = Boolean(search || status);

  return (
    <Page>
      <PageHeader
        eyebrow="Manage"
        title="Bookings"
        description="Venue reservations with conflict protection. Confirmed windows can never overlap."
        actions={
          can('bookings.write') ? (
            <Button
              variant="primary"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              New booking
            </Button>
          ) : null
        }
      />

      <FilterBar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search reference, client or venue…" ariaLabel="Search bookings" />
        <FilterSelect
          label="Status"
          value={status}
          onChange={setStatus}
          options={[{ value: '', label: 'All statuses' }, ...BOOKING_STATUSES.map((item) => ({ value: item, label: titleCase(item) }))]}
        />
        <ResetFiltersButton show={hasFilters} onClick={() => { setSearch(''); setStatus(''); }} />
      </FilterBar>

      {query.isLoading ? (
        <LoadingBlock rows={7} />
      ) : query.isError ? (
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load bookings'} onRetry={() => query.refetch()} />
      ) : query.data && query.data.items.length > 0 ? (
        <TableShell footer={<Pagination page={page} pageSize={12} total={query.data.total} onPageChange={setPage} label="bookings" />}>
          <THead>
            <tr>
              <TH>Reference</TH>
              <TH>Venue</TH>
              <TH>Client</TH>
              <TH>Period</TH>
              <TH>Guests</TH>
              <TH>Value</TH>
              <TH>Status</TH>
              <TH className="text-right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {query.data.items.map((booking) => (
              <TR key={booking.id}>
                <TD>
                  <p className="font-mono text-[11.5px] text-ink">{booking.reference}</p>
                  {booking.event ? (
                    <Link to={`/events/${booking.event.id}`} className="mt-0.5 block max-w-[180px] truncate text-[11px] text-faint hover:underline">
                      {booking.event.title}
                    </Link>
                  ) : null}
                </TD>
                <TD className="text-[12px] text-muted">
                  {booking.venue ? (
                    <Link to={`/venues/${booking.venue.id}`} className="hover:underline">
                      {booking.venue.name}
                    </Link>
                  ) : (
                    '—'
                  )}
                </TD>
                <TD className="text-[12px] text-muted">
                  {booking.client ? (
                    <Link to={`/clients/${booking.client.id}`} className="hover:underline">
                      {booking.client.name}
                    </Link>
                  ) : (
                    '—'
                  )}
                </TD>
                <TD className="whitespace-nowrap text-[12px] text-muted">{formatRange(booking.startAt, booking.endAt)}</TD>
                <TD className="text-[12px] tabular-nums text-muted">{number(booking.guestCount)}</TD>
                <TD className="text-[12px] tabular-nums text-ink">
                  {money(booking.amount, currency, { decimals: false })}
                  {Number(booking.advancePaid) > 0 ? (
                    <span className="mt-0.5 block text-[10.5px] text-faint">{money(booking.advancePaid, currency, { compact: true })} paid</span>
                  ) : null}
                </TD>
                <TD>
                  <BookingStatusBadge status={booking.status} />
                </TD>
                <TD>
                  <RowActions>
                    {can('bookings.write') ? (
                      <Dropdown
                        align="right"
                        trigger={({ toggle }) => (
                          <Button size="sm" variant="ghost" onClick={toggle} aria-label="Booking actions">
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      >
                        {({ close }) => (
                          <>
                            <DropdownLabel>Manage</DropdownLabel>
                            <DropdownItem
                              icon={<Pencil className="h-3.5 w-3.5" />}
                              onClick={() => {
                                close();
                                setEditing(booking);
                                setFormOpen(true);
                              }}
                            >
                              Edit booking
                            </DropdownItem>
                            <DropdownItem
                              onClick={() => {
                                close();
                                setTransitionFor(booking);
                                setTransitionDraft({ status: booking.status === 'CONFIRMED' ? 'COMPLETED' : 'CONFIRMED', reason: '' });
                              }}
                            >
                              Change status
                            </DropdownItem>
                          </>
                        )}
                      </Dropdown>
                    ) : null}
                  </RowActions>
                </TD>
              </TR>
            ))}
          </TBody>
        </TableShell>
      ) : (
        <EmptyState
          icon={<CalendarCheck className="h-5 w-5" />}
          title={hasFilters ? 'No bookings match these filters' : 'No bookings yet'}
          description={hasFilters ? 'Try a different status or search term.' : 'Reserve a venue for a client to start the booking pipeline.'}
          action={
            can('bookings.write') ? (
              <Button onClick={() => { setEditing(null); setFormOpen(true); }} icon={<Plus className="h-3.5 w-3.5" />}>
                New booking
              </Button>
            ) : null
          }
        />
      )}

      <BookingFormModal open={formOpen} onClose={() => setFormOpen(false)} booking={editing} />

      <Modal
        open={Boolean(transitionFor)}
        onClose={() => setTransitionFor(null)}
        title={transitionFor ? `Update ${transitionFor.reference}` : 'Update booking'}
        description="Moving to a blocking status re-checks the venue for conflicts."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setTransitionFor(null)}>
              Cancel
            </Button>
            <Button variant="primary" loading={transition.isPending} onClick={() => transition.mutate()}>
              Update status
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="New status">
            <Select
              value={transitionDraft.status}
              onChange={(event) => setTransitionDraft((draft) => ({ ...draft, status: event.target.value as BookingStatus }))}
            >
              {BOOKING_STATUSES.filter((item) => item !== transitionFor?.status).map((item) => (
                <option key={item} value={item}>
                  {titleCase(item)}
                </option>
              ))}
            </Select>
          </Field>
          {transitionDraft.status === 'CANCELLED' ? (
            <Field label="Cancellation reason" hint="Shared with the client record and audit log">
              <Textarea
                rows={3}
                value={transitionDraft.reason}
                onChange={(event) => setTransitionDraft((draft) => ({ ...draft, reason: event.target.value }))}
                placeholder="Client postponed to next season"
              />
            </Field>
          ) : (
            <Field label="Note" hint="Optional">
              <Input
                value={transitionDraft.reason}
                onChange={(event) => setTransitionDraft((draft) => ({ ...draft, reason: event.target.value }))}
                placeholder="Add a short note"
              />
            </Field>
          )}
          {transitionFor?.status === 'COMPLETED' ? (
            <p className="rounded-lg bg-[#f5eee0] px-3 py-2 text-[11.5px] text-[#8a6c33]">
              Completed bookings can only be cancelled after a refund review.
            </p>
          ) : null}
        </div>
      </Modal>
    </Page>
  );
}
