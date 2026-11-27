import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Building, ChevronRight, Mail, Pencil, Plus, Users } from 'lucide-react';
import { Badge } from '../design-system/Badge';
import { Button, ButtonLink } from '../design-system/Button';
import { FilterBar, FilterSelect, ResetFiltersButton, SearchInput } from '../design-system/Filters';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Pagination, RowActions, TBody, TD, TH, THead, TableShell, TR } from '../design-system/Table';
import { Page } from '../components/Page';
import { ClientFormModal } from '../components/ClientFormModal';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../providers/AuthProvider';
import { ApiError } from '../services/api';
import { CLIENT_CATEGORIES, clientsApi } from '../services/clients';
import type { Client } from '../types';
import { formatDate, money, titleCase } from '../utils/format';

export default function ClientsPage() {
  const { can, organization } = useAuth();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const debounced = useDebounce(search, 300);
  const currency = organization?.currency ?? 'USD';

  const query = useQuery({
    queryKey: ['clients', { q: debounced, category, page }],
    queryFn: () => clientsApi.list({ q: debounced, category: category || undefined, page, pageSize: 12 }),
  });

  useEffect(() => setPage(1), [debounced, category]);

  const hasFilters = Boolean(search || category);

  return (
    <Page>
      <PageHeader
        eyebrow="Relations"
        title="Clients"
        description="The companies and people you produce for — history, contacts and outstanding business."
        actions={
          can('clients.write') ? (
            <Button
              variant="primary"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Add client
            </Button>
          ) : null
        }
      />

      <FilterBar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, company, email…" ariaLabel="Search clients" />
        <FilterSelect
          label="Category"
          value={category}
          onChange={setCategory}
          options={[{ value: '', label: 'All categories' }, ...CLIENT_CATEGORIES.map((item) => ({ value: item, label: titleCase(item) }))]}
        />
        <ResetFiltersButton show={hasFilters} onClick={() => { setSearch(''); setCategory(''); }} />
      </FilterBar>

      {query.isLoading ? (
        <LoadingBlock rows={6} />
      ) : query.isError ? (
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load clients'} onRetry={() => query.refetch()} />
      ) : query.data && query.data.items.length > 0 ? (
        <TableShell footer={<Pagination page={page} pageSize={12} total={query.data.total} onPageChange={setPage} label="clients" />}>
          <THead>
            <tr>
              <TH>Client</TH>
              <TH>Category</TH>
              <TH>Contact</TH>
              <TH>Location</TH>
              <TH>Events</TH>
              <TH>Business</TH>
              <TH>Since</TH>
              <TH className="text-right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {query.data.items.map((client) => (
              <TR key={client.id}>
                <TD>
                  <Link to={`/clients/${client.id}`} className="group block max-w-[240px]">
                    <p className="truncate font-medium text-ink group-hover:underline">{client.name}</p>
                    <p className="truncate text-[11px] text-faint">{client.company ?? 'Individual client'}</p>
                  </Link>
                </TD>
                <TD>
                  <Badge tone="outline">{titleCase(client.category)}</Badge>
                </TD>
                <TD className="text-[12px] text-muted">
                  {client.email ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-3 w-3 text-faint" /> {client.email}
                    </span>
                  ) : (
                    client.phone ?? '—'
                  )}
                </TD>
                <TD className="text-[12px] text-muted">{[client.city, client.country].filter(Boolean).join(', ') || '—'}</TD>
                <TD className="text-[12px] tabular-nums text-muted">{client._count?.events ?? 0}</TD>
                <TD className="text-[12px] tabular-nums text-ink">
                  {client.totalBusiness !== undefined ? money(client.totalBusiness, currency, { compact: true }) : '—'}
                </TD>
                <TD className="whitespace-nowrap text-[12px] text-faint">{formatDate(client.createdAt, 'short')}</TD>
                <TD>
                  <RowActions>
                    {can('clients.write') ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Edit ${client.name}`}
                        onClick={() => {
                          setEditing(client);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                    <ButtonLink to={`/clients/${client.id}`} size="sm" variant="ghost" aria-label={`Open ${client.name}`}>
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
          icon={hasFilters ? <Users className="h-5 w-5" /> : <Building className="h-5 w-5" />}
          title={hasFilters ? 'No clients match these filters' : 'No clients yet'}
          description={hasFilters ? 'Try a different category or search term.' : 'Add the clients you produce for to build a shared history.'}
          action={
            can('clients.write') ? (
              <Button onClick={() => { setEditing(null); setFormOpen(true); }} icon={<Plus className="h-3.5 w-3.5" />}>
                Add client
              </Button>
            ) : null
          }
        />
      )}

      <ClientFormModal open={formOpen} onClose={() => setFormOpen(false)} client={editing} />
    </Page>
  );
}
