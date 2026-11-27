export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export const money = (value: number | null | undefined, compact = false) => {
  const n = Number(value) || 0;
  if (compact) {
    // Indian short scale: 1 lakh = 1e5, 1 crore = 1e7.
    const abs = Math.abs(n);
    const trim = (v: number) => Number(v.toFixed(1)).toString();
    if (abs >= 1_00_00_000) return `₹${trim(n / 1_00_00_000)}Cr`;
    if (abs >= 1_00_000) return `₹${trim(n / 1_00_000)}L`;
    if (abs >= 1000) return `₹${trim(n / 1000)}k`;
  }
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const int = (value: number | null | undefined) => (Number(value) || 0).toLocaleString('en-IN');
export const pct = (value: number | null | undefined) => `${(Number(value) || 0).toFixed(1)}%`;
export const parseDate = (value: string) => new Date(`${value.replace(' ', 'T')}Z`);

export const dateTime = (value: string) =>
  parseDate(value).toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

export const dateOnly = (value: string) =>
  parseDate(value).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });

export const date = dateOnly;

export const monthLabel = (key: string) => {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
};

export const relTime = (value: string) => {
  const then = parseDate(value).getTime();
  const diff = Date.now() - then;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return dateOnly(value);
};

export const TONES = ['cyan', 'violet', 'magenta', 'emerald', 'amber', 'blue', 'rose'] as const;
export type Tone = (typeof TONES)[number];

export const stockTone = (state: string): Tone => (state === 'out' ? 'rose' : state === 'low' ? 'amber' : 'emerald');
export const stockLabel = (state: string) => (state === 'out' ? 'Out of stock' : state === 'low' ? 'Low stock' : 'In stock');

export function downloadCsv(filenameOrRows: any, rowsOrFilename?: any) {
  let filename = 'export.csv';
  let rows: (string | number | null | undefined)[][] = [];

  if (typeof filenameOrRows === 'string') {
    filename = filenameOrRows;
    rows = Array.isArray(rowsOrFilename) ? rowsOrFilename : [];
  } else if (Array.isArray(filenameOrRows)) {
    filename = typeof rowsOrFilename === 'string' ? rowsOrFilename : 'export.csv';
    const first = filenameOrRows[0];
    if (first && typeof first === 'object' && !Array.isArray(first)) {
      const headers = Object.keys(first);
      rows = [headers, ...filenameOrRows.map(obj => headers.map(h => obj[h]))];
    } else {
      rows = filenameOrRows;
    }
  }

  const body = rows
    .map((row) =>
      row
        .map((cell) => {
          const value = cell === null || cell === undefined ? '' : String(cell);
          return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
        })
        .join(','),
    )
    .join('\n');
  const blob = new Blob([body], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
