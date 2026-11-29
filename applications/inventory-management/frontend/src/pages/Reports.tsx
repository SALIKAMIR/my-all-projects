import { useId } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, TrendingUp } from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { downloadCsv, money, int, monthLabel, pct, relTime } from '../lib/format';
import { useToast } from '../components/Toast';
import { Badge, Empty, ErrorNote, Panel, SkeletonRows } from '../components/ui';
import PageHeader from '../components/layout/PageHeader';
import ChartTooltip from '../components/charts/ChartTooltip';
import { BRAND_SERIES } from '../components/charts/DonutChartCard';

const PAY_COLORS = BRAND_SERIES;

export default function Reports() {
  const toast = useToast();
  const uid = useId().replace(/[:]/g, '');
  const { data, loading, error, reload } = useApi(api.reports, []);

  if (loading && !data) {
    return (
      <div className="page">
        <SkeletonRows rows={2} height={120} />
        <SkeletonRows rows={2} height={280} />
      </div>
    );
  }
  if (error && !data) {
    return <div className="page"><ErrorNote message={error} onRetry={reload} /></div>;
  }
  if (!data) return null;

  const healthTotal = data.health.healthy + data.health.low + data.health.out || 1;
  const healthyPct = (data.health.healthy / healthTotal) * 100;

  const exportValuation = () => {
    downloadCsv('essenziat-valuation.csv', [
      ['Category', 'Products', 'Units', 'Cost value', 'Retail value'],
      ...data.valuation.map((row) => [row.name, row.products, row.units, row.cost_value, row.retail_value]),
    ]);
    toast.push('Valuation report exported', 'info');
  };

  const exportSellers = () => {
    downloadCsv('essenziat-top-sellers.csv', [
      ['Product', 'SKU', 'Units', 'Revenue', 'Profit'],
      ...data.topSellers.map((row) => [row.name, row.sku, row.units, row.revenue, row.profit]),
    ]);
    toast.push('Top sellers exported', 'info');
  };

  return (
    <div className="page">
      <PageHeader
        title="Business Performance"
        description="Lifetime revenue, profitability, category valuation, supplier exposure and stock health from recorded transactions."
      />
      <div className="stats-grid">
        <div className="stat tone-emerald">
          <div className="stat-head">
            <div className="stat-icon"><TrendingUp size={16} /></div>
            <span className="stat-label">Lifetime revenue</span>
          </div>
          <div className="stat-value">{money(data.totals.lifetime_revenue, true)}</div>
          <div className="stat-foot"><span className="stat-sub">{int(data.totals.lifetime_orders)} orders · {money(data.totals.avg_order)} avg</span></div>
        </div>
        <div className="stat tone-cyan">
          <div className="stat-head">
            <div className="stat-icon"><TrendingUp size={16} /></div>
            <span className="stat-label">Lifetime profit</span>
          </div>
          <div className="stat-value">{money(data.totals.lifetime_profit, true)}</div>
          <div className="stat-foot">
            <span className="stat-sub">margin {pct(data.totals.lifetime_revenue ? (data.totals.lifetime_profit / data.totals.lifetime_revenue) * 100 : 0)}</span>
          </div>
        </div>
        <div className="stat tone-violet">
          <div className="stat-head">
            <div className="stat-icon"><TrendingUp size={16} /></div>
            <span className="stat-label">Stock at cost</span>
          </div>
          <div className="stat-value">{money(data.totals.stock_cost, true)}</div>
          <div className="stat-foot"><span className="stat-sub">retail {money(data.totals.stock_retail, true)}</span></div>
        </div>
        <div className="stat tone-amber">
          <div className="stat-head">
            <div className="stat-icon"><TrendingUp size={16} /></div>
            <span className="stat-label">Stock health</span>
          </div>
          <div className="stat-value">{Math.round(healthyPct)}<small>%</small></div>
          <div className="stat-foot"><span className="stat-sub">{data.health.low} low · {data.health.out} out</span></div>
        </div>
      </div>

      <Panel title="Revenue & profit trend" sub="monthly performance · last 12 months" tone="cyan">
        <div className="chart-canvas" style={{ height: 300 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.monthly} margin={{ top: 14, right: 18, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.065)" strokeDasharray="3 7" vertical={false} />
              <XAxis dataKey="month" tickFormatter={monthLabel} axisLine={false} tickLine={false} tickMargin={10} stroke="rgba(255,255,255,0.2)" />
              <YAxis axisLine={false} tickLine={false} tickFormatter={(v) => money(Number(v), true)} width={64} stroke="rgba(255,255,255,0.2)" />
              <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.16)', strokeDasharray: '4 4' }} />
              <Legend iconType="circle" iconSize={7} wrapperStyle={{ paddingTop: 8, fontSize: 11 }} />
              <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#7764ef" strokeWidth={2.6} dot={false} activeDot={{ r: 4.5, strokeWidth: 2, stroke: '#1a1d30' }} isAnimationActive={false} />
              <Line type="monotone" dataKey="profit" name="Profit" stroke="#2aa7a9" strokeWidth={2.2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#1a1d30' }} isAnimationActive={false} />
              <Line type="monotone" dataKey="cost" name="Cost of goods" stroke="#e58aa8" strokeWidth={1.7} dot={false} strokeDasharray="4 5" isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <div className="cols-2">
        <Panel
          title="Inventory valuation"
          sub="cost vs retail value by category"
          tone="violet"
          actions={<button className="btn sm ghost" onClick={exportValuation}><Download size={13} /> CSV</button>}
        >
          <div className="chart-canvas" style={{ height: 262 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.valuation} margin={{ top: 10, right: 10, left: -18, bottom: 0 }} barGap={5}>
                <defs>
                  {BRAND_SERIES.map((color, index) => (
                    <linearGradient key={color} id={`valuation-${uid}-${index}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={color} stopOpacity={0.98} />
                      <stop offset="100%" stopColor={color} stopOpacity={0.44} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 7" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tickMargin={10} stroke="rgba(255,255,255,0.2)" />
                <YAxis axisLine={false} tickLine={false} tickFormatter={(v) => money(Number(v), true)} width={62} stroke="rgba(255,255,255,0.2)" />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                <Bar dataKey="cost_value" name="At cost" radius={[7, 7, 2, 2]} maxBarSize={28} isAnimationActive={false}>
                  {data.valuation.map((row, index) => <Cell key={row.name} fill={`url(#valuation-${uid}-${index % BRAND_SERIES.length})`} />)}
                </Bar>
                <Bar dataKey="retail_value" name="At retail" radius={[7, 7, 2, 2]} maxBarSize={28} fill="rgba(255,255,255,0.17)" stroke="rgba(255,255,255,0.08)" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Payment mix" sub="lifetime share by method" tone="emerald">
          <div className="chart-canvas" style={{ height: 190 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.paymentMix} dataKey="total" nameKey="method" innerRadius={50} outerRadius={76} paddingAngle={3} stroke="none" isAnimationActive={false}>
                  {data.paymentMix.map((entry, index) => (
                    <Cell key={entry.method} fill={PAY_COLORS[index % PAY_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="legend-list">
            {data.paymentMix.map((entry, index) => (
              <div className="legend-row" key={entry.method}>
                <span className="legend-swatch" style={{ background: PAY_COLORS[index % PAY_COLORS.length] }} />
                <span style={{ textTransform: 'capitalize' }}>{entry.method}</span>
                <span className="sub">{entry.orders} ord</span>
                <span className="val">{money(entry.total, true)}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="cols-2">
        <Panel
          title="Top selling products"
          sub="lifetime revenue and margin contribution"
          tone="magenta"
          flush
          actions={<button className="btn sm ghost" onClick={exportSellers}><Download size={13} /> CSV</button>}
        >
          {data.topSellers.length === 0 ? (
            <Empty title="No sales recorded yet" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Product</th><th>Category</th><th className="num">Units</th><th className="num">Revenue</th><th className="num">Profit</th></tr>
                </thead>
                <tbody>
                  {data.topSellers.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className="cell-main">
                          <div className="avatar-emoji" style={{ width: 30, height: 30, fontSize: 14 }}>{row.emoji}</div>
                          <div>
                            <div className="cell-title" style={{ maxWidth: 220 }}>{row.name}</div>
                            <div className="cell-sub">{row.sku}</div>
                          </div>
                        </div>
                      </td>
                      <td className="muted">{row.category_name ?? '—'}</td>
                      <td className="num">{row.units}</td>
                      <td className="num strong">{money(row.revenue)}</td>
                      <td className="num" style={{ color: 'var(--emerald)' }}>{money(row.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Supplier exposure" sub="received spend per partner" tone="blue" flush>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Supplier</th><th className="num">SKUs</th><th className="num">Orders</th><th className="num">Spend</th></tr></thead>
              <tbody>
                {data.supplierSpend.map((row) => (
                  <tr key={row.id}>
                    <td className="strong">{row.name}</td>
                    <td className="num muted">{row.products}</td>
                    <td className="num muted">{row.orders}</td>
                    <td className="num strong">{money(row.spend)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <div className="cols-2">
        <Panel title="Dead stock watchlist" sub="capital tied up with no recent sales" tone="rose" flush>
          {data.deadStock.length === 0 ? (
            <Empty title="No dead stock — inventory is moving" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Product</th><th className="num">Stock</th><th className="num">Tied capital</th><th>Last sold</th></tr></thead>
                <tbody>
                  {data.deadStock.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className="cell-main">
                          <div className="avatar-emoji" style={{ width: 30, height: 30, fontSize: 14 }}>{row.emoji}</div>
                          <div>
                            <div className="cell-title" style={{ maxWidth: 220 }}>{row.name}</div>
                            <div className="cell-sub">{row.sku}</div>
                          </div>
                        </div>
                      </td>
                      <td className="num">{row.stock}</td>
                      <td className="num strong">{money(row.tied_capital)}</td>
                      <td className="dim">{row.last_sold ? relTime(row.last_sold) : <Badge tone="rose">never</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Stock health breakdown" sub="catalog distribution by availability" tone="emerald">
          <div className="ring-wrap" style={{ justifyContent: 'space-between' }}>
            <div className="ring" style={{ ['--pct' as string]: healthyPct }}>
              <div className="ring-inner">
                <b>{Math.round(healthyPct)}%</b>
                <span>healthy</span>
              </div>
            </div>
            <div className="legend-list" style={{ flex: 1 }}>
              <div className="legend-row">
                <span className="legend-swatch" style={{ background: 'var(--emerald)' }} />
                <span>Healthy</span>
                <span className="val">{data.health.healthy}</span>
              </div>
              <div className="legend-row">
                <span className="legend-swatch" style={{ background: 'var(--amber)' }} />
                <span>Low stock</span>
                <span className="val">{data.health.low}</span>
              </div>
              <div className="legend-row">
                <span className="legend-swatch" style={{ background: 'var(--rose)' }} />
                <span>Out of stock</span>
                <span className="val">{data.health.out}</span>
              </div>
            </div>
          </div>

          <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {data.valuation.slice(0, 4).map((row) => {
              const share = data.totals.stock_cost ? (row.cost_value / data.totals.stock_cost) * 100 : 0;
              return (
                <div key={row.name}>
                  <div className="between" style={{ fontSize: 12, marginBottom: 5 }}>
                    <span className="row"><span className="legend-swatch" style={{ background: row.color }} /> {row.name}</span>
                    <span className="mono dim">{money(row.cost_value, true)} · {Math.round(share)}%</span>
                  </div>
                  <div className="progress"><span style={{ width: `${share}%`, background: row.color }} /></div>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
    </div>
  );
}
