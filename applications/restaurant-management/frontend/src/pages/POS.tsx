import { useState, useEffect } from 'react';
import { Card, Button, Input, Select, Badge, Toast, Modal } from '../components/ui';
import { webConfig } from '../env';

interface MenuItem {
  id: string;
  name: string;
  base_price: string | number;
  category_id?: string;
}

interface MenuCategory {
  id: string;
  name: string;
}

interface CartItem {
  item: MenuItem;
  quantity: number;
}

interface RestaurantTable {
  id: string;
  table_number: string;
  name?: string;
  status: string;
}

interface TaxRate {
  id: string;
  name: string;
  rate_percent: number | string;
}

export function POS() {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderType, setOrderType] = useState<'dine_in' | 'takeaway' | 'delivery'>('dine_in');
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [taxRates, setTaxRates] = useState<TaxRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [receiptModal, setReceiptModal] = useState<any | null>(null);

  // Payment states
  const [paymentMode, setPaymentMode] = useState<'single' | 'split'>('single');
  const [primaryMethod, setPrimaryMethod] = useState<'cash' | 'upi' | 'card'>('cash');
  const [splitCash, setSplitCash] = useState<string>('');
  const [splitUpi, setSplitUpi] = useState<string>('');
  const [splitCard, setSplitCard] = useState<string>('');

  const apiUrl = webConfig.apiUrl;

  useEffect(() => {
    async function loadData() {
      try {
        const [menuRes, tablesRes, taxesRes] = await Promise.all([
          fetch(`${apiUrl}/pos/menu`),
          fetch(`${apiUrl}/tables`),
          fetch(`${apiUrl}/taxes`),
        ]);

        const menuData = menuRes.ok ? await menuRes.json() : { data: { categories: [], items: [] } };
        const tablesData = tablesRes.ok ? await tablesRes.json() : { data: [] };
        const taxesData = taxesRes.ok ? await taxesRes.json() : { data: [] };

        setCategories(menuData.data?.categories || []);
        setItems(menuData.data?.items || []);
        setTables(tablesData.data || []);
        setTaxRates(taxesData.data || []);
      } catch {
        setToast({ message: 'Failed to load POS data', type: 'error' });
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [apiUrl]);

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((ci) => ci.item.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { item, quantity: 1 }];
    });
  };

  const updateQuantity = (itemId: string, delta: number) => {
    setCart((prev) => {
      return prev
        .map((ci) => {
          if (ci.item.id === itemId) {
            const nextQty = ci.quantity + delta;
            return nextQty > 0 ? { ...ci, quantity: nextQty } : null;
          }
          return ci;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  // Calculations
  const subtotal = cart.reduce((sum, ci) => sum + Number(ci.item.base_price || 0) * ci.quantity, 0);
  const effectiveDiscount = Math.min(discountAmount, subtotal);
  const taxable = Math.max(0, subtotal - effectiveDiscount);
  const activeTaxRate = taxRates[0]?.rate_percent ? Number(taxRates[0].rate_percent) : 5.0;
  const taxAmount = (taxable * activeTaxRate) / 100;
  const total = taxable + taxAmount;

  const handleCheckout = async () => {
    if (cart.length === 0) {
      setToast({ message: 'Cart is empty', type: 'error' });
      return;
    }

    if (orderType === 'dine_in' && !selectedTable) {
      setToast({ message: 'Please select a table for Dine-in orders', type: 'error' });
      return;
    }

    let payments = [];
    if (paymentMode === 'single') {
      payments.push({ method: primaryMethod, amount: total });
    } else {
      const c = parseFloat(splitCash) || 0;
      const u = parseFloat(splitUpi) || 0;
      const cd = parseFloat(splitCard) || 0;
      if (c > 0) payments.push({ method: 'cash', amount: c });
      if (u > 0) payments.push({ method: 'upi', amount: u });
      if (cd > 0) payments.push({ method: 'card', amount: cd });

      const sum = payments.reduce((acc, p) => acc + p.amount, 0);
      if (Math.abs(sum - total) > 0.05) {
        setToast({
          message: `Split sum (₹${sum.toFixed(2)}) must exactly equal order total (₹${total.toFixed(2)})`,
          type: 'error',
        });
        return;
      }
    }

    setCheckoutLoading(true);
    try {
      const payload = {
        order_type: orderType,
        table_id: selectedTable || undefined,
        guest_name: guestName || undefined,
        guest_phone: guestPhone || undefined,
        order_discount_amount: effectiveDiscount,
        items: cart.map((ci) => ({
          menu_item_id: ci.item.id,
          quantity: ci.quantity,
        })),
        payments,
      };

      const res = await fetch(`${apiUrl}/pos/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Checkout failed');
      }

      setToast({ message: 'Order created & checkout confirmed!', type: 'success' });
      setReceiptModal({
        order: data.order,
        bill: data.bill,
        payments: data.payments,
        tickets: data.kitchen_tickets,
      });

      // Reset cart and states
      setCart([]);
      setSelectedTable('');
      setDiscountAmount(0);
      setSplitCash('');
      setSplitUpi('');
      setSplitCard('');
    } catch (err: any) {
      setToast({ message: err.message, type: 'error' });
    } finally {
      setCheckoutLoading(false);
    }
  };

  const filteredItems = items.filter((it) => {
    const matchesCat = selectedCategory === 'all' || it.category_id === selectedCategory;
    const matchesSearch = it.name.toLowerCase().includes(search.toLowerCase());
    return matchesCat && matchesSearch;
  });

  return (
    <div className="flex h-full gap-4 overflow-hidden">
      {/* Menu / Catalog area */}
      <div className="flex flex-1 flex-col overflow-hidden space-y-3">
        <div className="flex items-center justify-between gap-3">
          <Input
            placeholder="Search menu items..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-xs"
          />
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <Button
              size="sm"
              variant={selectedCategory === 'all' ? 'primary' : 'secondary'}
              onClick={() => setSelectedCategory('all')}
            >
              All
            </Button>
            {categories.map((cat) => (
              <Button
                key={cat.id}
                size="sm"
                variant={selectedCategory === cat.id ? 'primary' : 'secondary'}
                onClick={() => setSelectedCategory(cat.id)}
              >
                {cat.name}
              </Button>
            ))}
          </div>
        </div>

        {/* Product Cards Grid */}
        <div className="flex-1 overflow-y-auto grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 pr-1">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              onClick={() => addToCart(item)}
              className="flex flex-col justify-between p-3 rounded-xl border border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)] hover:border-[var(--color-essenziat-accent)] cursor-pointer transition-all hover:shadow-sm"
            >
              <div>
                <div className="text-sm font-semibold text-[var(--color-esenziat-text)] leading-snug">
                  {item.name}
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="font-mono text-sm font-bold text-[var(--color-essenziat-accent)]">
                  ₹{Number(item.base_price).toFixed(2)}
                </span>
                <span className="text-xs bg-[var(--color-esenziat-surface-2)] px-2 py-0.5 rounded text-[var(--color-esenziat-text-muted)]">
                  + Add
                </span>
              </div>
            </div>
          ))}
          {filteredItems.length === 0 && !loading && (
            <div className="col-span-full py-12 text-center text-sm text-[var(--color-esenziat-text-muted)]">
              No items found matching the selection.
            </div>
          )}
        </div>
      </div>

      {/* Cart & Billing Sidebar */}
      <Card className="w-80 md:w-96 flex flex-col justify-between p-4 shadow-sm border-[var(--color-esenziat-border)]">
        <div className="flex flex-col flex-1 overflow-hidden space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--color-esenziat-border)] pb-2">
            <h2 className="font-semibold text-base text-[var(--color-esenziat-text)]">Active Order</h2>
            <Badge variant="accent">Authoritative POS</Badge>
          </div>

          {/* Order Details Header */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <Select
              label="Type"
              value={orderType}
              onChange={(e) => setOrderType(e.target.value as any)}
              options={[
                { value: 'dine_in', label: 'Dine-In' },
                { value: 'takeaway', label: 'Takeaway' },
                { value: 'delivery', label: 'Delivery' },
              ]}
            />
            {orderType === 'dine_in' ? (
              <Select
                label="Table"
                value={selectedTable}
                onChange={(e) => setSelectedTable(e.target.value)}
                options={[
                  { value: '', label: 'Select Table' },
                  ...tables.map((t) => ({
                    value: t.id,
                    label: `${t.table_number} (${t.status})`,
                  })),
                ]}
              />
            ) : (
              <Input
                label="Customer Phone"
                placeholder="Phone (optional)"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
              />
            )}
          </div>
          {orderType !== 'dine_in' && (
            <Input
              label="Guest Name"
              placeholder="Guest Name (optional)"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
            />
          )}

          {/* Cart items list */}
          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {cart.map((ci) => (
              <div
                key={ci.item.id}
                className="flex items-center justify-between p-2 rounded-lg bg-[var(--color-esenziat-surface-2)] text-xs"
              >
                <div className="flex-1 pr-2">
                  <div className="font-medium text-[var(--color-esenziat-text)]">{ci.item.name}</div>
                  <div className="text-[var(--color-esenziat-text-muted)]">
                    ₹{Number(ci.item.base_price).toFixed(2)} × {ci.quantity}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateQuantity(ci.item.id, -1)}
                    className="h-6 w-6 rounded bg-[var(--color-esenziat-surface)] border border-[var(--color-esenziat-border)] flex items-center justify-center font-bold"
                  >
                    -
                  </button>
                  <span className="w-4 text-center font-semibold">{ci.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(ci.item.id, 1)}
                    className="h-6 w-6 rounded bg-[var(--color-esenziat-surface)] border border-[var(--color-esenziat-border)] flex items-center justify-center font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
            {cart.length === 0 && (
              <div className="py-8 text-center text-xs text-[var(--color-esenziat-text-muted)]">
                Select products from the catalog to build cart
              </div>
            )}
          </div>

          {/* Bill breakdown */}
          <div className="border-t border-[var(--color-esenziat-border)] pt-2 space-y-1 text-xs">
            <div className="flex justify-between text-[var(--color-esenziat-text-muted)]">
              <span>Subtotal</span>
              <span>₹{subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center text-[var(--color-esenziat-text-muted)]">
              <span>Discount</span>
              <input
                type="number"
                min="0"
                step="1"
                placeholder="0"
                value={discountAmount || ''}
                onChange={(e) => setDiscountAmount(parseFloat(e.target.value) || 0)}
                className="w-16 text-right px-1 py-0.5 rounded border border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)]"
              />
            </div>
            <div className="flex justify-between text-[var(--color-esenziat-text-muted)]">
              <span>GST ({activeTaxRate}%)</span>
              <span>₹{taxAmount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-bold text-sm text-[var(--color-esenziat-text)] pt-1 border-t border-[var(--color-esenziat-border)]">
              <span>Total Payable</span>
              <span className="text-[var(--color-essenziat-accent)] font-mono">₹{total.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Payment & Checkout buttons */}
        <div className="border-t border-[var(--color-esenziat-border)] pt-3 space-y-2">
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={paymentMode === 'single' ? 'primary' : 'secondary'}
              onClick={() => setPaymentMode('single')}
              className="flex-1"
            >
              Direct Pay
            </Button>
            <Button
              size="sm"
              variant={paymentMode === 'split' ? 'primary' : 'secondary'}
              onClick={() => setPaymentMode('split')}
              className="flex-1"
            >
              Split Pay
            </Button>
          </div>

          {paymentMode === 'single' ? (
            <div className="flex gap-1">
              {(['cash', 'upi', 'card'] as const).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPrimaryMethod(method)}
                  className={`flex-1 py-1 rounded text-xs uppercase font-semibold border ${
                    primaryMethod === method
                      ? 'bg-[var(--color-essenziat-accent-soft)] border-[var(--color-essenziat-accent)] text-[var(--color-essenziat-accent)]'
                      : 'border-[var(--color-esenziat-border)] text-[var(--color-esenziat-text-muted)]'
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5 text-xs">
              <div>
                <span className="text-[10px] text-[var(--color-esenziat-text-muted)]">Cash (₹)</span>
                <input
                  type="number"
                  placeholder="0"
                  value={splitCash}
                  onChange={(e) => setSplitCash(e.target.value)}
                  className="w-full px-1.5 py-1 text-xs rounded border border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)]"
                />
              </div>
              <div>
                <span className="text-[10px] text-[var(--color-esenziat-text-muted)]">UPI (₹)</span>
                <input
                  type="number"
                  placeholder="0"
                  value={splitUpi}
                  onChange={(e) => setSplitUpi(e.target.value)}
                  className="w-full px-1.5 py-1 text-xs rounded border border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)]"
                />
              </div>
              <div>
                <span className="text-[10px] text-[var(--color-esenziat-text-muted)]">Card (₹)</span>
                <input
                  type="number"
                  placeholder="0"
                  value={splitCard}
                  onChange={(e) => setSplitCard(e.target.value)}
                  className="w-full px-1.5 py-1 text-xs rounded border border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)]"
                />
              </div>
            </div>
          )}

          <Button
            className="w-full mt-2"
            loading={checkoutLoading}
            disabled={cart.length === 0}
            onClick={handleCheckout}
          >
            Confirm & Complete Bill (₹{total.toFixed(2)})
          </Button>
        </div>
      </Card>

      {/* Receipt & KOT Confirmation Modal */}
      {receiptModal && (
        <Modal
          open={!!receiptModal}
          onClose={() => setReceiptModal(null)}
          title="Checkout & Receipt Verified"
          footer={<Button onClick={() => setReceiptModal(null)}>Done</Button>}
        >
          <div className="space-y-3 text-xs">
            <div className="p-2.5 rounded bg-[var(--color-esenziat-surface-2)]">
              <div className="font-semibold text-sm">Order #{receiptModal.order?.id?.slice(-8).toUpperCase()}</div>
              <div>Type: {receiptModal.order?.type} | Status: {receiptModal.order?.status}</div>
              <div>Table: {receiptModal.order?.table_id ? 'Assigned' : 'Takeaway/Online'}</div>
            </div>

            <div className="space-y-1">
              <div className="font-semibold text-xs text-[var(--color-esenziat-text-muted)] uppercase">Bill Summary</div>
              <div className="flex justify-between"><span>Subtotal:</span><span>₹{Number(receiptModal.bill?.subtotal || 0).toFixed(2)}</span></div>
              <div className="flex justify-between"><span>Discount:</span><span>-₹{Number(receiptModal.bill?.discount_amount || 0).toFixed(2)}</span></div>
              <div className="flex justify-between"><span>Taxes:</span><span>₹{Number(receiptModal.bill?.tax_amount || 0).toFixed(2)}</span></div>
              <div className="flex justify-between font-bold text-sm"><span>Total:</span><span>₹{Number(receiptModal.bill?.total_amount || 0).toFixed(2)}</span></div>
            </div>

            <div className="space-y-1 border-t border-[var(--color-esenziat-border)] pt-2">
              <div className="font-semibold text-xs text-[var(--color-esenziat-text-muted)] uppercase">Payments Captured</div>
              {receiptModal.payments?.map((p: any) => (
                <div key={p.id} className="flex justify-between">
                  <span className="capitalize">{p.method}</span>
                  <span className="font-mono">₹{Number(p.amount).toFixed(2)}</span>
                </div>
              ))}
            </div>

            {receiptModal.tickets?.length > 0 && (
              <div className="p-2 rounded bg-[var(--color-essenziat-accent-soft)] text-[var(--color-essenziat-accent)] font-medium">
                Kitchen Order Ticket (KOT #{receiptModal.tickets[0]?.ticket_number || 'Generated'}) sent to KDS station!
              </div>
            )}
          </div>
        </Modal>
      )}

      {toast && (
        <div className="fixed bottom-4 right-4 z-50">
          <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}
