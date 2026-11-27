import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ChevronRight, Pencil, Plus, Star, Truck } from 'lucide-react';
import { Badge, GenericStatusBadge } from '../design-system/Badge';
import { Button, ButtonLink } from '../design-system/Button';
import { FilterBar, FilterSelect, ResetFiltersButton, SearchInput } from '../design-system/Filters';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Pagination, RowActions, TBody, TD, TH, THead, TableShell, TR } from '../design-system/Table';
import { Page } from '../components/Page';
import { VendorFormModal } from '../components/VendorFormModal';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../providers/AuthProvider';
import { ApiError } from '../services/api';
import { VENDOR_CATEGORIES, vendorsApi } from '../services/vendors';
import type { Vendor } from '../types';
import { money, titleCase } from '../utils/format';

export default function VendorsPage() {
  const { can, organization } = useAuth();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Vendor | null>(null);
  const debounced = useDebounce(search, 300);
  const currency = organization?.currency ?? 'USD';

  const query = useQuery({
    queryKey: ['vendors', { q: debounced, category, status, page }],
    queryFn: () => vendorsApi.list({ q: debounced, category: category || undefined, status: status || undefined, page, pageSize: 12 }),
  });

  useEffect(() => setPage(1), [debounced, category, status]);

  const hasFilters = Boolean(search || category || status);

  return (
    <Page>
      <PageHeader
        eyebrow="Relations"
        title="Vendors"
        description="The suppliers who make the production happen — with spend, ratings and assignments."
        actions={
          can('vendors.write') ? (
            <Button
              variant="primary"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Add vendor
            </Button>
          ) : null
        }
      />

      <FilterBar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, contact or service…" ariaLabel="Search vendors" />
        <FilterSelect
          label="Category"
          value={category}
          onChange={setCategory}
          options={[{ value: '', label: 'All categories' }, ...VENDOR_CATEGORIES.map((item) => ({ value: item, label: titleCase(item) }))]}
        />
        <FilterSelect
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'INACTIVE', label: 'Inactive' },
            { value: 'BLACKLISTED', label: 'Blacklisted' },
          ]}
        />
        <ResetFiltersButton show={hasFilters} onClick={() => { setSearch(''); setCategory(''); setStatus(''); }} />
      </FilterBar>

      {query.isLoading ? (
        <LoadingBlock rows={6} />
      ) : query.isError ? (
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load vendors'} onRetry={() => query.refetch()} />
      ) : query.data && query.data.items.length > 0 ? (
        <TableShell footer={<Pagination page={page} pageSize={12} total={query.data.total} onPageChange={setPage} label="vendors" />}>
          <THead>
            <tr>
              <TH>Vendor</TH>
              <TH>Category</TH>
              <TH>Contact</TH>
              <TH>Services</TH>
              <TH>Assignments</TH>
              <TH>Spend</TH>
              <TH>Rating</TH>
              <TH>Status</TH>
              <TH className="text-right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {query.data.items.map((vendor) => (
              <TR key={vendor.id}>
                <TD>
                  <Link to={`/vendors/${vendor.id}`} className="group block max-w-[200px]">
                    <p className="truncate font-medium text-ink group-hover:underline">{vendor.name}</p>
                    <p className="truncate text-[11px] text-faint">{[vendor.city, vendor.phone].filter(Boolean).join(' · ') || 'No contact details'}</p>
                  </Link>
                </TD>
                <TD>
                  <Badge tone="outline">{titleCase(vendor.category)}</Badge>
                </TD>
                <TD className="max-w-[160px] truncate text-[12px] text-muted">{vendor.contactName ?? vendor.email ?? '—'}</TD>
                <TD className="max-w-[200px] text-[11.5px] text-muted">{vendor.services.slice(0, 2).join(', ') || '—'}</TD>
                <TD className="text-[12px] tabular-nums text-muted">{vendor._count?.assignments ?? 0}</TD>
                <TD className="text-[12px] tabular-nums text-ink">{money(vendor.totalSpend, currency, { compact: true })}</TD>
                <TD>
                  <span className="inline-flex items-center gap-1 text-[12px] tabular-nums text-muted">
                    <Star className="h-3 w-3 fill-[#c8b88f] text-[#c8b88f]" /> {vendor.rating}
                  </span>
                </TD>
                <TD>
                  <GenericStatusBadge status={vendor.status} />
                </TD>
                <TD>
                  <RowActions>
                    {can('vendors.write') ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Edit ${vendor.name}`}
                        onClick={() => {
                          setEditing(vendor);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                    <ButtonLink to={`/vendors/${vendor.id}`} size="sm" variant="ghost" aria-label={`Open ${vendor.name}`}>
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
          icon={<Truck className="h-5 w-5" />}
          title={hasFilters ? 'No vendors match these filters' : 'No vendors yet'}
          description={hasFilters ? 'Try a different category, status or search term.' : 'Add your trusted suppliers to assign them to events and track spend.'}
          action={
            can('vendors.write') ? (
              <Button onClick={() => { setEditing(null); setFormOpen(true); }} icon={<Plus className="h-3.5 w-3.5" />}>
                Add vendor
              </Button>
            ) : null
          }
        />
      )}

      <VendorFormModal open={formOpen} onClose={() => setFormOpen(false)} vendor={editing} />
    </Page>
  );
}
