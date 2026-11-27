import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Globe, Mail, MapPin, Pencil, Phone, Star, Truck } from 'lucide-react';
import { Badge, GenericStatusBadge } from '../design-system/Badge';
import { Button } from '../design-system/Button';
import { Card, CardBody, CardHeader } from '../design-system/Card';
import { ConfirmDialog } from '../design-system/Modal';
import { MetricCard } from '../design-system/MetricCard';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Tabs } from '../design-system/Tabs';
import { Page } from '../components/Page';
import { VendorFormModal } from '../components/VendorFormModal';
import { EntityDocuments } from '../components/Documents';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { vendorsApi } from '../services/vendors';
import { formatDate, money, number, titleCase } from '../utils/format';

export default function VendorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { can, organization } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const currency = organization?.currency ?? 'USD';

  const query = useQuery({ queryKey: ['vendors', id], queryFn: () => vendorsApi.get(id!), enabled: Boolean(id) });

  const archive = useMutation({
    mutationFn: () => vendorsApi.remove(id!),
    onSuccess: () => {
      toast.success('Vendor archived');
      queryClient.invalidateQueries({ queryKey: ['vendors'] });
      navigate('/vendors');
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not archive the vendor'),
  });

  if (query.isLoading) {
    return (
      <Page>
        <LoadingBlock rows={7} />
      </Page>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Page>
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Vendor not found'} onRetry={() => query.refetch()} />
      </Page>
    );
  }

  const { vendor, stats } = query.data;

  return (
    <Page>
      <PageHeader
        eyebrow={titleCase(vendor.category)}
        backTo={{ to: '/vendors', label: 'All vendors' }}
        title={vendor.name}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{vendor.contactName ?? 'No named contact'}</span>
            <span className="text-line-strong">·</span>
            <span>{vendor.city ?? 'Location not recorded'}</span>
            <span className="text-line-strong">·</span>
            <span className="inline-flex items-center gap-1">
              <Star className="h-3 w-3 fill-[#c8b88f] text-[#c8b88f]" /> {vendor.rating}/5
            </span>
          </span>
        }
        actions={
          can('vendors.write') ? (
            <Button variant="primary" onClick={() => setEditOpen(true)} icon={<Pencil className="h-3.5 w-3.5" />}>
              Edit vendor
            </Button>
          ) : null
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <GenericStatusBadge status={vendor.status} />
          {vendor.services.slice(0, 4).map((service) => (
            <Badge key={service} tone="neutral">
              {service}
            </Badge>
          ))}
        </div>
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Assigned events" value={number(stats.assignedEvents)} hint="Across all productions" icon={<Truck className="h-4 w-4" />} />
        <MetricCard label="Total spend" value={money(stats.totalSpend, currency, { decimals: false })} hint={`${vendor.expenses.length} expense record${vendor.expenses.length === 1 ? '' : 's'}`} icon={<Truck className="h-4 w-4" />} />
        <MetricCard label="Rating" value={`${vendor.rating}/5`} hint="Internal supplier score" icon={<Star className="h-4 w-4" />} />
      </div>

      <Tabs
        items={[
          { value: 'overview', label: 'Overview' },
          { value: 'assignments', label: 'Assignments', count: vendor.assignments.length },
          { value: 'expenses', label: 'Spend', count: vendor.expenses.length },
          { value: 'documents', label: 'Documents' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'overview' ? (
        <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
          <div className="space-y-4">
            <Card>
              <CardHeader title="Supplier profile" subtitle="Contact and commercial details" />
              <CardBody className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                <Info icon={<Mail className="h-3 w-3" />} label="Email" value={vendor.email ?? '—'} />
                <Info icon={<Phone className="h-3 w-3" />} label="Phone" value={vendor.phone ?? '—'} />
                <Info icon={<MapPin className="h-3 w-3" />} label="Address" value={[vendor.addressLine, vendor.city].filter(Boolean).join(', ') || '—'} />
                <Info icon={<Globe className="h-3 w-3" />} label="Website" value={vendor.website ?? '—'} />
                <Info label="Category" value={titleCase(vendor.category)} />
                <Info label="Status" value={titleCase(vendor.status)} />
              </CardBody>
            </Card>

            {vendor.pricingNotes ? (
              <Card>
                <CardHeader title="Pricing notes" />
                <CardBody>
                  <p className="whitespace-pre-line text-[12.5px] leading-relaxed text-muted">{vendor.pricingNotes}</p>
                </CardBody>
              </Card>
            ) : null}

            {vendor.notes ? (
              <Card>
                <CardHeader title="Internal notes" />
                <CardBody>
                  <p className="whitespace-pre-line text-[12.5px] leading-relaxed text-muted">{vendor.notes}</p>
                </CardBody>
              </Card>
            ) : null}
          </div>

          <Card>
            <CardHeader title="Services offered" />
            <CardBody>
              {vendor.services.length === 0 ? (
                <p className="text-[12px] text-faint">No services recorded.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {vendor.services.map((service) => (
                    <Badge key={service} tone="neutral">
                      {service}
                    </Badge>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === 'assignments' ? (
        <Card>
          <CardHeader title="Event assignments" subtitle="Where this vendor is booked" />
          <CardBody>
            {vendor.assignments.length === 0 ? (
              <EmptyState compact icon={<Truck className="h-4 w-4" />} title="No assignments" description="Assign this vendor from the operations console." />
            ) : (
              <div className="space-y-3">
                {vendor.assignments.map((assignment) => (
                  <div key={assignment.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-3.5 py-3">
                    <div>
                      <Link to={`/events/${assignment.event.id}`} className="text-[12.5px] font-medium text-ink hover:underline">
                        {assignment.event.title}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-faint">
                        {assignment.event.code} · {formatDate(assignment.event.startAt)} {assignment.service ? `· ${assignment.service}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[12px] tabular-nums text-ink">{money(assignment.amount, currency, { decimals: false })}</span>
                      <Badge tone="outline">{titleCase(assignment.status)}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      ) : null}

      {tab === 'expenses' ? (
        <Card>
          <CardHeader title="Spend history" subtitle={`${money(stats.totalSpend, currency, { decimals: false })} across ${vendor.expenses.length} records`} />
          <CardBody>
            {vendor.expenses.length === 0 ? (
              <EmptyState compact icon={<Truck className="h-4 w-4" />} title="No expenses" description="Expenses linked to this vendor appear here." />
            ) : (
              <div className="space-y-3">
                {vendor.expenses.map((expense) => (
                  <div key={expense.id} className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[12.5px] text-ink">{expense.description}</p>
                      <p className="mt-0.5 text-[11px] text-faint">
                        {formatDate(expense.incurredAt)} · {titleCase(expense.category)} {expense.event ? `· ${expense.event.title}` : ''}
                      </p>
                    </div>
                    <span className="text-[12px] tabular-nums text-ink">{money(expense.amount, currency)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      ) : null}

      {tab === 'documents' ? (
        <Card>
          <CardHeader title="Vendor documents" subtitle="Contracts, insurance and quotes" />
          <CardBody>
            <EntityDocuments entityType="VENDOR" entityId={vendor.id} />
          </CardBody>
        </Card>
      ) : null}

      {can('vendors.write') ? (
        <div className="flex justify-end border-t border-line pt-4">
          <Button variant="ghost" onClick={() => setArchiveOpen(true)}>
            Archive this vendor
          </Button>
        </div>
      ) : null}

      <VendorFormModal open={editOpen} onClose={() => setEditOpen(false)} vendor={vendor} />
      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={() => archive.mutate()}
        loading={archive.isPending}
        title="Archive this vendor?"
        description="The vendor is hidden from active supplier lists. Expense history is retained."
        confirmLabel="Archive vendor"
        tone="danger"
      />
    </Page>
  );
}

function Info({ icon, label, value }: { icon?: ReactNode; label: string; value: string }) {
  return (
    <div>
      <p className="eyebrow mb-1 flex items-center gap-1.5">
        {icon} {label}
      </p>
      <p className="text-[12.5px] text-muted">{value}</p>
    </div>
  );
}
