import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Building2, CalendarCheck, MapPin, Pencil, Plus, Users, Wrench } from 'lucide-react';
import { Badge, BookingStatusBadge, EventStatusBadge, VenueStatusBadge } from '../design-system/Badge';
import { Button, ButtonLink } from '../design-system/Button';
import { Card, CardBody, CardHeader } from '../design-system/Card';
import { Field, Input } from '../design-system/Field';
import { ConfirmDialog } from '../design-system/Modal';
import { MetricCard } from '../design-system/MetricCard';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Tabs } from '../design-system/Tabs';
import { TBody, TD, TH, THead, TableShell, TR } from '../design-system/Table';
import { Page } from '../components/Page';
import { VenueFormModal } from '../components/VenueFormModal';
import { EntityDocuments } from '../components/Documents';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { venuesApi } from '../services/venues';
import type { BookingStatus } from '../types';
import { formatDate, formatRange, money, number, titleCase, toInputDate } from '../utils/format';

export default function VenueDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { can, organization } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [range, setRange] = useState({
    from: toInputDate(new Date()),
    to: toInputDate(new Date(Date.now() + 30 * 86_400_000)),
  });
  const currency = organization?.currency ?? 'USD';

  const query = useQuery({ queryKey: ['venues', id], queryFn: () => venuesApi.get(id!), enabled: Boolean(id) });

  const availability = useQuery({
    queryKey: ['venues', id, 'availability', range],
    queryFn: () => venuesApi.availability(id!, new Date(range.from).toISOString(), new Date(`${range.to}T23:59:59`).toISOString()),
    enabled: Boolean(id) && tab === 'availability',
  });

  const archive = useMutation({
    mutationFn: () => venuesApi.archive(id!),
    onSuccess: () => {
      toast.success('Venue archived');
      queryClient.invalidateQueries({ queryKey: ['venues'] });
      navigate('/venues');
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not archive the venue'),
  });

  if (query.isLoading) {
    return (
      <Page>
        <LoadingBlock rows={8} />
      </Page>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Page>
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Venue not found'} onRetry={() => query.refetch()} />
      </Page>
    );
  }

  const { venue, stats } = query.data;

  return (
    <Page>
      <PageHeader
        eyebrow={titleCase(venue.venueType)}
        backTo={{ to: '/venues', label: 'All venues' }}
        title={venue.name}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" /> {[venue.addressLine, venue.city, venue.country].filter(Boolean).join(', ') || 'Address not recorded'}
            </span>
            <span className="text-line-strong">·</span>
            <span>Capacity {number(venue.capacity)}</span>
          </span>
        }
        actions={
          can('venues.write') ? (
            <>
              <Button variant="secondary" onClick={() => setEditOpen(true)} icon={<Pencil className="h-3.5 w-3.5" />}>
                Edit venue
              </Button>
              {can('bookings.write') ? (
                <ButtonLink to="/bookings?new=1" variant="primary" icon={<Plus className="h-3.5 w-3.5" />}>
                  New booking
                </ButtonLink>
              ) : null}
            </>
          ) : null
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <VenueStatusBadge status={venue.status} />
          <Badge tone="outline">{titleCase(venue.indoorOutdoor)}</Badge>
          <Badge tone="neutral">{money(venue.pricePerDay, currency, { decimals: false })} / day</Badge>
          {venue.status === 'MAINTENANCE' && venue.maintenanceNote ? (
            <Badge tone="caution">
              <span className="inline-flex items-center gap-1">
                <Wrench className="h-3 w-3" /> {venue.maintenanceNote}
              </span>
            </Badge>
          ) : null}
        </div>
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Bookings" value={number(stats.bookings)} hint="All time" icon={<CalendarCheck className="h-4 w-4" />} />
        <MetricCard label="Utilisation" value={`${stats.utilizationPercent}%`} hint="Confirmed bookings, next 90 days" icon={<Building2 className="h-4 w-4" />} />
        <MetricCard label="Revenue" value={money(stats.revenue, currency, { decimals: false })} hint="Confirmed bookings" icon={<Users className="h-4 w-4" />} />
        <MetricCard label="Events hosted" value={number(venue.events.length)} hint="Active and completed" icon={<CalendarCheck className="h-4 w-4" />} />
      </div>

      <Tabs
        items={[
          { value: 'overview', label: 'Overview' },
          { value: 'availability', label: 'Availability' },
          { value: 'bookings', label: 'Bookings', count: venue.bookings.length },
          { value: 'events', label: 'Events', count: venue.events.length },
          { value: 'documents', label: 'Documents' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'overview' ? (
        <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
          <div className="space-y-4">
            <Card>
              <CardHeader title="About this venue" />
              <CardBody>
                <p className="whitespace-pre-line text-[13px] leading-relaxed text-muted">
                  {venue.description || 'No description captured yet.'}
                </p>
                <div className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">
                  <Info label="Address" value={[venue.addressLine, venue.city, venue.country].filter(Boolean).join(', ') || '—'} />
                  <Info label="Setting" value={titleCase(venue.indoorOutdoor)} />
                  <Info label="Contact" value={venue.contactName ?? '—'} />
                  <Info label="Contact email" value={venue.contactEmail ?? '—'} />
                  <Info label="Contact phone" value={venue.contactPhone ?? '—'} />
                  <Info label="Added" value={formatDate(venue.createdAt)} />
                </div>
              </CardBody>
            </Card>

            <div className="grid gap-4 sm:grid-cols-2">
              <Card>
                <CardHeader title="Facilities" />
                <CardBody>
                  {venue.facilities.length === 0 ? (
                    <p className="text-[12px] text-faint">None recorded.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {venue.facilities.map((item) => (
                        <Badge key={item} tone="neutral">
                          {item}
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardBody>
              </Card>
              <Card>
                <CardHeader title="Amenities" />
                <CardBody>
                  {venue.amenities.length === 0 ? (
                    <p className="text-[12px] text-faint">None recorded.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {venue.amenities.map((item) => (
                        <Badge key={item} tone="neutral">
                          {item}
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardBody>
              </Card>
            </div>

            {venue.notes ? (
              <Card>
                <CardHeader title="Internal notes" />
                <CardBody>
                  <p className="whitespace-pre-line text-[12.5px] leading-relaxed text-muted">{venue.notes}</p>
                </CardBody>
              </Card>
            ) : null}
          </div>

          <Card>
            <CardHeader title="Next confirmed bookings" subtitle="Site access and production windows" />
            <CardBody className="space-y-4">
              {venue.bookings.filter((booking) => ['CONFIRMED', 'COMPLETED'].includes(booking.status)).length === 0 ? (
                <p className="py-6 text-center text-[12.5px] text-faint">No confirmed bookings yet.</p>
              ) : (
                venue.bookings
                  .filter((booking) => ['CONFIRMED', 'COMPLETED'].includes(booking.status))
                  .slice(0, 5)
                  .map((booking) => (
                    <div key={booking.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[12.5px] font-medium text-ink">{booking.event?.title ?? booking.reference}</p>
                        <BookingStatusBadge status={booking.status as BookingStatus} />
                      </div>
                      <p className="mt-1 text-[11px] text-faint">
                        {formatRange(booking.startAt, booking.endAt)} · {number(booking.guestCount)} guests
                      </p>
                      <p className="text-[11px] text-faint">{booking.client?.name ?? 'No client'} · {money(booking.amount, currency, { decimals: false })}</p>
                    </div>
                  ))
              )}
              <ButtonLink to="/bookings" variant="secondary" size="sm" className="w-full">
                Booking desk
              </ButtonLink>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === 'availability' ? (
        <Card>
          <CardHeader
            title="Availability"
            subtitle="Confirmed, tentative and pending bookings block this venue"
            action={
              <div className="flex flex-wrap items-end gap-2">
                <Field label="From">
                  <Input type="date" value={range.from} onChange={(event) => setRange((current) => ({ ...current, from: event.target.value }))} />
                </Field>
                <Field label="To">
                  <Input type="date" value={range.to} onChange={(event) => setRange((current) => ({ ...current, to: event.target.value }))} />
                </Field>
              </div>
            }
          />
          <CardBody>
            {availability.isLoading ? (
              <LoadingBlock rows={3} />
            ) : availability.isError ? (
              <ErrorState message="Could not load availability" onRetry={() => availability.refetch()} />
            ) : (availability.data?.bookings.length ?? 0) === 0 && (availability.data?.events.length ?? 0) === 0 ? (
              <EmptyState
                compact
                icon={<CalendarCheck className="h-4 w-4" />}
                title="Fully available"
                description="No bookings or events fall inside this window."
              />
            ) : (
              <div className="space-y-5">
                {(availability.data?.bookings.length ?? 0) > 0 ? (
                  <div>
                    <p className="eyebrow mb-2">Bookings</p>
                    <div className="space-y-2">
                      {availability.data!.bookings.map((booking) => (
                        <div key={booking.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2.5">
                          <div>
                            <p className="font-mono text-[11px] text-ink">{booking.reference}</p>
                            <p className="text-[11px] text-faint">{formatRange(booking.startAt, booking.endAt)}</p>
                          </div>
                          <BookingStatusBadge status={booking.status as never} />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                {(availability.data?.events.length ?? 0) > 0 ? (
                  <div>
                    <p className="eyebrow mb-2">Linked events</p>
                    <div className="space-y-2">
                      {availability.data!.events.map((event) => (
                        <Link key={event.id} to={`/events/${event.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2.5 hover:bg-surface">
                          <div>
                            <p className="text-[12px] font-medium text-ink">{event.title}</p>
                            <p className="text-[11px] text-faint">{formatRange(event.startAt, event.endAt)}</p>
                          </div>
                          <EventStatusBadge status={event.status as never} />
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </CardBody>
        </Card>
      ) : null}

      {tab === 'bookings' ? (
        venue.bookings.length === 0 ? (
          <EmptyState icon={<CalendarCheck className="h-5 w-5" />} title="No bookings for this venue" description="Create a booking from the booking desk to reserve this space." />
        ) : (
          <TableShell>
            <THead>
              <tr>
                <TH>Reference</TH>
                <TH>Dates</TH>
                <TH>Client</TH>
                <TH>Event</TH>
                <TH>Guests</TH>
                <TH>Value</TH>
                <TH>Status</TH>
              </tr>
            </THead>
            <TBody>
              {venue.bookings.map((booking) => (
                <TR key={booking.id}>
                  <TD className="font-mono text-[11.5px]">{booking.reference}</TD>
                  <TD className="whitespace-nowrap text-[12px] text-muted">{formatRange(booking.startAt, booking.endAt)}</TD>
                  <TD className="text-[12px] text-muted">{booking.client?.name ?? '—'}</TD>
                  <TD className="text-[12px] text-muted">
                    {booking.event ? (
                      <Link to={`/events/${booking.event.id}`} className="hover:underline">
                        {booking.event.title}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </TD>
                  <TD className="text-[12px] tabular-nums text-muted">{number(booking.guestCount)}</TD>
                  <TD className="text-[12px] tabular-nums text-ink">{money(booking.amount, currency, { decimals: false })}</TD>
                  <TD>
                    <BookingStatusBadge status={booking.status as BookingStatus} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableShell>
        )
      ) : null}

      {tab === 'events' ? (
        venue.events.length === 0 ? (
          <EmptyState icon={<CalendarCheck className="h-5 w-5" />} title="No events hosted yet" description="Events assigned to this venue will appear here." />
        ) : (
          <TableShell>
            <THead>
              <tr>
                <TH>Code</TH>
                <TH>Event</TH>
                <TH>Dates</TH>
                <TH>Guests</TH>
                <TH>Status</TH>
              </tr>
            </THead>
            <TBody>
              {venue.events.map((event) => (
                <TR key={event.id}>
                  <TD className="font-mono text-[11px] text-faint">{event.code}</TD>
                  <TD>
                    <Link to={`/events/${event.id}`} className="text-[12.5px] font-medium text-ink hover:underline">
                      {event.title}
                    </Link>
                  </TD>
                  <TD className="whitespace-nowrap text-[12px] text-muted">{formatRange(event.startAt, event.endAt)}</TD>
                  <TD className="text-[12px] tabular-nums text-muted">{number(event.expectedGuests)}</TD>
                  <TD>
                    <EventStatusBadge status={event.status} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableShell>
        )
      ) : null}

      {tab === 'documents' ? (
        <Card>
          <CardHeader title="Venue documents" subtitle="Floor plans, permits, insurance and supplier packs" />
          <CardBody>
            <EntityDocuments entityType="VENUE" entityId={venue.id} />
          </CardBody>
        </Card>
      ) : null}

      {can('venues.write') ? (
        <div className="flex justify-end border-t border-line pt-4">
          <Button variant="ghost" onClick={() => setArchiveOpen(true)}>
            Archive this venue
          </Button>
        </div>
      ) : null}

      <VenueFormModal open={editOpen} onClose={() => setEditOpen(false)} venue={venue} />
      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={() => archive.mutate()}
        loading={archive.isPending}
        title="Archive this venue?"
        description="Archived venues disappear from the active inventory. Existing bookings and events are retained."
        confirmLabel="Archive venue"
        tone="danger"
      />
    </Page>
  );
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <p className="eyebrow mb-1">{label}</p>
      <p className="text-[12.5px] text-muted">{value}</p>
    </div>
  );
}
