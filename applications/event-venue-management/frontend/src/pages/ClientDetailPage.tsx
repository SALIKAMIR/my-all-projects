import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarPlus, Check, Globe, Mail, MapPin, Pencil, Phone, Plus, Users } from 'lucide-react';
import { Badge, BookingStatusBadge, EventStatusBadge, InvoiceStatusBadge } from '../design-system/Badge';
import { Button, ButtonLink } from '../design-system/Button';
import { Card, CardBody, CardHeader } from '../design-system/Card';
import { Field, Input, Textarea } from '../design-system/Field';
import { ConfirmDialog } from '../design-system/Modal';
import { MetricCard } from '../design-system/MetricCard';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Tabs } from '../design-system/Tabs';
import { TBody, TD, TH, THead, TableShell, TR } from '../design-system/Table';
import { Page } from '../components/Page';
import { ClientFormModal } from '../components/ClientFormModal';
import { EntityDocuments } from '../components/Documents';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { clientsApi } from '../services/clients';
import { formatDate, formatRange, money, number, titleCase, toInputDate } from '../utils/format';

export default function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { can, organization } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [followUp, setFollowUp] = useState({ note: '', dueAt: toInputDate(new Date(Date.now() + 7 * 86_400_000)) });
  const currency = organization?.currency ?? 'USD';

  const query = useQuery({ queryKey: ['clients', id], queryFn: () => clientsApi.get(id!), enabled: Boolean(id) });

  const archive = useMutation({
    mutationFn: () => clientsApi.remove(id!),
    onSuccess: () => {
      toast.success('Client archived');
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      navigate('/clients');
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not archive the client'),
  });

  const addFollowUp = useMutation({
    mutationFn: () => clientsApi.addFollowUp(id!, { note: followUp.note.trim(), dueAt: new Date(followUp.dueAt).toISOString() }),
    onSuccess: () => {
      toast.success('Follow-up scheduled');
      setFollowUp({ note: '', dueAt: toInputDate(new Date(Date.now() + 7 * 86_400_000)) });
      queryClient.invalidateQueries({ queryKey: ['clients', id] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not schedule the follow-up'),
  });

  const completeFollowUp = useMutation({
    mutationFn: (followUpId: string) => clientsApi.completeFollowUp(id!, followUpId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients', id] });
      toast.success('Follow-up completed');
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not update the follow-up'),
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
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Client not found'} onRetry={() => query.refetch()} />
      </Page>
    );
  }

  const { client, payments, stats } = query.data;
  const openFollowUps = client.followUps.filter((item) => !item.doneAt);

  return (
    <Page>
      <PageHeader
        eyebrow={titleCase(client.category)}
        backTo={{ to: '/clients', label: 'All clients' }}
        title={client.name}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{client.company ?? 'Individual client'}</span>
            <span className="text-line-strong">·</span>
            <span>{[client.city, client.country].filter(Boolean).join(', ') || 'Location not recorded'}</span>
            <span className="text-line-strong">·</span>
            <span>Client since {formatDate(client.createdAt)}</span>
          </span>
        }
        actions={
          <>
            {client.email ? (
              <ButtonLink to={`mailto:${client.email}`} variant="secondary" icon={<Mail className="h-3.5 w-3.5" />}>
                Email
              </ButtonLink>
            ) : null}
            {can('clients.write') ? (
              <Button variant="primary" onClick={() => setEditOpen(true)} icon={<Pencil className="h-3.5 w-3.5" />}>
                Edit client
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Total business" value={money(stats.totalBusiness, currency, { decimals: false })} hint="Bookings and invoices" icon={<Users className="h-4 w-4" />} />
        <MetricCard label="Collected" value={money(stats.collected, currency, { decimals: false })} hint={`${money(Math.max(0, stats.totalBusiness - stats.collected), currency, { compact: true })} outstanding`} icon={<Check className="h-4 w-4" />} />
        <MetricCard label="Events" value={number(stats.events)} hint="All time" icon={<CalendarPlus className="h-4 w-4" />} />
        <MetricCard label="Bookings" value={number(stats.bookings)} hint="All venues" icon={<MapPin className="h-4 w-4" />} />
      </div>

      <Tabs
        items={[
          { value: 'overview', label: 'Overview' },
          { value: 'events', label: 'Events', count: client.events.length },
          { value: 'bookings', label: 'Bookings', count: client.bookings.length },
          { value: 'finance', label: 'Finance' },
          { value: 'followups', label: 'Follow-ups', count: openFollowUps.length },
          { value: 'documents', label: 'Documents' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'overview' ? (
        <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader title="Contact" subtitle="Primary relationship details" />
            <CardBody className="space-y-4">
              <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                <Info icon={<Mail className="h-3 w-3" />} label="Email" value={client.email ?? '—'} />
                <Info icon={<Phone className="h-3 w-3" />} label="Phone" value={client.phone ?? '—'} />
                <Info icon={<MapPin className="h-3 w-3" />} label="Address" value={[client.addressLine, client.city, client.country].filter(Boolean).join(', ') || '—'} />
                <Info icon={<Globe className="h-3 w-3" />} label="Website" value={client.website ?? '—'} />
              </div>
              {client.notes ? (
                <div className="rounded-lg bg-surface px-3.5 py-3">
                  <p className="eyebrow mb-1">Relationship notes</p>
                  <p className="whitespace-pre-line text-[12.5px] leading-relaxed text-muted">{client.notes}</p>
                </div>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Upcoming commitments" subtitle="Follow-ups and events" />
            <CardBody className="space-y-4">
              {openFollowUps.length === 0 ? (
                <p className="py-4 text-center text-[12px] text-faint">No open follow-ups.</p>
              ) : (
                openFollowUps.slice(0, 3).map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[12.5px] text-ink">{item.note}</p>
                      <p className="mt-0.5 text-[11px] text-faint">Due {formatDate(item.dueAt, 'short')}</p>
                    </div>
                    <Badge tone={new Date(item.dueAt) < new Date() ? 'critical' : 'outline'}>{formatDate(item.dueAt, 'short')}</Badge>
                  </div>
                ))
              )}
              {client.events.slice(0, 2).map((event) => (
                <Link key={event.id} to={`/events/${event.id}`} className="block border-t border-line pt-3">
                  <p className="text-[11px] text-faint">{formatDate(event.startAt, 'short')}</p>
                  <p className="text-[12.5px] font-medium text-ink hover:underline">{event.title}</p>
                </Link>
              ))}
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === 'events' ? (
        client.events.length === 0 ? (
          <EmptyState icon={<CalendarPlus className="h-5 w-5" />} title="No events for this client" description="Events linked to this client appear here." />
        ) : (
          <TableShell>
            <THead>
              <tr>
                <TH>Code</TH>
                <TH>Event</TH>
                <TH>Dates</TH>
                <TH>Guests</TH>
                <TH>Budget</TH>
                <TH>Status</TH>
              </tr>
            </THead>
            <TBody>
              {client.events.map((event) => (
                <TR key={event.id}>
                  <TD className="font-mono text-[11px] text-faint">{event.code}</TD>
                  <TD>
                    <Link to={`/events/${event.id}`} className="font-medium text-ink hover:underline">
                      {event.title}
                    </Link>
                  </TD>
                  <TD className="whitespace-nowrap text-[12px] text-muted">{formatRange(event.startAt, event.endAt)}</TD>
                  <TD className="text-[12px] tabular-nums text-muted">{number(event.expectedGuests)}</TD>
                  <TD className="text-[12px] tabular-nums text-muted">{money(event.budget, currency, { decimals: false })}</TD>
                  <TD>
                    <EventStatusBadge status={event.status} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableShell>
        )
      ) : null}

      {tab === 'bookings' ? (
        client.bookings.length === 0 ? (
          <EmptyState icon={<MapPin className="h-5 w-5" />} title="No bookings yet" description="Venue reservations for this client appear here." />
        ) : (
          <TableShell>
            <THead>
              <tr>
                <TH>Reference</TH>
                <TH>Venue</TH>
                <TH>Period</TH>
                <TH>Guests</TH>
                <TH>Value</TH>
                <TH>Status</TH>
              </tr>
            </THead>
            <TBody>
              {client.bookings.map((booking) => (
                <TR key={booking.id}>
                  <TD className="font-mono text-[11.5px]">{booking.reference}</TD>
                  <TD className="text-[12px] text-muted">{booking.venue?.name ?? '—'}</TD>
                  <TD className="whitespace-nowrap text-[12px] text-muted">{formatRange(booking.startAt, booking.endAt)}</TD>
                  <TD className="text-[12px] tabular-nums text-muted">{number(booking.guestCount)}</TD>
                  <TD className="text-[12px] tabular-nums text-ink">{money(booking.amount, currency, { decimals: false })}</TD>
                  <TD>
                    <BookingStatusBadge status={booking.status} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableShell>
        )
      ) : null}

      {tab === 'finance' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Invoices" subtitle={`${client.invoices.length} issued`} />
            <CardBody className="space-y-3">
              {client.invoices.length === 0 ? (
                <p className="py-6 text-center text-[12.5px] text-faint">No invoices for this client.</p>
              ) : (
                client.invoices.map((invoice) => (
                  <div key={invoice.id} className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-mono text-[11.5px] text-ink">{invoice.number}</p>
                      <p className="text-[11px] text-faint">Issued {formatDate(invoice.issueDate, 'short')} · due {formatDate(invoice.dueDate, 'short')}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] tabular-nums text-ink">{money(invoice.total, currency)}</span>
                      <InvoiceStatusBadge status={invoice.status} />
                    </div>
                  </div>
                ))
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Payments" subtitle={`${money(stats.collected, currency, { decimals: false })} collected`} />
            <CardBody className="space-y-3">
              {payments.length === 0 ? (
                <p className="py-6 text-center text-[12.5px] text-faint">No payments recorded.</p>
              ) : (
                payments.map((payment) => (
                  <div key={payment.id} className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[12.5px] font-medium text-ink">{money(payment.amount, currency)}</p>
                      <p className="text-[11px] text-faint">
                        {titleCase(payment.method)} · {formatDate(payment.paidAt)}
                        {payment.invoice ? ` · ${payment.invoice.number}` : ''}
                      </p>
                    </div>
                    <Badge tone="positive">Received</Badge>
                  </div>
                ))
              )}
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === 'followups' ? (
        <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <Card>
            <CardHeader title="Follow-ups" subtitle={`${openFollowUps.length} open`} />
            <CardBody className="space-y-3">
              {client.followUps.length === 0 ? (
                <p className="py-6 text-center text-[12.5px] text-faint">No follow-ups yet.</p>
              ) : (
                client.followUps.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 rounded-lg border border-line px-3 py-2.5">
                    <button
                      type="button"
                      className="mt-0.5 grid h-4 w-4 place-items-center rounded border border-line-strong text-transparent transition-colors hover:border-ink hover:text-ink data-[done=true]:bg-ink data-[done=true]:text-white"
                      data-done={Boolean(item.doneAt)}
                      disabled={!can('clients.write') || Boolean(item.doneAt)}
                      onClick={() => completeFollowUp.mutate(item.id)}
                      aria-label="Mark follow-up complete"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                    <div className="flex-1">
                      <p className={`text-[12.5px] ${item.doneAt ? 'text-faint line-through' : 'text-ink'}`}>{item.note}</p>
                      <p className="mt-0.5 text-[11px] text-faint">
                        {item.doneAt ? `Completed ${formatDate(item.doneAt)}` : `Due ${formatDate(item.dueAt)}`}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </CardBody>
          </Card>

          {can('clients.write') ? (
            <Card>
              <CardHeader title="Schedule a follow-up" />
              <CardBody className="space-y-3">
                <Field label="What needs to happen?">
                  <Textarea rows={3} value={followUp.note} onChange={(event) => setFollowUp((draft) => ({ ...draft, note: event.target.value }))} placeholder="Send revised floor plan and catering quote" />
                </Field>
                <Field label="Due">
                  <Input type="date" value={followUp.dueAt} onChange={(event) => setFollowUp((draft) => ({ ...draft, dueAt: event.target.value }))} />
                </Field>
                <Button
                  className="w-full"
                  loading={addFollowUp.isPending}
                  disabled={followUp.note.trim().length < 2}
                  onClick={() => addFollowUp.mutate()}
                  icon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add follow-up
                </Button>
              </CardBody>
            </Card>
          ) : null}
        </div>
      ) : null}

      {tab === 'documents' ? (
        <Card>
          <CardHeader title="Client documents" subtitle="Contracts, briefs and correspondence" />
          <CardBody>
            <EntityDocuments entityType="CLIENT" entityId={client.id} />
          </CardBody>
        </Card>
      ) : null}

      {can('clients.write') ? (
        <div className="flex justify-end border-t border-line pt-4">
          <Button variant="ghost" onClick={() => setArchiveOpen(true)}>
            Archive this client
          </Button>
        </div>
      ) : null}

      <ClientFormModal open={editOpen} onClose={() => setEditOpen(false)} client={client} />
      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={() => archive.mutate()}
        loading={archive.isPending}
        title="Archive this client?"
        description="The client will be hidden from active lists. Historical events, invoices and payments stay intact."
        confirmLabel="Archive client"
        tone="danger"
      />
    </Page>
  );
}

function Info({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div>
      <p className="eyebrow mb-1 flex items-center gap-1.5">
        {icon} {label}
      </p>
      <p className="text-[12.5px] text-muted">{value}</p>
    </div>
  );
}
