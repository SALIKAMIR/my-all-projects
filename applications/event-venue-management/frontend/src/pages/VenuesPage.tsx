import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Building2, MapPin, Pencil, Plus, Users } from 'lucide-react';
import { VenueStatusBadge } from '../design-system/Badge';
import { Button, ButtonLink } from '../design-system/Button';
import { FilterBar, FilterSelect, ResetFiltersButton, SearchInput } from '../design-system/Filters';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Pagination } from '../design-system/Table';
import { Page } from '../components/Page';
import { VenueFormModal } from '../components/VenueFormModal';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../providers/AuthProvider';
import { ApiError } from '../services/api';
import { VENUE_TYPES, venuesApi } from '../services/venues';
import type { Venue } from '../types';
import { money, number, titleCase } from '../utils/format';

export default function VenuesPage() {
  const { can, organization } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [minCapacity, setMinCapacity] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Venue | null>(null);
  const debounced = useDebounce(search, 300);
  const currency = organization?.currency ?? 'USD';

  const query = useQuery({
    queryKey: ['venues', { q: debounced, status, type, minCapacity, page }],
    queryFn: () =>
      venuesApi.list({
        q: debounced,
        status: status || undefined,
        venueType: type || undefined,
        minCapacity: minCapacity ? Number(minCapacity) : undefined,
        page,
        pageSize: 9,
      }),
  });

  useEffect(() => setPage(1), [debounced, status, type, minCapacity]);

  const hasFilters = Boolean(search || status || type || minCapacity);

  return (
    <Page>
      <PageHeader
        eyebrow="Manage"
        title="Venues"
        description="The spaces you operate — capacity, pricing, maintenance windows and availability."
        actions={
          can('venues.write') ? (
            <Button
              variant="primary"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Add venue
            </Button>
          ) : null
        }
      />

      <FilterBar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, city or address…" ariaLabel="Search venues" />
        <FilterSelect
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'MAINTENANCE', label: 'Maintenance' },
            { value: 'INACTIVE', label: 'Inactive' },
            { value: 'ARCHIVED', label: 'Archived' },
          ]}
        />
        <FilterSelect
          label="Type"
          value={type}
          onChange={setType}
          options={[{ value: '', label: 'All types' }, ...VENUE_TYPES.map((item) => ({ value: item, label: titleCase(item) }))]}
        />
        <FilterSelect
          label="Capacity"
          value={minCapacity}
          onChange={setMinCapacity}
          options={[
            { value: '', label: 'Any capacity' },
            { value: '50', label: '50+' },
            { value: '150', label: '150+' },
            { value: '300', label: '300+' },
            { value: '600', label: '600+' },
          ]}
        />
        <ResetFiltersButton show={hasFilters} onClick={() => { setSearch(''); setStatus(''); setType(''); setMinCapacity(''); }} />
      </FilterBar>

      {query.isLoading ? (
        <LoadingBlock rows={6} />
      ) : query.isError ? (
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load venues'} onRetry={() => query.refetch()} />
      ) : query.data && query.data.items.length > 0 ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {query.data.items.map((venue) => (
              <article key={venue.id} className="card-surface group flex flex-col overflow-hidden transition-shadow duration-300 hover:shadow-lift">
                <div className="relative h-32 overflow-hidden bg-[#e9e5de]">
                  {venue.imageUrl ? (
                    <img src={venue.imageUrl} alt={venue.name} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                  ) : (
                    <div className="grid h-full w-full place-items-center bg-[radial-gradient(circle_at_30%_20%,#f7f5f1,transparent_60%)]">
                      <Building2 className="h-7 w-7 text-[#b8b1a4]" strokeWidth={1.25} />
                    </div>
                  )}
                  <div className="absolute left-3 top-3 flex gap-1.5">
                    <VenueStatusBadge status={venue.status} />
                  </div>
                  <span className="absolute right-3 top-3 rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-ink backdrop-blur">
                    {titleCase(venue.venueType)}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/venues/${venue.id}`} className="text-[15px] font-medium leading-snug text-ink hover:underline">
                      {venue.name}
                    </Link>
                    {can('venues.write') ? (
                      <button
                        type="button"
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-faint transition-colors hover:bg-subtle hover:text-ink"
                        onClick={() => {
                          setEditing(venue);
                          setFormOpen(true);
                        }}
                        aria-label={`Edit ${venue.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-[11.5px] text-faint">
                    <MapPin className="h-3 w-3" /> {[venue.city, venue.country].filter(Boolean).join(', ') || 'Location not recorded'}
                  </p>
                  <p className="mt-2 line-clamp-2 text-[12px] leading-relaxed text-muted">
                    {venue.description || 'No description captured yet.'}
                  </p>
                  <div className="mt-auto grid grid-cols-3 gap-2 border-t border-line pt-3 text-[11px]">
                    <div>
                      <p className="text-faint">Capacity</p>
                      <p className="mt-0.5 font-medium tabular-nums text-ink">{number(venue.capacity)}</p>
                    </div>
                    <div>
                      <p className="text-faint">Day rate</p>
                      <p className="mt-0.5 font-medium tabular-nums text-ink">{money(venue.pricePerDay, currency, { compact: true })}</p>
                    </div>
                    <div>
                      <p className="text-faint">Bookings</p>
                      <p className="mt-0.5 font-medium tabular-nums text-ink">{venue._count?.bookings ?? 0}</p>
                    </div>
                  </div>
                  {venue.status === 'MAINTENANCE' && venue.maintenanceNote ? (
                    <p className="mt-3 rounded-md bg-[#f5eee0] px-2.5 py-1.5 text-[10.5px] leading-snug text-[#8a6c33]">{venue.maintenanceNote}</p>
                  ) : null}
                  <ButtonLink to={`/venues/${venue.id}`} size="sm" variant="ghost" className="mt-3 w-full justify-between">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3 w-3" /> View venue
                    </span>
                    <span aria-hidden>→</span>
                  </ButtonLink>
                </div>
              </article>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <p className="text-[12px] text-muted">
              {query.data.total} venue{query.data.total === 1 ? '' : 's'}
            </p>
            <Pagination page={page} pageSize={9} total={query.data.total} onPageChange={setPage} label="venues" />
          </div>
        </>
      ) : (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title={hasFilters ? 'No venues match these filters' : 'No venues yet'}
          description={hasFilters ? 'Adjust the filters to see more spaces.' : 'Add the spaces you operate to start taking bookings.'}
          action={
            can('venues.write') ? (
              <Button onClick={() => { setEditing(null); setFormOpen(true); }} icon={<Plus className="h-3.5 w-3.5" />}>
                Add venue
              </Button>
            ) : null
          }
        />
      )}

      <VenueFormModal open={formOpen} onClose={() => setFormOpen(false)} venue={editing} />
    </Page>
  );
}
