import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, Download, Star, TrendingUp } from 'lucide-react';
import { Badge } from '../design-system/Badge';
import { Button } from '../design-system/Button';
import { Card, CardBody, CardHeader } from '../design-system/Card';
import { ChartCard, ChartLegend, axisProps, gridProps, tooltipProps } from '../design-system/Charts';
import { Field, Input } from '../design-system/Field';
import { MetricCard } from '../design-system/MetricCard';
import { PageHeader } from '../design-system/PageHeader';
import { ErrorState, LoadingBlock } from '../design-system/States';
import { TBody, TD, TH, THead, TableShell, TR } from '../design-system/Table';
import { Page } from '../components/Page';
import { reportsApi } from '../services/dashboard';
import { chartPalette } from '../design-system/tokens';
import { formatDate, money, number, titleCase, toInputDate } from '../utils/format';

type Preset = 'month' | 'quarter' | 'year' | 'custom';

function presetRange(preset: Preset): { from: string; to: string } {
  const now = new Date();
  if (preset === 'month') return { from: toInputDate(new Date(now.getFullYear(), now.getMonth(), 1)), to: toInputDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
  if (preset === 'quarter') {
    const quarter = Math.floor(now.getMonth() / 3);
    return { from: toInputDate(new Date(now.getFullYear(), quarter * 3, 1)), to: toInputDate(new Date(now.getFullYear(), quarter * 3 + 3, 0)) };
  }
  return { from: toInputDate(new Date(now.getFullYear(), 0, 1)), to: toInputDate(new Date(now.getFullYear(), 11, 31)) };
}

export default function ReportsPage() {
  const [preset, setPreset] = useState<Preset>('year');
  const [range, setRange] = useState(() => presetRange('year'));

  const applyPreset = (next: Preset) => {
    setPreset(next);
    if (next !== 'custom') setRange(presetRange(next));
  };

  const query = useQuery({
    queryKey: ['reports', range.from, range.to],
    queryFn: () => reportsApi.get({ from: new Date(`${range.from}T00:00:00`).toISOString(), to: new Date(`${range.to}T23:59:59`).toISOString() }),
  });

  const conversionData = useMemo(() => {
    if (!query.data) return [];
    return [
      { name: 'Converted', value: query.data.bookingConversion.converted },
      { name: 'Pending', value: query.data.bookingConversion.pending },
      { name: 'Inquiry', value: query.data.bookingConversion.inquiry },
      { name: 'Lost', value: query.data.bookingConversion.lost },
    ].filter((item) => item.value > 0);
  }, [query.data]);

  const data = query.data;
  const currency = data?.currency ?? 'USD';

  return (
    <Page>
      <PageHeader
        eyebrow="Insight"
        title="Reports"
        description="Commercial performance across events, venues, clients and suppliers for a chosen period."
        actions={
          <Button
            variant="secondary"
            icon={<Download className="h-3.5 w-3.5" />}
            disabled={!data}
            onClick={() => {
              if (!data) return;
              const rows = [
                ['Metric', 'Value'],
                ['Events', String(data.totals.events)],
                ['Bookings', String(data.totals.bookings)],
                ['Revenue', String(data.totals.revenue)],
                ['Expenses', String(data.totals.expenses)],
                ['Profit', String(data.totals.profit)],
                ['Invoiced', String(data.totals.invoiced)],
                ['Collected', String(data.totals.collected)],
                ['Outstanding', String(data.totals.outstanding)],
                ['Conversion rate', `${data.totals.conversionRate}%`],
                ['Collection rate', `${data.totals.collectionRate}%`],
              ];
              const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');
              const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
              const link = document.createElement('a');
              link.href = url;
              link.download = `essenziat-report-${range.from}-to-${range.to}.csv`;
              link.click();
              URL.revokeObjectURL(url);
            }}
          >
            Export summary
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-4 rounded-xl border border-line bg-[#faf8f5] px-4 py-3">
        <Field label="Period">
          <div className="flex items-center rounded-lg border border-line bg-elevated p-0.5">
            {(['month', 'quarter', 'year', 'custom'] as Preset[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => applyPreset(item)}
                className={`h-7 rounded-md px-2.5 text-[11.5px] font-medium transition-colors ${preset === item ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}
              >
                {item === 'month' ? 'This month' : item === 'quarter' ? 'Quarter' : item === 'year' ? 'Year' : 'Custom'}
              </button>
            ))}
          </div>
        </Field>
        <Field label="From">
          <Input
            type="date"
            className="w-[150px]"
            value={range.from}
            onChange={(event) => {
              setPreset('custom');
              setRange((current) => ({ ...current, from: event.target.value }));
            }}
          />
        </Field>
        <Field label="To">
          <Input
            type="date"
            className="w-[150px]"
            value={range.to}
            onChange={(event) => {
              setPreset('custom');
              setRange((current) => ({ ...current, to: event.target.value }));
            }}
          />
        </Field>
        {data ? <p className="ml-auto pb-1 text-[11px] text-faint">Reporting {formatDate(data.range.from)} – {formatDate(data.range.to)}</p> : null}
      </div>

      {query.isLoading ? (
        <LoadingBlock rows={8} />
      ) : query.isError || !data ? (
        <ErrorState message="Could not load the report" onRetry={() => query.refetch()} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Revenue" value={money(data.totals.revenue, currency, { decimals: false })} hint={`${money(data.totals.collected, currency, { compact: true })} collected`} icon={<TrendingUp className="h-4 w-4" />} />
            <MetricCard label="Profit" value={money(data.totals.profit, currency, { decimals: false })} hint={`${money(data.totals.expenses, currency, { compact: true })} expenses`} icon={<BarChart3 className="h-4 w-4" />} />
            <MetricCard label="Conversion" value={`${data.totals.conversionRate}%`} hint={`${number(data.totals.bookings)} bookings`} icon={<TrendingUp className="h-4 w-4" />} />
            <MetricCard label="Collection rate" value={`${data.totals.collectionRate}%`} hint={`${money(data.totals.outstanding, currency, { compact: true })} outstanding`} icon={<BarChart3 className="h-4 w-4" />} />
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
            <ChartCard title="Revenue vs expenses" subtitle="By month in the selected period" height={280}>
              <ResponsiveContainer width="100%" height={270}>
                <AreaChart data={data.trends} margin={{ top: 6, right: 14, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="reportRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={chartPalette[0]} stopOpacity={0.24} />
                      <stop offset="100%" stopColor={chartPalette[0]} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" {...axisProps} />
                  <YAxis {...axisProps} width={54} tickFormatter={(value: number) => money(value, currency, { compact: true })} />
                  <Tooltip {...tooltipProps} formatter={(value: number, name: string) => [money(value, currency), titleCase(name)]} />
                  <Area type="monotone" dataKey="revenue" stroke={chartPalette[0]} strokeWidth={1.8} fill="url(#reportRevenue)" />
                  <Area type="monotone" dataKey="expenses" stroke="#b7b0a4" strokeWidth={1.4} fill="transparent" strokeDasharray="4 4" />
                </AreaChart>
              </ResponsiveContainer>
              <div className="px-3 pb-2">
                <ChartLegend items={[{ label: 'Revenue', color: chartPalette[0] }, { label: 'Expenses', color: '#b7b0a4' }]} />
              </div>
            </ChartCard>

            <ChartCard title="Booking conversion" subtitle="Pipeline outcome in period" height={280}>
              <ResponsiveContainer width="100%" height={270}>
                <PieChart>
                  <Pie data={conversionData} dataKey="value" nameKey="name" innerRadius={62} outerRadius={96} paddingAngle={2} stroke="none">
                    {conversionData.map((entry, index) => (
                      <Cell key={entry.name} fill={chartPalette[index % chartPalette.length]} />
                    ))}
                  </Pie>
                  <Tooltip {...tooltipProps} formatter={(value: number, name: string) => [`${value}`, name]} />
                </PieChart>
              </ResponsiveContainer>
              <div className="px-3 pb-2">
                <ChartLegend items={conversionData.map((entry, index) => ({ label: entry.name, color: chartPalette[index % chartPalette.length] }))} />
              </div>
            </ChartCard>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <ChartCard title="Event mix" subtitle="Events by category" height={250}>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={data.eventCategories} layout="vertical" margin={{ top: 0, right: 24, left: 8, bottom: 0 }}>
                  <CartesianGrid {...gridProps} horizontal={false} />
                  <XAxis type="number" {...axisProps} allowDecimals={false} />
                  <YAxis type="category" dataKey="category" {...axisProps} width={92} tickFormatter={(value: string) => titleCase(value)} />
                  <Tooltip {...tooltipProps} formatter={(value: number) => [`${value} events`, 'Count']} />
                  <Bar dataKey="count" fill={chartPalette[0]} radius={[0, 4, 4, 0]} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <Card>
              <CardHeader title="Task delivery" subtitle="Completion across the organisation" />
              <CardBody className="space-y-4">
                <div className="flex items-end justify-between">
                  <div>
                    <p className="font-display text-[36px] leading-none text-ink">
                      {data.totals.tasksTotal ? Math.round((data.totals.tasksCompleted / data.totals.tasksTotal) * 100) : 0}%
                    </p>
                    <p className="mt-1 text-[11.5px] text-muted">
                      {number(data.totals.tasksCompleted)} of {number(data.totals.tasksTotal)} tasks completed
                    </p>
                  </div>
                  <Badge tone="outline">{number(data.totals.events)} events</Badge>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-subtle">
                  <div
                    className="h-full rounded-full bg-ink"
                    style={{ width: `${data.totals.tasksTotal ? (data.totals.tasksCompleted / data.totals.tasksTotal) * 100 : 0}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
                  <div>
                    <p className="text-[13px] font-medium tabular-nums text-ink">{number(data.totals.bookings)}</p>
                    <p className="text-[10px] uppercase tracking-[0.08em] text-faint">Bookings</p>
                  </div>
                  <div>
                    <p className="text-[13px] font-medium tabular-nums text-ink">{money(data.totals.invoiced, currency, { compact: true })}</p>
                    <p className="text-[10px] uppercase tracking-[0.08em] text-faint">Invoiced</p>
                  </div>
                  <div>
                    <p className="text-[13px] font-medium tabular-nums text-ink">{money(data.totals.outstanding, currency, { compact: true })}</p>
                    <p className="text-[10px] uppercase tracking-[0.08em] text-faint">Outstanding</p>
                  </div>
                </div>
              </CardBody>
            </Card>
          </div>

          <TableShell>
            <THead>
              <tr>
                <TH>Venue</TH>
                <TH>Type</TH>
                <TH>Capacity</TH>
                <TH>Bookings</TH>
                <TH>Confirmed</TH>
                <TH>Revenue</TH>
                <TH>Utilisation</TH>
              </tr>
            </THead>
            <TBody>
              {data.venuePerformance.map((venue) => (
                <TR key={venue.id}>
                  <TD className="font-medium text-ink">{venue.name}</TD>
                  <TD className="text-[12px] text-muted">{titleCase(venue.type)}</TD>
                  <TD className="text-[12px] tabular-nums text-muted">{number(venue.capacity)}</TD>
                  <TD className="text-[12px] tabular-nums text-muted">{number(venue.bookings)}</TD>
                  <TD className="text-[12px] tabular-nums text-muted">{number(venue.confirmedBookings)}</TD>
                  <TD className="text-[12px] tabular-nums text-ink">{money(venue.revenue, currency, { decimals: false })}</TD>
                  <TD className="text-[12px] tabular-nums text-muted">{venue.utilization}%</TD>
                </TR>
              ))}
            </TBody>
          </TableShell>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader title="Top clients" subtitle="Business value in period" />
              <CardBody className="space-y-3">
                {data.clientPerformance.slice(0, 6).map((client) => (
                  <div key={client.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium text-ink">{client.name}</p>
                      <p className="text-[11px] text-faint">{titleCase(client.category)} · {client.events} events · {client.bookings} bookings</p>
                    </div>
                    <span className="shrink-0 text-[12px] tabular-nums text-ink">{money(client.businessValue, currency, { compact: true })}</span>
                  </div>
                ))}
                {data.clientPerformance.length === 0 ? <p className="text-[12px] text-faint">No client activity in this period.</p> : null}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Supplier spend" subtitle="Vendors ranked by cost" />
              <CardBody className="space-y-3">
                {data.vendorPerformance.slice(0, 6).map((vendor) => (
                  <div key={vendor.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium text-ink">{vendor.name}</p>
                      <p className="text-[11px] text-faint">
                        {titleCase(vendor.category)} · {vendor.transactions} transactions
                        {vendor.rating ? (
                          <span className="ml-1 inline-flex items-center gap-0.5"><Star className="h-2.5 w-2.5 fill-[#c8b88f] text-[#c8b88f]" />{vendor.rating}</span>
                        ) : null}
                      </p>
                    </div>
                    <span className="shrink-0 text-[12px] tabular-nums text-ink">{money(vendor.spend, currency, { compact: true })}</span>
                  </div>
                ))}
                {data.vendorPerformance.length === 0 ? <p className="text-[12px] text-faint">No vendor spend in this period.</p> : null}
              </CardBody>
            </Card>
          </div>

          <TableShell>
            <THead>
              <tr>
                <TH>Event</TH>
                <TH>Client</TH>
                <TH>Venue</TH>
                <TH>Date</TH>
                <TH>Budget</TH>
                <TH>Revenue</TH>
                <TH>Cost</TH>
                <TH>Profit</TH>
              </tr>
            </THead>
            <TBody>
              {data.eventPerformance.map((event) => (
                <TR key={event.id}>
                  <TD>
                    <p className="font-medium text-ink">{event.title}</p>
                    <p className="font-mono text-[10.5px] text-faint">{event.code}</p>
                  </TD>
                  <TD className="text-[12px] text-muted">{event.client ?? '—'}</TD>
                  <TD className="text-[12px] text-muted">{event.venue ?? '—'}</TD>
                  <TD className="whitespace-nowrap text-[12px] text-faint">{formatDate(event.startAt, 'short')}</TD>
                  <TD className="text-[12px] tabular-nums text-muted">{money(event.budget, currency, { compact: true })}</TD>
                  <TD className="text-[12px] tabular-nums text-ink">{money(event.revenue, currency, { compact: true })}</TD>
                  <TD className="text-[12px] tabular-nums text-muted">{money(event.cost, currency, { compact: true })}</TD>
                  <TD className={`text-[12px] tabular-nums ${event.profit >= 0 ? 'text-ink' : 'text-[#93483d]'}`}>{money(event.profit, currency, { compact: true })}</TD>
                </TR>
              ))}
            </TBody>
          </TableShell>
        </>
      )}
    </Page>
  );
}
