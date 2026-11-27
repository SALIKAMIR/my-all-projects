import { useState, useEffect } from 'react';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Badge, Modal, Input, Select, Empty, Tabs, Skeleton } from '../components/ui';
import { webConfig } from '../env';

export function Menu() {
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [catModal, setCatModal] = useState(false);
  const [itemModal, setItemModal] = useState(false);
  const [catForm, setCatForm] = useState({ name: '' });
  const [itemForm, setItemForm] = useState({ name: '', category_id: '', base_price: '', sold_out: false });
  const [formError, setFormError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('items');

  const apiUrl = webConfig.apiUrl;

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(`${apiUrl}/menus/categories`),
      fetch(`${apiUrl}/menus/items`),
    ])
      .then(async ([cRes, iRes]) => {
        const cats = cRes.ok ? await cRes.json() : { items: [] };
        const its = iRes.ok ? await iRes.json() : { items: [] };
        if (!cancelled) {
          setCategories(cats.items || []);
          setItems(its.items || []);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load menu.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const createCategory = async () => {
    setFormError(null);
    try {
      const res = await fetch(`${apiUrl}/menus/categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: catForm.name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data.error?.message as string) || 'Failed to create category.');
      setCategories((prev) => [...prev, data.item]);
      setCatModal(false);
      setCatForm({ name: '' });
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  const createItem = async () => {
    setFormError(null);
    try {
      const res = await fetch(`${apiUrl}/menus/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: itemForm.name,
          category_id: itemForm.category_id || null,
          base_price: parseFloat(itemForm.base_price) || 0,
          sold_out: itemForm.sold_out,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data.error?.message as string) || 'Failed to create item.');
      setItems((prev) => [...prev, data.item]);
      setItemModal(false);
      setItemForm({ name: '', category_id: '', base_price: '', sold_out: false });
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Tabs tabs={[{ value: 'items', label: 'Items' }, { value: 'categories', label: 'Categories' }]} value="items" onChange={() => {}} />
        <Card><Skeleton className="h-48 w-full" /></Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Menu</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Manage categories, items, variants, add-ons and combos.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setCatModal(true)}>New Category</Button>
          <Button onClick={() => setItemModal(true)}>New Item</Button>
        </div>
      </div>

      {error && <Card className="p-4 text-sm text-[var(--color-esenziat-error)] border-[var(--color-esenziat-error)]">{error}</Card>}

      <Tabs tabs={[
        { value: 'items', label: 'Items', count: items.length },
        { value: 'categories', label: 'Categories', count: categories.length },
      ]} value={activeTab} onChange={setActiveTab} />

      {activeTab === 'items' ? (
        <Card>
          {items.length === 0 ? (
            <Empty message="No menu items yet. Add items and categories to build your menu." action={<Button onClick={() => setItemModal(true)}>New Item</Button>} />
          ) : (
            <Table>
              <TableHead>
                <tr>
                  <TableHeadCell>Name</TableHeadCell>
                  <TableHeadCell>Category</TableHeadCell>
                  <TableHeadCell>Price</TableHeadCell>
                  <TableHeadCell>Status</TableHeadCell>
                </tr>
              </TableHead>
              <TableBody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell className="text-[var(--color-esenziat-text-muted)]">{item.category_id ? (categories.find((c) => c.id === item.category_id)?.name || '—') : '—'}</TableCell>
                    <TableCell className="font-mono text-sm">₹{Number(item.base_price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                    <TableCell>
                      {item.sold_out ? <Badge variant="warn">Sold Out</Badge> : item.available === false ? <Badge variant="error">Unavailable</Badge> : <Badge variant="success">Available</Badge>}
                      {item.available === false && item.sold_out === false && <Badge variant="default" className="ml-1">Hidden</Badge>}
                    </TableCell>
                  </tr>
              ))}
            </TableBody>
          </Table>
          )}
        </Card>
      ) : (
        <Card>
          {categories.length === 0 ? (
            <Empty message="No categories yet. Create categories to organize your menu." action={<Button onClick={() => setCatModal(true)}>New Category</Button>} />
          ) : (
            <Table>
              <TableHead>
                <tr>
                  <TableHeadCell>Name</TableHeadCell>
                  <TableHeadCell>Items</TableHeadCell>
                </tr>
              </TableHead>
              <TableBody>
                {categories.map((cat) => (
                  <tr key={cat.id}>
                    <TableCell className="font-medium">{cat.name}</TableCell>
                    <TableCell className="text-[var(--color-esenziat-text-muted)]">
                      {items.filter((i) => i.category_id === cat.id).length}
                    </TableCell>
                  </tr>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      <Modal open={catModal} onClose={() => setCatModal(false)} title="New Category" footer={
        <>
          <Button variant="ghost" onClick={() => setCatModal(false)}>Cancel</Button>
          <Button onClick={createCategory}>Create</Button>
        </>
      }>
        <form onSubmit={(e) => { e.preventDefault(); createCategory(); }} className="space-y-4">
          <Input label="Category Name" value={catForm.name} onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))} placeholder="Starters" required />
          {formError && <p className="text-sm text-[var(--color-esenziat-error)]">{formError}</p>}
        </form>
      </Modal>

      <Modal open={itemModal} onClose={() => setItemModal(false)} title="New Menu Item" footer={
        <>
          <Button variant="ghost" onClick={() => setItemModal(false)}>Cancel</Button>
          <Button onClick={createItem}>Create</Button>
        </>
      }>
        <form onSubmit={(e) => { e.preventDefault(); createItem(); }} className="space-y-4">
          <Input label="Item Name" value={itemForm.name} onChange={(e) => setItemForm((f) => ({ ...f, name: e.target.value }))} placeholder="Paneer Tikka" required />
          <Select label="Category" value={itemForm.category_id} onChange={(e) => setItemForm((f) => ({ ...f, category_id: e.target.value }))} options={[
            { value: '', label: '(No category)' },
            ...categories.map((c) => ({ value: c.id, label: c.name })),
          ]} />
          <Input label="Base Price (₹)" type="number" min="0" step="0.01" value={itemForm.base_price} onChange={(e) => setItemForm((f) => ({ ...f, base_price: e.target.value }))} placeholder="120" required />
          <label className="flex items-center gap-2 text-sm text-[var(--color-esenziat-text)]">
            <input type="checkbox" checked={itemForm.sold_out} onChange={(e) => setItemForm((f) => ({ ...f, sold_out: e.target.checked }))} className="rounded border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)]" />
            Mark as sold out
          </label>
          {formError && <p className="text-sm text-[var(--color-esenziat-error)]">{formError}</p>}
        </form>
      </Modal>
    </div>
  );
}
