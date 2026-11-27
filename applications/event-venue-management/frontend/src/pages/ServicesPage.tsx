import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge } from '../design-system/Badge';
import { Button } from '../design-system/Button';
import { Card, CardBody, CardHeader } from '../design-system/Card';
import { Field, FormGrid, Input, Select, Textarea } from '../design-system/Field';
import { ConfirmDialog, Modal } from '../design-system/Modal';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Tabs } from '../design-system/Tabs';
import { TBody, TD, TH, THead, TableShell, TR } from '../design-system/Table';
import { Page } from '../components/Page';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { catalogApi, type PackageInput, type ServiceInput } from '../services/catalog';
import type { Package, Service } from '../types';
import { money, number, titleCase } from '../utils/format';

const SERVICE_CATEGORIES = ['VENUE', 'CATERING', 'DECOR', 'AUDIOVISUAL', 'ENTERTAINMENT', 'STAFFING', 'LOGISTICS', 'DESIGN', 'GENERAL'];

export default function ServicesPage() {
  const { can, organization } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('services');
  const currency = organization?.currency ?? 'USD';

  const services = useQuery({ queryKey: ['services'], queryFn: () => catalogApi.services({ pageSize: 100 }) });
  const packages = useQuery({ queryKey: ['packages'], queryFn: () => catalogApi.packages() });

  const [serviceOpen, setServiceOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [serviceDraft, setServiceDraft] = useState({ name: '', category: 'GENERAL', unit: 'unit', unitPrice: '', taxRate: '', description: '', active: true });

  const [packageOpen, setPackageOpen] = useState(false);
  const [editingPackage, setEditingPackage] = useState<Package | null>(null);
  const [packageDraft, setPackageDraft] = useState<PackageInput>({ name: '', description: '', price: 0, taxRate: 0, active: true, items: [] });
  const [deletePackage, setDeletePackage] = useState<Package | null>(null);
  const [archiveService, setArchiveService] = useState<Service | null>(null);

  useEffect(() => {
    if (!serviceOpen) return;
    setServiceDraft(
      editingService
        ? {
            name: editingService.name,
            category: editingService.category,
            unit: editingService.unit,
            unitPrice: String(editingService.unitPrice),
            taxRate: String(editingService.taxRate),
            description: editingService.description ?? '',
            active: editingService.active,
          }
        : { name: '', category: 'GENERAL', unit: 'unit', unitPrice: '', taxRate: '', description: '', active: true },
    );
  }, [serviceOpen, editingService]);

  useEffect(() => {
    if (!packageOpen) return;
    setPackageDraft(
      editingPackage
        ? {
            name: editingPackage.name,
            description: editingPackage.description ?? '',
            price: Number(editingPackage.price),
            taxRate: Number(editingPackage.taxRate),
            active: editingPackage.active,
            items: editingPackage.items.map((item) => ({
              serviceId: item.serviceId ?? null,
              label: item.label,
              quantity: item.quantity,
              unitPrice: Number(item.unitPrice),
            })),
          }
        : { name: '', description: '', price: 0, taxRate: 0, active: true, items: [] },
    );
  }, [packageOpen, editingPackage]);

  const saveService = useMutation({
    mutationFn: (body: ServiceInput) => (editingService ? catalogApi.updateService(editingService.id, body) : catalogApi.createService(body)),
    onSuccess: () => {
      toast.success(editingService ? 'Service updated' : 'Service added');
      queryClient.invalidateQueries({ queryKey: ['services'] });
      setServiceOpen(false);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save the service'),
  });

  const removeService = useMutation({
    mutationFn: (id: string) => catalogApi.archiveService(id),
    onSuccess: () => {
      toast.success('Service archived');
      queryClient.invalidateQueries({ queryKey: ['services'] });
      setArchiveService(null);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not archive the service'),
  });

  const savePackage = useMutation({
    mutationFn: (body: PackageInput) => (editingPackage ? catalogApi.updatePackage(editingPackage.id, body) : catalogApi.createPackage(body)),
    onSuccess: () => {
      toast.success(editingPackage ? 'Package updated' : 'Package added');
      queryClient.invalidateQueries({ queryKey: ['packages'] });
      setPackageOpen(false);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save the package'),
  });

  const removePackage = useMutation({
    mutationFn: (id: string) => catalogApi.deletePackage(id),
    onSuccess: (data) => {
      toast.success(data?.archived ? 'Package archived (it is linked to events)' : 'Package deleted');
      queryClient.invalidateQueries({ queryKey: ['packages'] });
      setDeletePackage(null);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not delete the package'),
  });

  const packageTotal = packageDraft.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

  return (
    <Page>
      <PageHeader
        eyebrow="Catalogue"
        title="Services & packages"
        description="The sellable building blocks behind every quotation — priced once, reused everywhere."
        actions={
          can('catalog.write') ? (
            <Button
              variant="primary"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                if (tab === 'services') {
                  setEditingService(null);
                  setServiceOpen(true);
                } else {
                  setEditingPackage(null);
                  setPackageOpen(true);
                }
              }}
            >
              {tab === 'services' ? 'Add service' : 'Add package'}
            </Button>
          ) : null
        }
      />

      <Tabs
        items={[
          { value: 'services', label: 'Services', count: services.data?.total },
          { value: 'packages', label: 'Packages', count: packages.data?.total },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'services' ? (
        services.isLoading ? (
          <LoadingBlock rows={6} />
        ) : services.isError ? (
          <ErrorState message="Could not load services" onRetry={() => services.refetch()} />
        ) : services.data && services.data.items.length > 0 ? (
          <TableShell>
            <THead>
              <tr>
                <TH>Service</TH>
                <TH>Category</TH>
                <TH>Unit price</TH>
                <TH>Unit</TH>
                <TH>Tax</TH>
                <TH>Status</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {services.data.items.map((service) => (
                <TR key={service.id}>
                  <TD>
                    <p className="font-medium text-ink">{service.name}</p>
                    {service.description ? <p className="mt-0.5 max-w-[320px] truncate text-[11px] text-faint">{service.description}</p> : null}
                  </TD>
                  <TD>
                    <Badge tone="outline">{titleCase(service.category)}</Badge>
                  </TD>
                  <TD className="text-[12px] tabular-nums text-ink">{money(service.unitPrice, currency)}</TD>
                  <TD className="text-[12px] text-muted">{titleCase(service.unit)}</TD>
                  <TD className="text-[12px] tabular-nums text-muted">{Number(service.taxRate)}%</TD>
                  <TD>
                    <Badge tone={service.active ? 'positive' : 'outline'} dot>
                      {service.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </TD>
                  <TD>
                    <div className="flex items-center justify-end gap-1">
                      {can('catalog.write') ? (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Edit ${service.name}`}
                            onClick={() => {
                              setEditingService(service);
                              setServiceOpen(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="ghost" aria-label={`Archive ${service.name}`} onClick={() => setArchiveService(service)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableShell>
        ) : (
          <EmptyState icon={<Layers className="h-5 w-5" />} title="No services yet" description="Add the individual services you sell to build packages and quotes." />
        )
      ) : packages.isLoading ? (
        <LoadingBlock rows={5} />
      ) : packages.isError ? (
        <ErrorState message="Could not load packages" onRetry={() => packages.refetch()} />
      ) : packages.data && packages.data.items.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {packages.data.items.map((pkg) => (
            <Card key={pkg.id} className="flex flex-col">
              <CardHeader
                title={pkg.name}
                subtitle={`${pkg.items.length} component${pkg.items.length === 1 ? '' : 's'}`}
                action={<Badge tone={pkg.active ? 'positive' : 'outline'} dot>{pkg.active ? 'Active' : 'Inactive'}</Badge>}
              />
              <CardBody className="flex-1 space-y-3">
                {pkg.description ? <p className="text-[12px] leading-relaxed text-muted">{pkg.description}</p> : null}
                <ul className="space-y-1.5">
                  {pkg.items.slice(0, 4).map((item, index) => (
                    <li key={item.id ?? index} className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="text-muted">
                        {item.quantity > 1 ? `${item.quantity} × ` : ''}
                        {item.label}
                      </span>
                      <span className="tabular-nums text-faint">{money(item.quantity * Number(item.unitPrice), currency, { compact: true })}</span>
                    </li>
                  ))}
                  {pkg.items.length > 4 ? <li className="text-[11px] text-faint">+{pkg.items.length - 4} more</li> : null}
                </ul>
                <div className="flex items-end justify-between border-t border-line pt-3">
                  <div>
                    <p className="text-[10.5px] uppercase tracking-[0.09em] text-faint">Package price</p>
                    <p className="mt-0.5 font-display text-[22px] text-ink">{money(pkg.price, currency, { decimals: false })}</p>
                  </div>
                  {can('catalog.write') ? (
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Edit ${pkg.name}`}
                        onClick={() => {
                          setEditingPackage(pkg);
                          setPackageOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" aria-label={`Delete ${pkg.name}`} onClick={() => setDeletePackage(pkg)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState icon={<Boxes className="h-5 w-5" />} title="No packages yet" description="Bundle services into a priced package for faster proposals." />
      )}

      <Modal
        open={serviceOpen}
        onClose={() => setServiceOpen(false)}
        title={editingService ? `Edit ${editingService.name}` : 'Add service'}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setServiceOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={saveService.isPending}
              disabled={serviceDraft.name.trim().length < 2 || serviceDraft.unitPrice === ''}
              onClick={() =>
                saveService.mutate({
                  name: serviceDraft.name.trim(),
                  category: serviceDraft.category,
                  unit: serviceDraft.unit.trim() || 'unit',
                  unitPrice: Number(serviceDraft.unitPrice || 0),
                  taxRate: Number(serviceDraft.taxRate || 0),
                  description: serviceDraft.description.trim() || null,
                  active: serviceDraft.active,
                })
              }
            >
              Save service
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="Service name" required>
            <Input value={serviceDraft.name} onChange={(event) => setServiceDraft((draft) => ({ ...draft, name: event.target.value }))} placeholder="Full-day AV production" />
          </Field>
          <FormGrid columns={3}>
            <Field label="Category">
              <Select value={serviceDraft.category} onChange={(event) => setServiceDraft((draft) => ({ ...draft, category: event.target.value }))}>
                {SERVICE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {titleCase(category)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Unit price" required>
              <Input type="number" min={0} step="0.01" value={serviceDraft.unitPrice} onChange={(event) => setServiceDraft((draft) => ({ ...draft, unitPrice: event.target.value }))} />
            </Field>
            <Field label="Unit">
              <Input value={serviceDraft.unit} onChange={(event) => setServiceDraft((draft) => ({ ...draft, unit: event.target.value }))} placeholder="day" />
            </Field>
          </FormGrid>
          <FormGrid>
            <Field label="Tax rate %">
              <Input type="number" min={0} max={100} value={serviceDraft.taxRate} onChange={(event) => setServiceDraft((draft) => ({ ...draft, taxRate: event.target.value }))} />
            </Field>
            <Field label="Availability">
              <Select value={serviceDraft.active ? 'active' : 'inactive'} onChange={(event) => setServiceDraft((draft) => ({ ...draft, active: event.target.value === 'active' }))}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </Field>
          </FormGrid>
          <Field label="Description">
            <Textarea rows={2} value={serviceDraft.description} onChange={(event) => setServiceDraft((draft) => ({ ...draft, description: event.target.value }))} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={packageOpen}
        onClose={() => setPackageOpen(false)}
        size="lg"
        title={editingPackage ? `Edit ${editingPackage.name}` : 'Add package'}
        description="Components are a proposal aid — the package price is what you quote."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setPackageOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={savePackage.isPending}
              disabled={packageDraft.name.trim().length < 2}
              onClick={() => savePackage.mutate({ ...packageDraft, name: packageDraft.name.trim(), description: packageDraft.description?.trim() || null })}
            >
              Save package
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <FormGrid>
            <Field label="Package name" required>
              <Input value={packageDraft.name} onChange={(event) => setPackageDraft((draft) => ({ ...draft, name: event.target.value }))} placeholder="Signature wedding" />
            </Field>
            <Field label="Package price">
              <Input type="number" min={0} step="0.01" value={packageDraft.price} onChange={(event) => setPackageDraft((draft) => ({ ...draft, price: Number(event.target.value) }))} />
            </Field>
          </FormGrid>
          <Field label="Description">
            <Textarea rows={2} value={packageDraft.description ?? ''} onChange={(event) => setPackageDraft((draft) => ({ ...draft, description: event.target.value }))} />
          </Field>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11.5px] font-medium text-ink">Components</p>
              <Button
                size="sm"
                variant="ghost"
                icon={<Plus className="h-3 w-3" />}
                onClick={() => setPackageDraft((draft) => ({ ...draft, items: [...draft.items, { label: '', quantity: 1, unitPrice: 0, serviceId: null }] }))}
              >
                Add row
              </Button>
            </div>
            <div className="space-y-2">
              {packageDraft.items.length === 0 ? <p className="text-[11.5px] text-faint">No components yet.</p> : null}
              {packageDraft.items.map((item, index) => (
                <div key={index} className="grid grid-cols-[1fr_64px_96px_28px] items-center gap-2">
                  <Input
                    placeholder="Component label"
                    value={item.label}
                    onChange={(event) =>
                      setPackageDraft((draft) => ({
                        ...draft,
                        items: draft.items.map((row, rowIndex) => (rowIndex === index ? { ...row, label: event.target.value } : row)),
                      }))
                    }
                  />
                  <Input
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(event) =>
                      setPackageDraft((draft) => ({
                        ...draft,
                        items: draft.items.map((row, rowIndex) => (rowIndex === index ? { ...row, quantity: Number(event.target.value) } : row)),
                      }))
                    }
                  />
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(event) =>
                      setPackageDraft((draft) => ({
                        ...draft,
                        items: draft.items.map((row, rowIndex) => (rowIndex === index ? { ...row, unitPrice: Number(event.target.value) } : row)),
                      }))
                    }
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Remove component"
                    onClick={() => setPackageDraft((draft) => ({ ...draft, items: draft.items.filter((_, rowIndex) => rowIndex !== index) }))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
            <p className="mt-2 text-right text-[11.5px] text-faint">Components total {money(packageTotal, currency)}</p>
          </div>
          <FormGrid>
            <Field label="Tax rate %">
              <Input type="number" min={0} max={100} value={packageDraft.taxRate} onChange={(event) => setPackageDraft((draft) => ({ ...draft, taxRate: Number(event.target.value) }))} />
            </Field>
            <Field label="Availability">
              <Select value={packageDraft.active ? 'active' : 'inactive'} onChange={(event) => setPackageDraft((draft) => ({ ...draft, active: event.target.value === 'active' }))}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </Field>
          </FormGrid>
          <p className="text-[11px] text-faint">{number(packageDraft.items.length)} component{packageDraft.items.length === 1 ? '' : 's'} included.</p>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveService)}
        onClose={() => setArchiveService(null)}
        onConfirm={() => archiveService && removeService.mutate(archiveService.id)}
        loading={removeService.isPending}
        title="Archive this service?"
        description="It will no longer be selectable for new packages or quotes. Existing records are untouched."
        confirmLabel="Archive service"
        tone="danger"
      />
      <ConfirmDialog
        open={Boolean(deletePackage)}
        onClose={() => setDeletePackage(null)}
        onConfirm={() => deletePackage && removePackage.mutate(deletePackage.id)}
        loading={removePackage.isPending}
        title="Delete this package?"
        description="Packages already linked to events are archived instead of deleted."
        confirmLabel="Delete package"
        tone="danger"
      />
    </Page>
  );
}
