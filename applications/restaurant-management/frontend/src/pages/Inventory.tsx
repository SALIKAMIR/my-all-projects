import { useState, useEffect, useCallback, type FormEvent } from 'react';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Badge, Modal, Input, Select, Empty, Tabs, Skeleton, Toast } from '../components/ui';
import { webConfig } from '../env';

interface InventoryItem {
  id: string;
  name: string;
  sku?: string | null;
  unit?: string | null;
  branch_id?: string | null;
  available_stock?: number | string | null;
  current_stock?: number | string | null;
  min_stock_level?: number | string | null;
  cost_price?: number | string | null;
  reorder_quantity?: number | string | null;
}

interface ValuationLine {
  id: string;
  name: string;
  current_stock?: number | string | null;
  cost_price?: number | string | null;
}

interface InventoryValuation {
  items: ValuationLine[];
  summary: {
    total_value: number | string;
    currency?: string;
  };
}

interface RecipeLine {
  id: string;
  name: string;
  portions_yield?: number;
  preparation_time_minutes?: number;
  ingredients?: { name: string; quantity: number; unit: string; cost: number }[];
}

interface ToastState {
  message: string;
  type: 'success' | 'error' | 'warn';
}

const EMPTY_FORM = { name: '', sku: '', unit: 'pcs', cost_price: '', min_stock_level: '' };
const EMPTY_VALUATION: InventoryValuation = { items: [], summary: { total_value: 0, currency: 'INR' } };

export function Inventory() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [alerts, setAlerts] = useState<InventoryItem[]>([]);
  const [valuation, setValuation] = useState<InventoryValuation>(EMPTY_VALUATION);
  const [recipes, setRecipes] = useState<RecipeLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [activeTab, setActiveTab] = useState('items');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [stockInItem, setStockInItem] = useState<InventoryItem | null>(null);
  const [stockInQty, setStockInQty] = useState('');
  const [stockInError, setStockInError] = useState<string | null>(null);

  const apiUrl = webConfig.apiUrl;

  const loadInventory = useCallback(async () => {
    try {
      const [itemsRes, alertsRes, valuationRes, recipesRes] = await Promise.all([
        fetch(`${apiUrl}/inventory/items`),
        fetch(`${apiUrl}/inventory/alerts/low-stock`),
        fetch(`${apiUrl}/inventory/valuation`),
        fetch(`${apiUrl}/recipes`),
      ]);

      const itemsBody = itemsRes.ok ? await itemsRes.json() : { items: [] };
      const alertsBody = alertsRes.ok ? await alertsRes.json() : { items: [] };
      const valuationBody: InventoryValuation = valuationRes.ok
        ? await valuationRes.json()
        : EMPTY_VALUATION;
      const recipesBody = recipesRes.ok ? await recipesRes.json() : { data: [] };

      setItems((itemsBody.items || []) as InventoryItem[]);
      setAlerts((alertsBody.items || []) as InventoryItem[]);
      setValuation(valuationBody);
      setRecipes(recipesBody.data || []);
      setError(null);
    } catch {
      setError('Failed to load inventory.');
    } finally {
      setLoading(false);
    }
  }, [apiUrl]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const createItem = async () => {
    setError(null);
    try {
      const res = await fetch(`${apiUrl}/inventory/ingredients`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          sku: form.sku || undefined,
          unit: form.unit,
          cost_price: parseFloat(form.cost_price) || 0,
          min_stock_level: parseFloat(form.min_stock_level) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data.error?.message as string) || 'Failed to create ingredient.');
      setModalOpen(false);
      setForm(EMPTY_FORM);
      setToast({ message: 'Ingredient created.', type: 'success' });
      await loadInventory();
    } catch (err) {
      const message = (err as Error).message;
      setError(message);
      setToast({ message, type: 'error' });
    }
  };

  const openStockIn = (item: InventoryItem) => {
    setStockInItem(item);
    setStockInQty('');
    setStockInError(null);
  };

  const submitStockIn = async () => {
    if (!stockInItem) return;

    if (!stockInItem.branch_id) {
      setStockInError('This item has no branch assigned, so stock cannot be booked against an outlet.');
      return;
    }

    const quantity = parseFloat(stockInQty);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setStockInError('Enter a quantity greater than zero.');
      return;
    }

    try {
      const res = await fetch(`${apiUrl}/inventory/stock-in`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inventory_item_id: stockInItem.id,
          branch_id: stockInItem.branch_id,
          quantity,
          unit: stockInItem.unit || 'pcs',
          reference_type: 'manual',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data.error?.message as string) || 'Stock in failed.');
      setStockInItem(null);
      setStockInQty('');
      setToast({ message: 'Stock in recorded.', type: 'success' });
      await loadInventory();
    } catch (err) {
      const message = (err as Error).message;
      setStockInError(message);
      setToast({ message, type: 'error' });
    }
  };

  if (loading && items.length === 0) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Card><Skeleton className="h-48 w-full" /></Card>
      </div>
    );
  }

  const totalInventoryValue = Number(valuation.summary.total_value || 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Inventory & Costing</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Raw materials, recipes, food cost, and stock valuation.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setActiveTab('alerts')}>Alerts</Button>
          <Button onClick={() => setModalOpen(true)}>New Ingredient</Button>
        </div>
      </div>

      <Tabs tabs={[
        { value: 'items', label: 'Items', count: items.length },
        { value: 'alerts', label: 'Low Stock', count: alerts.length },
        { value: 'recipes', label: 'Recipes', count: recipes.length },
        { value: 'valuation', label: 'Valuation' },
      ]} value={activeTab} onChange={setActiveTab} />

      {activeTab === 'items' && (
        <Card>
          {items.length === 0 ? (
            <Empty message="No inventory items yet. Add ingredients to begin tracking stock." action={<Button onClick={() => setModalOpen(true)}>New Ingredient</Button>} />
          ) : (
            <Table>
              <TableHead>
                <tr>
                  <TableHeadCell>Name</TableHeadCell>
                  <TableHeadCell>SKU</TableHeadCell>
                  <TableHeadCell>Current Stock</TableHeadCell>
                  <TableHeadCell>Min Level</TableHeadCell>
                  <TableHeadCell>Cost</TableHeadCell>
                  <TableHeadCell>Value</TableHeadCell>
                  <TableHeadCell>Status</TableHeadCell>
                  <TableHeadCell>Actions</TableHeadCell>
                </tr>
              </TableHead>
              <TableBody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell className="text-[var(--color-esenziat-text-muted)] font-mono text-xs">{item.sku || '—'}</TableCell>
                    <TableCell>
                      <span className={Number(item.available_stock || 0) <= Number(item.min_stock_level || 0) ? 'text-[var(--color-esenziat-warn)]' : ''}>
                        {Number(item.available_stock || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })} {item.unit}
                      </span>
                    </TableCell>
                    <TableCell className="text-[var(--color-esenziat-text-muted)]">{Number(item.min_stock_level || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="text-[var(--color-esenziat-text-muted)]">₹{Number(item.cost_price || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="font-medium">₹{(Number(item.available_stock || 0) * Number(item.cost_price || 0)).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                    <TableCell>
                      {Number(item.available_stock || 0) <= Number(item.min_stock_level || 0) ? (
                        <Badge variant="warn">Low</Badge>
                      ) : (
                        <Badge variant="success">OK</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button size="sm" variant="secondary" onClick={() => openStockIn(item)}>Stock in</Button>
                    </TableCell>
                  </tr>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      {activeTab === 'alerts' && (
        <Card>
          {alerts.length === 0 ? (
            <Empty message="No low-stock alerts right now." />
          ) : (
            <Table>
              <TableHead>
                <tr>
                  <TableHeadCell>Item</TableHeadCell>
                  <TableHeadCell>Available</TableHeadCell>
                  <TableHeadCell>Min Level</TableHeadCell>
                  <TableHeadCell>Reorder Qty</TableHeadCell>
                </tr>
              </TableHead>
              <TableBody>
                {alerts.map((alert) => (
                  <tr key={alert.id}>
                    <TableCell className="font-medium">{alert.name}</TableCell>
                    <TableCell className="text-[var(--color-esenziat-warn)] font-medium">{Number(alert.available_stock || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="text-[var(--color-esenziat-text-muted)]">{Number(alert.min_stock_level || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="text-[var(--color-esenziat-text-muted)]">{Number(alert.reorder_quantity || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                  </tr>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      {activeTab === 'recipes' && (
        <Card>
          {recipes.length === 0 ? (
            <Empty message="No recipes configured yet." />
          ) : (
            <Table>
              <TableHead>
                <tr>
                  <TableHeadCell>Recipe Name</TableHeadCell>
                  <TableHeadCell>Portions Yield</TableHeadCell>
                  <TableHeadCell>Prep Time</TableHeadCell>
                  <TableHeadCell>Status</TableHeadCell>
                </tr>
              </TableHead>
              <TableBody>
                {recipes.map((r) => (
                  <tr key={r.id}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="font-mono text-xs">{r.portions_yield ?? 1} portions</TableCell>
                    <TableCell className="text-[var(--color-esenziat-text-muted)]">{r.preparation_time_minutes ?? 15} mins</TableCell>
                    <TableCell><Badge variant="accent">Configured</Badge></TableCell>
                  </tr>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      {activeTab === 'valuation' && (
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--color-esenziat-text)]">Total Inventory Value</h2>
            <span className="text-2xl font-semibold text-[var(--color-essenziat-accent)]">₹{totalInventoryValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
          </div>
          <p className="text-xs text-[var(--color-esenziat-text-muted)] mb-4">Estimated value based on current stock and cost price. Does not include pending deductions.</p>
          {valuation.items.length === 0 ? (
            <Empty message="No valuation data available yet." />
          ) : (
            <Table>
              <TableHead>
                <tr>
                  <TableHeadCell>Item</TableHeadCell>
                  <TableHeadCell>Quantity</TableHeadCell>
                  <TableHeadCell>Unit Cost</TableHeadCell>
                  <TableHeadCell>Value</TableHeadCell>
                </tr>
              </TableHead>
              <TableBody>
                {valuation.items.map((line) => (
                  <tr key={line.id}>
                    <TableCell className="font-medium text-sm">{line.name}</TableCell>
                    <TableCell className="text-[var(--color-esenziat-text-muted)]">{Number(line.current_stock || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="text-[var(--color-esenziat-text-muted)]">₹{Number(line.cost_price || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                    <TableCell className="font-medium">₹{(Number(line.current_stock || 0) * Number(line.cost_price || 0)).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                  </tr>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Ingredient" footer={
        <>
          <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
          <Button onClick={() => void createItem()}>Create</Button>
        </>
      }>
        <form onSubmit={(event: FormEvent) => { event.preventDefault(); void createItem(); }} className="space-y-4">
          <Input label="Ingredient Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Paneer" required />
          <Input label="SKU (optional)" value={form.sku} onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))} placeholder="ING-001" />
          <Select label="Unit" value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))} options={[
            { value: 'pcs', label: 'Pieces' },
            { value: 'kg', label: 'Kilograms' },
            { value: 'litre', label: 'Litres' },
            { value: 'g', label: 'Grams' },
          ]} />
          <Input label="Cost Price (₹)" type="number" min="0" step="0.01" value={form.cost_price} onChange={(e) => setForm((f) => ({ ...f, cost_price: e.target.value }))} placeholder="40" />
          <Input label="Min Stock Level" type="number" min="0" step="1" value={form.min_stock_level} onChange={(e) => setForm((f) => ({ ...f, min_stock_level: e.target.value }))} placeholder="10" />
          {error && <p className="text-sm text-[var(--color-esenziat-error)]">{error}</p>}
        </form>
      </Modal>

      <Modal
        open={stockInItem !== null}
        onClose={() => setStockInItem(null)}
        title={`Stock In — ${stockInItem?.name ?? ''}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setStockInItem(null)}>Cancel</Button>
            <Button onClick={() => void submitStockIn()}>Record Stock In</Button>
          </>
        }
      >
        <form onSubmit={(event: FormEvent) => { event.preventDefault(); void submitStockIn(); }} className="space-y-4">
          <p className="text-xs text-[var(--color-esenziat-text-muted)]">
            Current stock: {Number(stockInItem?.available_stock || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })} {stockInItem?.unit || ''}
          </p>
          <Input
            label={`Quantity received (${stockInItem?.unit || 'pcs'})`}
            type="number"
            min="0"
            step="0.01"
            value={stockInQty}
            onChange={(e) => setStockInQty(e.target.value)}
            placeholder="10"
            required
          />
          {stockInError && <p className="text-sm text-[var(--color-esenziat-error)]">{stockInError}</p>}
        </form>
      </Modal>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50">
          <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}
