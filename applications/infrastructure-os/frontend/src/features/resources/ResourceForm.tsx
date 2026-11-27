import { useMemo, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorMessage, fieldErrors } from '@/lib/api';
import type { ResourceField, ResourceMeta } from '@/lib/types';
import { Button, Field, InlineError, Input, Select, Textarea } from '@/components/ui/primitives';

export function fieldDefaultValue(field: ResourceField): unknown {
  if (field.default !== undefined) return field.default;
  if (field.type === 'checkbox') return false;
  return '';
}

export function toFormValue(field: ResourceField, raw: unknown): unknown {
  if (raw === null || raw === undefined) return field.type === 'checkbox' ? false : '';
  if (field.type === 'date') return String(raw).slice(0, 10);
  if (field.type === 'json') return typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2);
  if (field.type === 'tags') return Array.isArray(raw) ? raw.join(', ') : String(raw);
  if (field.type === 'checkbox') return Boolean(raw);
  return String(raw);
}

export function fromFormValue(field: ResourceField, value: unknown): unknown {
  if (field.type === 'checkbox') return Boolean(value);
  if (value === '' || value === null || value === undefined) return null;
  if (field.type === 'number' || field.type === 'money') return Number(value);
  if (field.type === 'json') return typeof value === 'string' ? JSON.parse(value) : value;
  if (field.type === 'tags')
    return String(value)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  return value;
}

function RefSelect({
  field,
  value,
  onChange,
  projectId,
  disabled,
}: {
  field: ResourceField;
  value: string;
  onChange: (value: string) => void;
  projectId: string;
  disabled?: boolean;
}) {
  const ref = field.ref!;
  const needsProject = ref.resourceKey !== 'users';
  const { data, isLoading } = useQuery({
    queryKey: ['ref-options', ref.resourceKey, projectId],
    queryFn: () =>
      api.get<{ rows: Record<string, unknown>[] }>(
        `/api/resources/${ref.resourceKey}?limit=200${needsProject && projectId ? `&projectId=${projectId}` : ''}`,
      ),
    enabled: Boolean(ref.resourceKey),
    staleTime: 60_000,
  });

  return (
    <Select value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled || isLoading} required={field.required}>
      <option value="">{isLoading ? 'Loading…' : `Select ${field.label.toLowerCase()}…`}</option>
      {(data?.rows ?? []).map((row) => (
        <option key={String(row.id)} value={String(row.id)}>
          {String(row[ref.labelColumn] ?? row.id)}
        </option>
      ))}
    </Select>
  );
}

export function ResourceForm({
  meta,
  initial,
  projectId,
  onSaved,
  onCancel,
}: {
  meta: ResourceMeta;
  initial?: Record<string, unknown> | null;
  projectId: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const fields = useMemo(
    () =>
      Object.entries(meta.fields).filter(
        ([, field]) => !field.readOnly && (initial || field.required || field.default !== undefined || field.type !== 'json'),
      ),
    [meta.fields, initial],
  );

  const [values, setValues] = useState<Record<string, unknown>>(() => {
    const state: Record<string, unknown> = {};
    Object.entries(meta.fields).forEach(([key, field]) => {
      state[key] = initial ? toFormValue(field, initial[key]) : fieldDefaultValue(field);
    });
    return state;
  });
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setErrors({});
    const payload: Record<string, unknown> = {};
    const nextErrors: Record<string, string> = {};
    for (const [key, field] of Object.entries(meta.fields)) {
      if (field.readOnly) continue;
      const raw = values[key];
      if (field.required && (raw === '' || raw === null || raw === undefined)) {
        nextErrors[key] = `${field.label} is required`;
        continue;
      }
      try {
        payload[key] = fromFormValue(field, raw);
      } catch {
        nextErrors[key] = `${field.label} must be valid JSON`;
      }
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      if (initial?.id) {
        await api.patch(`/api/resources/${meta.key}/${String(initial.id)}`, payload);
      } else {
        await api.post(`/api/resources/${meta.key}`, { ...payload, projectId: projectId || undefined });
      }
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      const mapped = fieldErrors(err);
      if (Object.keys(mapped).length) setErrors(mapped);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <InlineError message={error} />
      <div className="grid gap-3.5 sm:grid-cols-2">
        {fields.map(([key, field]) => {
          const id = `field-${key}`;
          const value = values[key];
          const common = {
            id,
            disabled: saving,
            'aria-invalid': Boolean(errors[key]),
          };
          return (
            <Field
              key={key}
              label={field.label}
              htmlFor={id}
              required={field.required}
              error={errors[key]}
              hint={field.help}
              className={field.type === 'textarea' || field.type === 'json' ? 'sm:col-span-2' : ''}
            >
              {field.type === 'textarea' ? (
                <Textarea
                  {...common}
                  rows={3}
                  value={String(value ?? '')}
                  onChange={(event) => setValues({ ...values, [key]: event.target.value })}
                />
              ) : field.type === 'json' ? (
                <Textarea
                  {...common}
                  rows={4}
                  className="font-mono text-xs"
                  value={String(value ?? '')}
                  onChange={(event) => setValues({ ...values, [key]: event.target.value })}
                  placeholder="[] or {}"
                />
              ) : field.type === 'select' ? (
                <Select
                  {...common}
                  value={String(value ?? '')}
                  onChange={(event) => setValues({ ...values, [key]: event.target.value })}
                >
                  <option value="">Select…</option>
                  {(field.options ?? []).map((option) => (
                    <option key={option} value={option}>
                      {option.replace(/_/g, ' ')}
                    </option>
                  ))}
                </Select>
              ) : field.type === 'ref' ? (
                <RefSelect
                  field={field}
                  value={String(value ?? '')}
                  projectId={projectId}
                  disabled={saving}
                  onChange={(next) => setValues({ ...values, [key]: next })}
                />
              ) : field.type === 'checkbox' ? (
                <label className="flex h-9 items-center gap-2 text-sm text-ink-soft">
                  <input
                    id={id}
                    type="checkbox"
                    checked={Boolean(value)}
                    onChange={(event) => setValues({ ...values, [key]: event.target.checked })}
                    className="h-4 w-4 rounded border-hairline-strong bg-surface accent-amber"
                  />
                  {field.label}
                </label>
              ) : (
                <Input
                  {...common}
                  type={field.type === 'date' ? 'date' : field.type === 'number' || field.type === 'money' ? 'number' : 'text'}
                  step={field.step ?? (field.type === 'money' ? '0.01' : undefined)}
                  min={field.min}
                  max={field.max}
                  value={String(value ?? '')}
                  onChange={(event) => setValues({ ...values, [key]: event.target.value })}
                />
              )}
            </Field>
          );
        })}
      </div>
      <div className="flex justify-end gap-2 border-t border-hairline pt-3">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {initial ? 'Save changes' : `Create ${meta.singular.toLowerCase()}`}
        </Button>
      </div>
    </form>
  );
}
