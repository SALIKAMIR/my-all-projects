import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { dateTime } from '@/lib/format';
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  Select,
  Spinner,
} from '@/components/ui/primitives';
import { DataTable } from '@/components/ui/table';
import { ProjectPicker } from '@/components/ProjectPicker';

interface ReportMeta {
  key: string;
  name: string;
  category: string;
  description: string;
  columns: { key: string; label: string; align?: 'left' | 'right' }[];
}

interface ReportResult {
  report: ReportMeta;
  rows: Record<string, unknown>[];
  rowCount: number;
  generatedAt: string;
}

export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const [selected, setSelected] = useState('');

  const catalogue = useQuery({
    queryKey: ['reports'],
    queryFn: () => api.get<{ reports: ReportMeta[] }>('/api/reports'),
  });

  const activeKey = selected || catalogue.data?.reports[0]?.key || '';

  const result = useQuery({
    queryKey: ['report', activeKey, projectId],
    queryFn: () => api.get<ReportResult>(`/api/reports/${activeKey}?${projectId ? `projectId=${projectId}` : ''}`),
    enabled: Boolean(activeKey),
  });

  const categories = [...new Set((catalogue.data?.reports ?? []).map((report) => report.category))];

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Intelligence"
        title="Reports"
        description="Parameterised SQL reports executed on the server. CSV exports are generated from the same query."
        actions={
          <>
            <ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />
            {activeKey ? (
              <a
                href={`/api/reports/${activeKey}?format=csv${projectId ? `&projectId=${projectId}` : ''}`}
                className="inline-flex h-9 items-center gap-2 rounded-md border border-hairline-strong bg-surface-panel px-3 text-sm text-ink hover:bg-surface-hover"
              >
                <Download className="h-4 w-4" /> Export CSV
              </a>
            ) : null}
          </>
        }
      />

      {catalogue.isLoading ? (
        <Spinner label="Loading report catalogue" />
      ) : catalogue.error ? (
        <EmptyState title="Reports unavailable" description={errorMessage(catalogue.error)} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={activeKey} onChange={(event) => setSelected(event.target.value)} className="max-w-sm">
              {categories.map((category) => (
                <optgroup key={category} label={category}>
                  {(catalogue.data?.reports ?? [])
                    .filter((report) => report.category === category)
                    .map((report) => (
                      <option key={report.key} value={report.key}>{report.name}</option>
                    ))}
                </optgroup>
              ))}
            </Select>
            <span className="text-xs text-ink-muted">{result.data?.report.description}</span>
          </div>

          <Card className="overflow-hidden">
            {result.isLoading ? (
              <Spinner label="Running report" />
            ) : result.error ? (
              <div className="p-4 text-xs text-danger">{errorMessage(result.error)}</div>
            ) : (
              <>
                <DataTable
                  columns={(result.data?.report.columns ?? []).map((column) => ({
                    key: column.key,
                    label: column.label,
                    align: column.align,
                    render: (row: Record<string, unknown>) => {
                      const value = row[column.key];
                      if (value === null || value === undefined) return '—';
                      if (typeof value === 'number') return value.toLocaleString();
                      if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
                      return String(value);
                    },
                  }))}
                  rows={(result.data?.rows ?? []).map((row, index) => ({ ...row, id: String(index) }))}
                  empty="This report returned no rows for the selected filters."
                />
                <div className="flex items-center justify-between border-t border-hairline px-3 py-2 text-[11px] text-ink-faint">
                  <span>{result.data?.rowCount ?? 0} row(s)</span>
                  <span>Generated {result.data ? dateTime(result.data.generatedAt) : '—'}</span>
                </div>
              </>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
