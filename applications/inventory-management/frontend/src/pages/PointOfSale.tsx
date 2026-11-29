import { useEffect, useMemo, useState } from 'react';
import { Banknote, CreditCard, Minus, Plus, Receipt, ScanLine, ShoppingCart, Smartphone, Wallet, X } from 'lucide-react';

const INDIAN_STATES = [
  { value: '', label: '— select state —' },
  { value: 'Andhra Pradesh', label: 'Andhra Pradesh' },
  { value: 'Arunachal Pradesh', label: 'Arunachal Pradesh' },
  { value: 'Assam', label: 'Assam' },
  { value: 'Bihar', label: 'Bihar' },
  { value: 'Chhattisgarh', label: 'Chhattisgarh' },
  { value: 'Goa', label: 'Goa' },
  { value: 'Gujarat', label: 'Gujarat' },
  { value: 'Haryana', label: 'Haryana' },
  { value: 'Himachal Pradesh', label: 'Himachal Pradesh' },
  { value: 'Jharkhand', label: 'Jharkhand' },
  { value: 'Karnataka', label: 'Karnataka' },
  { value: 'Kerala', label: 'Kerala' },
  { value: 'Madhya Pradesh', label: 'Madhya Pradesh' },
  { value: 'Maharashtra', label: 'Maharashtra' },
  { value: 'Manipur', label: 'Manipur' },
  { value: 'Meghalaya', label: 'Meghalaya' },
  { value: 'Mizoram', label: 'Mizoram' },
  { value: 'Nagaland', label: 'Nagaland' },
  { value: 'Odisha', label: 'Odisha' },
  { value: 'Punjab', label: 'Punjab' },
  { value: 'Rajasthan', label: 'Rajasthan' },
  { value: 'Sikkim', label: 'Sikkim' },
  { value: 'Tamil Nadu', label: 'Tamil Nadu' },
  { value: 'Telangana', label: 'Telangana' },
  { value: 'Tripura', label: 'Tripura' },
  { value: 'Uttar Pradesh', label: 'Uttar Pradesh' },
  { value: 'Uttarakhand', label: 'Uttarakhand' },
  { value: 'West Bengal', label: 'West Bengal' },
  { value: 'Andaman and Nicobar Islands', label: 'Andaman & Nicobar' },
  { value: 'Chandigarh', label: 'Chandigarh (UT)' },
  { value: 'Dadra and Nagar Haveli', label: 'Dadra & Nagar Haveli (UT)' },
  { value: 'Delhi', label: 'Delhi (NCT)' },
  { value: 'Jammu and Kashmir', label: 'Jammu & Kashmir (UT)' },
  { value: 'Ladakh', label: 'Ladakh (UT)' },
  { value: 'Lakshadweep', label: 'Lakshadweep (UT)' },
  { value: 'Puducherry', label: 'Puducherry (UT)' },
];
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { money, int, dateTime, round2 } from '../lib/format';
import { useToast } from '../components/Toast';
import { Badge, Empty, ErrorNote, Field, Modal, Panel, SkeletonRows } from '../components/ui';
import PageHeader from '../components/layout/PageHeader';
import type { Product, Sale } from '../types';

type CartLine = { product: Product; qty: number };

const PAYMENTS = [
  { key: 'card', label: 'Card', icon: CreditCard },
  { key: 'cash', label: 'Cash', icon: Banknote },
  { key: 'transfer', label: 'Transfer', icon: Wallet },
  { key: 'wallet', label: 'Wallet', icon: Smartphone },
];

export default function PointOfSale() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState('');
  const [payment, setPayment] = useState('card');
  const [discount, setDiscount] = useState('0');
  const [cessAmount, setCessAmount] = useState('0');
  const [shippingState, setShippingState] = useState('');
  const [customerType, setCustomerType] = useState('individual');
  const [customerGstin, setCustomerGstin] = useState('');
  const [tcsRate, setTcsRate] = useState('0.1');
  const [tdsAmount, setTdsAmount] = useState('0');
  const [checkingOut, setCheckingOut] = useState(false);
  const [orderView, setOrderView] = useState<Sale | null>(null);

  const { data: productData, loading, error, reload } = useApi(
    () => api.products({ q: search, category, limit: 60, sort: 'name' }),
    [search, category],
  );
  const { data: categories } = useApi(() => api.categories(), []);
  const { data: warehouses } = useApi(() => api.warehouses({ limit: 50 }), []);
  const { data: warehouseProducts, reload: reloadWarehouseStock } = useApi(
    () => (warehouseId ? api.warehouse(Number(warehouseId)) : Promise.resolve(null)),
    [warehouseId],
  );
  const { data: salesData, reload: reloadSales } = useApi(() => api.sales(8), []);

  useEffect(() => {
    if (warehouseId || !warehouses?.items?.length) return;
    setWarehouseId(String(warehouses.items[0].id));
  }, [warehouses, warehouseId]);

  useEffect(() => {
    setCart([]);
  }, [warehouseId]);

  const availableByProduct = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of warehouseProducts?.products ?? []) map.set(item.product_id, Number(item.stock) || 0);
    return map;
  }, [warehouseProducts]);

  const availableFor = (product: Product) =>
    warehouseProducts ? availableByProduct.get(product.id) ?? 0 : product.stock;

  const totals = useMemo(() => {
    const subtotal = cart.reduce((sum, line) => sum + line.product.sell_price * line.qty, 0);
    const disc = Math.min(Number(discount) || 0, subtotal);
    // discount is applied proportionally across lines; GST is computed on the discounted taxable value per line
    let gstTotal = 0;
    for (const line of cart) {
      const rate = Number(line.product.gst_rate) || 5;
      const lineValue = line.product.sell_price * line.qty;
      // proportional share of the discount for this line
      const lineShare = subtotal > 0 ? (lineValue / subtotal) * disc : 0;
      const taxableValue = Math.max(0, lineValue - lineShare);
      gstTotal += (taxableValue * rate) / 100;
    }
    gstTotal = round2(gstTotal);
    const taxable = round2(subtotal - disc);
    const cess = Number(cessAmount) || 0;
    // TCS: on taxable value + GST + cess, rate auto-set for B2B with GSTIN
    const taxableForTcs = round2(taxable + gstTotal + cess);
    const tcsRateVal = customerType === 'business' && customerGstin.length >= 15 ? (Number(tcsRate) || 0.1) : 0;
    const tcs = round2(taxableForTcs * tcsRateVal / 100);
    // TDS: on total payable, set manually
    const tds = round2(Number(tdsAmount) || 0);
    const total = round2(taxableForTcs + tcs + tds);
    return { subtotal, discount: disc, taxable, gstTotal, cess, tcs, tds, total };
  }, [cart, discount, cessAmount, customerType, customerGstin, tcsRate, tdsAmount]);

  const addToCart = (product: Product) => {
    const available = availableFor(product);
    if (available <= 0) {
      toast.push(`${product.name} is out of stock in this warehouse`, 'error');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((line) => line.product.id === product.id);
      if (existing) {
        if (existing.qty + 1 > available) {
          toast.push(`Only ${available} units available in this warehouse`, 'error');
          return prev;
        }
        return prev.map((line) => (line.product.id === product.id ? { ...line, qty: line.qty + 1 } : line));
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const changeQty = (id: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.product.id !== id) return line;
          const next = line.qty + delta;
          const available = availableFor(line.product);
          if (next > available) {
            toast.push(`Only ${available} units available in this warehouse`, 'error');
            return line;
          }
          return { ...line, qty: next };
        })
        .filter((line) => line.qty > 0),
    );
  };

  const checkout = async () => {
    if (!cart.length) {
      toast.push('Cart is empty', 'error');
      return;
    }
    if (!warehouseId) {
      toast.push('Select a warehouse before checkout', 'error');
      return;
    }
    setCheckingOut(true);
    try {
      const sale = await api.createSale({
        customer_name: customer || 'Walk-in',
        warehouse_id: Number(warehouseId),
        customer_gstin: customerGstin || '',
        customer_type: customerType,
        shipping_state: shippingState || '',
        payment_method: payment,
        discount: totals.discount,
        cess: Number(cessAmount) || 0,
        tcs_rate: customerType === 'business' && customerGstin.length >= 15 ? Number(tcsRate) || 0.1 : 0,
        tds_amount: Number(tdsAmount) || 0,
        items: cart.map((line) => ({
          product_id: line.product.id,
          quantity: line.qty,
          unit_price: line.product.sell_price,
        })),
      });
      toast.push(`${sale.order_number} completed · ${money(sale.total)}`);
      setCart([]);
      setCustomer('');
      setDiscount('0');
      reload();
      reloadSales();
      reloadWarehouseStock();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Checkout failed', 'error');
    } finally {
      setCheckingOut(false);
    }
  };

  const openOrder = async (sale: Sale) => {
    try {
      setOrderView(await api.sale(sale.id));
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not load order', 'error');
    }
  };

  return (
    <div className="page">
      <PageHeader
        title="Point of Sale"
        description="Shop-floor checkout with live stock deduction, GST, TCS and TDS handling."
      />
      <div className="pos-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Panel
            title="Product shop floor"
            sub="tap a tile to add it to the basket"
            tone="emerald"
            actions={
              <div style={{ display: 'flex', gap: 8 }}>
                <select className="select" style={{ width: 190, height: 32 }} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} title="Selling warehouse">
                  {(warehouses?.items ?? []).map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>{warehouse.name} ({warehouse.code})</option>
                  ))}
                </select>
                <select className="select" style={{ width: 160, height: 32 }} value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="">All categories</option>
                  {(categories?.items ?? []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            }
          >
            <div className="search" style={{ maxWidth: '100%', marginBottom: 14 }}>
              <ScanLine size={15} />
              <input
                className="input"
                placeholder="Scan barcode or search products…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {error ? <ErrorNote message={error} onRetry={reload} /> : null}
            {loading && !productData ? <SkeletonRows rows={4} height={86} /> : null}

            <div className="pos-products">
              {(productData?.items ?? []).map((product) => {
                const available = availableFor(product);
                return (
                <button
                  key={product.id}
                  className="pos-tile tone-emerald"
                  disabled={available <= 0}
                  onClick={() => addToCart(product)}
                >
                  <div className="between">
                    <span style={{ fontSize: 18 }}>{product.emoji}</span>
                    <Badge tone={available <= 0 ? 'rose' : available <= product.reorder_level ? 'amber' : 'emerald'}>
                      {available <= 0 ? 'out' : `${available} left`}
                    </Badge>
                  </div>
                  <div className="pos-tile-name">{product.name}</div>
                  <div className="pos-tile-foot">
                    <span className="pos-price">{money(product.sell_price)}</span>
                    <span className="dim mono" style={{ fontSize: 10 }}>{product.sku}</span>
                  </div>
                </button>
                );
              })}
            </div>
            {productData && productData.items.length === 0 ? (
              <Empty icon={<ShoppingCart size={20} />} title="No products match this search" />
            ) : null}
          </Panel>

          <Panel
            title="Recent orders"
            sub="latest sales from the shop floor"
            tone="cyan"
            flush
            actions={<span className="chip">today <b>{int(salesData?.summary.orders ?? 0)}</b></span>}
          >
            {renderRecentOrders()}
          </Panel>
        </div>

        <Panel title="Basket" sub={`${cart.length} line${cart.length === 1 ? '' : 's'} · live totals`} tone="emerald">
          <div className="cart" style={{ position: 'static' }}>
            {cart.length === 0 ? (
              <Empty icon={<ShoppingCart size={20} />} title="Basket is empty" sub="Select products on the left to begin a sale." />
            ) : (
              <div className="cart-lines">
                {cart.map((line) => (
                  <div className="cart-line" key={line.product.id}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="cart-line-name">{line.product.name}</div>
                      <div className="cart-line-sub">{money(line.product.sell_price)} each</div>
                    </div>
                    <div className="qty-control">
                      <button onClick={() => changeQty(line.product.id, -1)} aria-label="Decrease"><Minus size={12} /></button>
                      <span>{line.qty}</span>
                      <button onClick={() => changeQty(line.product.id, 1)} aria-label="Increase"><Plus size={12} /></button>
                    </div>
                    <div className="mono" style={{ fontSize: 12, fontWeight: 600, minWidth: 62, textAlign: 'right' }}>
                      {money(line.product.sell_price * line.qty)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <Field label="Customer">
              <input className="input" value={customer} placeholder="Walk-in" onChange={(e) => setCustomer(e.target.value)} />
            </Field>

            <div>
              <span className="label">Payment method</span>
              <div className="segmented" style={{ width: '100%', marginTop: 6 }}>
                {PAYMENTS.map((option) => {
                  const Icon = option.icon;
                  return (
                    <button
                      key={option.key}
                      className={`seg${payment === option.key ? ' active' : ''}`}
                      style={{ flex: 1 }}
                      onClick={() => setPayment(option.key)}
                    >
                      <Icon size={13} /> {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-grid">
              <Field label="Shipping state">
                <select className="select" value={shippingState} onChange={(e) => setShippingState(e.target.value)}>
                  <option value="">— select state —</option>
                  {INDIAN_STATES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Customer type">
                <select className="select" value={customerType} onChange={(e) => setCustomerType(e.target.value)}>
                  <option value="individual">Individual (no TCS/TDS)</option>
                  <option value="business">Business / B2B (TCS/TDS apply)</option>
                </select>
              </Field>
              <Field label="Customer GSTIN">
                <input className="input" value={customerGstin} placeholder="27AAAAA0000A1Z5" onChange={(e) => setCustomerGstin(e.target.value)} />
              </Field>
              <Field label="Discount ₹">
                <input className="input" type="number" min="0" step="1" value={discount} onChange={(e) => setDiscount(e.target.value)} />
              </Field>
              <Field label="Cess ₹ (if any)">
                <input className="input" type="number" min="0" step="0.01" value={cessAmount} onChange={(e) => setCessAmount(e.target.value)} />
              </Field>
              <Field label="TCS rate % (auto 0.1% for B2B)">
                <input className="input" type="number" min="0" step="0.01" value={tcsRate} onChange={(e) => setTcsRate(e.target.value)} disabled={customerType !== 'business'} title="TCS under section 52" />
              </Field>
              <Field label="TDS amount ₹ (if deducted by buyer)">
                <input className="input" type="number" min="0" step="0.01" value={tdsAmount} onChange={(e) => setTdsAmount(e.target.value)} disabled={customerType !== 'business'} title="TDS deducted at source" />
              </Field>
            </div>

            <div className="cart-totals">
              <div className="cart-total-row"><span>Subtotal</span><b>{money(totals.subtotal)}</b></div>
              <div className="cart-total-row"><span>Discount</span><b>−{money(totals.discount)}</b></div>
              <div className="cart-total-row"><span>GST</span><b>{money(totals.gstTotal)}</b></div>
              {totals.cess > 0 && <div className="cart-total-row"><span>Cess</span><b>{money(totals.cess)}</b></div>}
              {totals.tcs > 0 && <div className="cart-total-row" style={{ color: 'var(--amber)' }}><span>TCS (collected)</span><b>{money(totals.tcs)}</b></div>}
              {totals.tds > 0 && <div className="cart-total-row" style={{ color: 'var(--rose)' }}><span>TDS (deducted)</span><b>{money(totals.tds)}</b></div>}
              <div className="cart-grand"><span>Total due</span><b>{money(totals.total)}</b></div>
            </div>

            <div className="row">
              <button className="btn primary" style={{ flex: 1, height: 44 }} onClick={checkout} disabled={checkingOut || cart.length === 0}>
                <Receipt size={16} /> {checkingOut ? 'Processing…' : 'Charge & checkout'}
              </button>
              <button className="btn icon ghost" style={{ height: 44, width: 44 }} onClick={() => setCart([])} title="Clear basket">
                <X size={16} />
              </button>
            </div>
          </div>
        </Panel>
      </div>

      <Modal
        open={!!orderView}
        onClose={() => setOrderView(null)}
        title={orderView ? `${orderView.order_number} · ${money(orderView.total)}` : 'Order'}
        sub={orderView ? `${orderView.customer_name}${orderView.customer_gstin ? ' · GSTIN ' + orderView.customer_gstin : ''} · ${orderView.shipping_state || 'Walk-in'} · ${dateTime(orderView.created_at)}` : ''}
        footer={<button className="btn ghost" style={{ marginLeft: 'auto' }} onClick={() => setOrderView(null)}>Close</button>}
      >
        {orderView ? (
          <>
            <div className="spread">
              <div className="chip">Subtotal <b>{money(orderView.subtotal)}</b></div>
              <div className="chip">Discount <b>{money(orderView.discount)}</b></div>
              <div className="chip">GST <b>{money(orderView.gst_total)}</b></div>
              {orderView.cess > 0 && <div className="chip">Cess <b>{money(orderView.cess)}</b></div>}
              {orderView.tcs_total > 0 && <div className="chip" style={{ color: 'var(--amber)' }}>TCS (collected) <b>{money(orderView.tcs_total)}</b></div>}
              {orderView.tds_total > 0 && <div className="chip" style={{ color: 'var(--rose)' }}>TDS (deducted) <b>{money(orderView.tds_total)}</b></div>}
              <div className="chip">Total <b>{money(orderView.total)}</b></div>
            </div>
            <div className="table-wrap">
                              <table className="table">
                <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Unit</th><th className="num">HSN</th><th className="num">Taxable</th><th className="num">GST</th><th className="num">TCS</th><th className="num">TDS</th><th className="num">Line</th></tr></thead>
                <tbody>
                  {(orderView.items ?? []).map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="cell-main">
                          <div className="avatar-emoji" style={{ width: 30, height: 30, fontSize: 14 }}>{item.emoji}</div>
                          <div>
                            <div className="cell-title">{item.name}</div>
                            <div className="cell-sub">{item.sku}</div>
                          </div>
                        </div>
                      </td>
                      <td className="num">{item.quantity}</td>
                      <td className="num">{money(item.unit_price)}</td>
                      <td className="mono dim">{item.hsn_code || '—'}</td>
                      <td className="num">{money(item.taxable_value)}</td>
                      <td className="num">{money(item.gst_amount)} @ {item.gst_rate}%</td>
                      <td className="num">{money(item.tcs_amount)}</td>
                      <td className="num">{money(item.tds_amount)}</td>
                      <td className="num strong">{money(item.taxable_value + (item.gst_amount || 0) + (item.tcs_amount || 0) + (item.tds_amount || 0))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </Modal>
    </div>
  );

  function renderRecentOrders() {
    if (!salesData) return <div style={{ padding: 18 }}><SkeletonRows rows={3} height={38} /></div>;
    if (!salesData.items.length) return <Empty icon={<Receipt size={20} />} title="No orders yet" />;
    return (
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>Order</th><th>Customer</th><th>Payment</th><th className="num">Items</th><th className="num">Total</th><th>When</th><th /></tr>
          </thead>
          <tbody>
            {salesData.items.map((sale) => (
              <tr key={sale.id}>
                <td className="mono strong">{sale.order_number}</td>
                <td>{sale.customer_name}</td>
                <td><Badge tone="blue">{sale.payment_method}</Badge></td>
                <td className="num">{sale.units}</td>
                <td className="num strong">{money(sale.total)}</td>
                <td className="dim nowrap" style={{ fontSize: 11.5 }}>{dateTime(sale.created_at)}</td>
                <td style={{ textAlign: 'right' }}>
                  <button className="btn icon sm ghost" onClick={() => openOrder(sale)} title="View"><Receipt size={13} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
}
