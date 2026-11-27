/**
 * Pure chart-data mapping helpers shared by the dashboard and its tests.
 * Deliberately dependency-free so it can run directly under Node's TypeScript
 * stripping in `npm test` as well as inside the Vite bundle.
 */

export type RawCategoryRow = {
  name?: string | null;
  value?: number | string | null;
  units?: number | string | null;
  products?: number | string | null;
};

export type CategoryPoint = {
  name: string;
  value: number;
  units: number;
  products: number;
  percent: number;
};

export type RawRevenueRow = {
  month?: string | null;
  label?: string | null;
  revenue?: number | string | null;
  cost?: number | string | null;
  profit?: number | string | null;
  orders?: number | string | null;
};

export type RevenuePoint = {
  month: string;
  label: string;
  revenue: number;
  cost: number;
  profit: number;
  orders: number;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function toNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** `2026-03` → `Mar`; falls back to the raw key when unparseable. */
export function monthTick(month: string | null | undefined): string {
  if (!month) return '';
  const parts = String(month).split('-');
  const index = Number(parts[1]);
  if (!Number.isFinite(index) || index < 1 || index > 12) return String(month);
  return MONTHS[index - 1];
}

export function percentage(part: number, total: number): number {
  const safeTotal = toNumber(total);
  if (safeTotal <= 0) return 0;
  return Math.round((toNumber(part) / safeTotal) * 1000) / 10;
}

/**
 * Backend contract: categoryBreakdown items are `{ name, value, units, products }`.
 * Values are inventory cost valuation. Zero-value categories are retained in the
 * series but excluded from the rendered arc by the caller.
 */
export function mapCategoryBreakdown(rows: RawCategoryRow[] | null | undefined): CategoryPoint[] {
  const source = Array.isArray(rows) ? rows : [];
  const total = source.reduce((sum, row) => sum + Math.max(0, toNumber(row?.value)), 0);
  return source.map((row) => {
    const value = Math.max(0, toNumber(row?.value));
    return {
      name: String(row?.name ?? 'Uncategorised'),
      value,
      units: toNumber(row?.units),
      products: toNumber(row?.products),
      percent: percentage(value, total),
    };
  });
}

export function categoryTotal(points: CategoryPoint[]): number {
  return Math.round(points.reduce((sum, row) => sum + row.value, 0) * 100) / 100;
}

/** Only categories that can actually render an arc. */
export function activeCategoryPoints(points: CategoryPoint[]): CategoryPoint[] {
  return points.filter((point) => point.value > 0);
}

/**
 * Backend contract: revenueSeries items are `{ month, label, revenue, cost, profit, orders }`.
 * The label is the display value; month is the sort key. Never read `day`.
 */
export function mapRevenueSeries(rows: RawRevenueRow[] | null | undefined): RevenuePoint[] {
  const source = Array.isArray(rows) ? rows : [];
  return source.map((row) => {
    const month = String(row?.month ?? '');
    const revenue = toNumber(row?.revenue);
    const cost = toNumber(row?.cost);
    const providedProfit = row?.profit;
    return {
      month,
      label: String(row?.label || monthTick(month) || month),
      revenue,
      cost,
      profit: providedProfit === undefined || providedProfit === null ? Math.round((revenue - cost) * 100) / 100 : toNumber(providedProfit),
      orders: toNumber(row?.orders),
    };
  });
}

/**
 * Honest period-over-period growth: returns null when there is no comparable
 * prior period, so the UI can say so instead of fabricating 0% or 100%.
 */
export function safeGrowth(current: number, previous: number): number | null {
  const prev = toNumber(previous);
  if (prev <= 0) return null;
  return Math.round(((toNumber(current) - prev) / prev) * 1000) / 10;
}

export type HealthSlice = { key: 'healthy' | 'low' | 'out'; label: string; value: number; percent: number };

export function mapHealthSeries(health: { healthy?: unknown; low?: unknown; out?: unknown } | null | undefined): HealthSlice[] {
  const healthy = toNumber(health?.healthy);
  const low = toNumber(health?.low);
  const out = toNumber(health?.out);
  const total = healthy + low + out;
  return [
    { key: 'healthy', label: 'Healthy', value: healthy, percent: percentage(healthy, total) },
    { key: 'low', label: 'Low stock', value: low, percent: percentage(low, total) },
    { key: 'out', label: 'Out of stock', value: out, percent: percentage(out, total) },
  ];
}

/** Monthly procurement totals from real purchase-order rows. */
export function groupPurchasesByMonth(
  rows: Array<{ created_at?: string | null; total?: unknown; status?: string | null }> | null | undefined,
): Array<{ month: string; label: string; received: number; pending: number }> {
  const map = new Map<string, { received: number; pending: number }>();
  for (const row of Array.isArray(rows) ? rows : []) {
    const key = String(row?.created_at ?? '').slice(0, 7);
    if (!key) continue;
    const bucket = map.get(key) ?? { received: 0, pending: 0 };
    if (row?.status === 'received') bucket.received += toNumber(row?.total);
    else if (row?.status === 'pending') bucket.pending += toNumber(row?.total);
    map.set(key, bucket);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-8)
    .map(([month, bucket]) => ({
      month,
      label: monthTick(month),
      received: Math.round(bucket.received * 100) / 100,
      pending: Math.round(bucket.pending * 100) / 100,
    }));
}
