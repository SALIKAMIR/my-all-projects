import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Building2, IndianRupee, MapPin } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { formatCurrency, parseCurrency } from '@/lib/format';
import {
  COUNTRY_OPTIONS,
  DEFAULT_COUNTRY,
  isIndia,
  isValidPinCode,
  stateCodeFor,
  stateNameForCode,
  stateOptionsFor,
} from '@/lib/geo';
import type { ProjectSummary } from '@/lib/types';
import { Button, Field, Input, Select, Textarea } from '@/components/ui/primitives';
import { Combobox } from '@/components/ui/combobox';
import { Modal } from '@/components/ui/overlay';

const PROJECT_TYPES = [
  { value: 'building', label: 'Building' },
  { value: 'infrastructure', label: 'Infrastructure' },
  { value: 'industrial', label: 'Industrial' },
  { value: 'fitout', label: 'Interior fit-out' },
  { value: 'mixed', label: 'Mixed-use development' },
];

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'];

interface FormState {
  name: string;
  code: string;
  clientName: string;
  description: string;
  projectType: string;
  country: string;
  state: string;
  district: string;
  city: string;
  pinCode: string;
  siteAddress: string;
  siteGstin: string;
  startDate: string;
  plannedEndDate: string;
  contractValue: string;
  approvedBudget: string;
  priority: string;
  status: string;
  currency: string;
}

const EMPTY_FORM: FormState = {
  name: '',
  code: '',
  clientName: '',
  description: '',
  projectType: 'building',
  country: DEFAULT_COUNTRY,
  state: '',
  district: '',
  city: '',
  pinCode: '',
  siteAddress: '',
  siteGstin: '',
  startDate: '',
  plannedEndDate: '',
  contractValue: '',
  approvedBudget: '',
  priority: 'medium',
  status: 'planning',
  currency: 'INR',
};

function payloadFrom(form: FormState) {
  return {
    name: form.name.trim(),
    code: form.code.trim().toUpperCase(),
    clientName: form.clientName.trim() || null,
    description: form.description.trim() || null,
    projectType: form.projectType,
    country: form.country.trim() || DEFAULT_COUNTRY,
    stateCode: stateCodeFor(form.country, form.state) ?? (form.state.trim() || null),
    district: form.district.trim() || null,
    city: form.city.trim() || null,
    pinCode: form.pinCode.trim() || null,
    siteAddress: form.siteAddress.trim() || null,
    siteGstin: form.siteGstin.trim().toUpperCase() || null,
    startDate: form.startDate || null,
    plannedEndDate: form.plannedEndDate || null,
    contractValue: parseCurrency(form.contractValue),
    approvedBudget: parseCurrency(form.approvedBudget),
    priority: form.priority,
    status: form.status,
    currency: form.currency,
  };
}

function validate(form: FormState): string | null {
  if (form.name.trim().length < 2) return 'Project name is required.';
  if (form.code.trim().length < 2) return 'Project code is required.';
  if (isIndia(form.country) && form.pinCode.trim() && !isValidPinCode(form.pinCode)) {
    return 'Indian PIN codes are six digits and cannot start with zero.';
  }
  if (form.startDate && form.plannedEndDate && form.plannedEndDate < form.startDate) {
    return 'Planned completion must be on or after the start date.';
  }
  return null;
}

function LocationFields({ form, setForm }: { form: FormState; setForm: (next: FormState) => void }) {
  const states = stateOptionsFor(form.country);
  return (
    <div className="grid gap-3.5 sm:grid-cols-2">
      <Field label="Country" hint="Search the full country list, or type one.">
        <Combobox
          value={form.country}
          onChange={(country) => setForm({ ...form, country, state: country === form.country ? form.state : '' })}
          options={COUNTRY_OPTIONS}
          placeholder="Search countries…"
          ariaLabel="Country"
          allowCustom
        />
      </Field>
      <Field label={isIndia(form.country) ? 'State / Union Territory' : 'State / Province'}>
        {states.length ? (
          <Combobox
            value={form.state}
            onChange={(state) => setForm({ ...form, state })}
            options={states}
            placeholder="Search states and UTs…"
            ariaLabel="State or union territory"
          />
        ) : (
          <Input value={form.state} onChange={(event) => setForm({ ...form, state: event.target.value })} placeholder="State or province" />
        )}
      </Field>
      <Field label="District">
        <Input value={form.district} onChange={(event) => setForm({ ...form, district: event.target.value })} placeholder="District" />
      </Field>
      <Field label="City / Town">
        <Input value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} placeholder="City" />
      </Field>
      <Field label="PIN code" hint={isIndia(form.country) ? 'Six digits, for example 411001.' : 'Postal code'}>
        <Input
          value={form.pinCode}
          onChange={(event) => setForm({ ...form, pinCode: event.target.value.replace(/[^0-9]/g, '').slice(0, 6) })}
          inputMode="numeric"
          placeholder={isIndia(form.country) ? '411001' : 'Postal code'}
        />
      </Field>
      <Field label="Site GSTIN" hint="Optional. Recorded for place-of-supply and invoicing context.">
        <Input
          value={form.siteGstin}
          onChange={(event) => setForm({ ...form, siteGstin: event.target.value.toUpperCase().slice(0, 15) })}
          placeholder="27ABCDE1234F1Z5"
        />
      </Field>
      <Field label="Full site address" className="sm:col-span-2">
        <Textarea
          rows={2}
          value={form.siteAddress}
          onChange={(event) => setForm({ ...form, siteAddress: event.target.value })}
          placeholder="Plot, street, area, landmark"
        />
      </Field>
    </div>
  );
}

export function CreateProjectModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (project: ProjectSummary) => void;
}) {
  const [form, setForm] = useState<FormState>({ ...EMPTY_FORM });
  const [error, setError] = useState<string | null>(null);

  const contract = useMemo(() => parseCurrency(form.contractValue), [form.contractValue]);
  const budget = useMemo(() => parseCurrency(form.approvedBudget), [form.approvedBudget]);

  const mutation = useMutation({
    mutationFn: () => api.post<{ project: ProjectSummary }>('/api/projects', payloadFrom(form)),
    onSuccess: (data) => onCreated(data.project),
    onError: (err) => setError(errorMessage(err)),
  });

  const submit = () => {
    setError(null);
    const problem = validate(form);
    if (problem) {
      setError(problem);
      return;
    }
    mutation.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create project"
      description="The project is written to the database first; the portfolio only updates after the server confirms it."
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={mutation.isPending} onClick={submit}>
            Create project
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {error ? <p role="alert" className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}

        <section className="space-y-3">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            <Building2 className="h-3.5 w-3.5" /> Project details
          </p>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Project name" required>
              <Input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="e.g. Riverside Residences"
                required
              />
            </Field>
            <Field label="Project code" required hint="Unique within this company.">
              <Input
                value={form.code}
                onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })}
                placeholder="RVR-01"
                required
              />
            </Field>
            <Field label="Client or owner">
              <Input value={form.clientName} onChange={(event) => setForm({ ...form, clientName: event.target.value })} />
            </Field>
            <Field label="Project type">
              <Select value={form.projectType} onChange={(event) => setForm({ ...form, projectType: event.target.value })}>
                {PROJECT_TYPES.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                <option value="planning">Planning</option>
                <option value="active">Active</option>
              </Select>
            </Field>
            <Field label="Priority">
              <Select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </Select>
            </Field>
            <Field label="Start date">
              <Input type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} />
            </Field>
            <Field label="Expected completion">
              <Input type="date" value={form.plannedEndDate} onChange={(event) => setForm({ ...form, plannedEndDate: event.target.value })} />
            </Field>
          </div>
          <Field label="Description">
            <Textarea rows={2} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Scope, built-up area, key deliverables" />
          </Field>
        </section>

        <section className="space-y-3 border-t border-hairline/70 pt-3">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            <MapPin className="h-3.5 w-3.5" /> Location
          </p>
          <LocationFields form={form} setForm={setForm} />
        </section>

        <section className="space-y-3 border-t border-hairline/70 pt-3">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            <IndianRupee className="h-3.5 w-3.5" /> Commercials
          </p>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Currency">
              <Select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>
                {CURRENCIES.map((code) => (
                  <option key={code} value={code}>{code}</option>
                ))}
              </Select>
            </Field>
            <div className="hidden sm:block" />
            <Field
              label="Contract value"
              hint={contract ? `Reads as ${formatCurrency(contract, form.currency, true)}` : 'Enter 12500000, 1.25 Cr or ₹1,25,00,000.'}
            >
              <Input
                value={form.contractValue}
                onChange={(event) => setForm({ ...form, contractValue: event.target.value })}
                inputMode="decimal"
                placeholder="1.25 Cr"
              />
            </Field>
            <Field
              label="Approved budget"
              hint={budget ? `Reads as ${formatCurrency(budget, form.currency, true)}` : 'Enter 7500000, 75 Lakh or ₹75,00,000.'}
            >
              <Input
                value={form.approvedBudget}
                onChange={(event) => setForm({ ...form, approvedBudget: event.target.value })}
                inputMode="decimal"
                placeholder="75 Lakh"
              />
            </Field>
          </div>
          <p className="text-[10px] leading-relaxed text-ink-faint">
            Amounts are stored as numbers, never as formatted text. Indian grouping and lakh/crore shorthand are applied only for display.
          </p>
        </section>
      </form>
    </Modal>
  );
}

export function EditProjectModal({
  open,
  project,
  onClose,
  onSaved,
}: {
  open: boolean;
  project: ProjectSummary;
  onClose: () => void;
  onSaved: (project: ProjectSummary) => void;
}) {
  const [form, setForm] = useState<FormState>({
    name: project.name,
    code: project.code,
    clientName: project.client_name ?? '',
    description: project.description ?? '',
    projectType: project.project_type,
    country: project.country ?? DEFAULT_COUNTRY,
    state: stateNameForCode(project.state_code),
    district: project.district ?? '',
    city: project.city ?? '',
    pinCode: project.pin_code ?? '',
    siteAddress: project.site_address ?? '',
    siteGstin: project.site_gstin ?? '',
    startDate: project.start_date ?? '',
    plannedEndDate: project.planned_end_date ?? '',
    contractValue: String(project.contract_value ?? ''),
    approvedBudget: String(project.approved_budget ?? ''),
    priority: project.priority,
    status: project.status,
    currency: project.currency || 'INR',
  });
  const [error, setError] = useState<string | null>(null);

  const contract = useMemo(() => parseCurrency(form.contractValue), [form.contractValue]);
  const budget = useMemo(() => parseCurrency(form.approvedBudget), [form.approvedBudget]);

  const mutation = useMutation({
    mutationFn: () => api.patch<{ project: ProjectSummary }>(`/api/projects/${project.id}`, payloadFrom(form)),
    onSuccess: (data) => onSaved(data.project),
    onError: (err) => setError(errorMessage(err)),
  });

  const submit = () => {
    setError(null);
    const problem = validate(form);
    if (problem) {
      setError(problem);
      return;
    }
    mutation.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit project"
      description="Changes are validated and persisted by the server before this panel closes."
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={mutation.isPending} onClick={submit}>Save changes</Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <p role="alert" className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Project name" required>
            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label="Project code" required>
            <Input value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} />
          </Field>
          <Field label="Client or owner">
            <Input value={form.clientName} onChange={(event) => setForm({ ...form, clientName: event.target.value })} />
          </Field>
          <Field label="Project type">
            <Select value={form.projectType} onChange={(event) => setForm({ ...form, projectType: event.target.value })}>
              {PROJECT_TYPES.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Status" hint="Only valid lifecycle transitions are accepted.">
            <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
              {['planning', 'active', 'on_hold', 'delayed', 'completed', 'cancelled', 'archived'].map((option) => (
                <option key={option} value={option}>{option.replace('_', ' ')}</option>
              ))}
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>
              {['low', 'medium', 'high', 'critical'].map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </Select>
          </Field>
          <Field label="Start date">
            <Input type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} />
          </Field>
          <Field label="Expected completion">
            <Input type="date" value={form.plannedEndDate} onChange={(event) => setForm({ ...form, plannedEndDate: event.target.value })} />
          </Field>
          <Field label="Currency">
            <Select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>
              {CURRENCIES.map((code) => (
                <option key={code} value={code}>{code}</option>
              ))}
            </Select>
          </Field>
          <div className="hidden sm:block" />
          <Field label="Contract value" hint={contract ? `Reads as ${formatCurrency(contract, form.currency, true)}` : undefined}>
            <Input value={form.contractValue} onChange={(event) => setForm({ ...form, contractValue: event.target.value })} inputMode="decimal" />
          </Field>
          <Field label="Approved budget" hint={budget ? `Reads as ${formatCurrency(budget, form.currency, true)}` : undefined}>
            <Input value={form.approvedBudget} onChange={(event) => setForm({ ...form, approvedBudget: event.target.value })} inputMode="decimal" />
          </Field>
        </div>

        <div className="border-t border-hairline/70 pt-3">
          <p className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            <MapPin className="h-3.5 w-3.5" /> Location
          </p>
          <LocationFields form={form} setForm={setForm} />
        </div>
      </div>
    </Modal>
  );
}
