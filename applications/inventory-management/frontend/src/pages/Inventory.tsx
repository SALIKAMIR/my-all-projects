import { useEffect, useState } from 'react';
import { Boxes, Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, type ProductQuery } from '../api';
import { useApi } from '../lib/useApi';
import { money, downloadCsv } from '../lib/format';
import { useToast } from '../components/Toast';
import { Panel, Modal, EmptyState } from '../components/ui';
import type { Product } from '../types';

interface ProductFormData {
  name: string;
  sku: string;
  category_id: string;
  supplier_id: string;
  cost_price: string;
  sell_price: string;
  gst_rate: string;
  stock: string;
  warehouse_id: string;
  reorder_level: string;
  unit: string;
  barcode: string;
  description: string;
}

const emptyForm: ProductFormData = {
  name: '',
  sku: '',
  category_id: '',
  supplier_id: '',
  cost_price: '',
  sell_price: '',
  gst_rate: '5',
  stock: '0',
  warehouse_id: '',
  reorder_level: '10',
  unit: 'pcs',
  barcode: '',
  description: '',
};

export default function Inventory() {
  const toast = useToast();
  const [query, setQuery] = useState<ProductQuery>({ q: '', category: '', supplier: '', state: '', page: 1, limit: 15 });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formData, setFormData] = useState<ProductFormData>(emptyForm);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<Product | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data, refresh } = useApi(() => api.products(query), [query]);
  const { data: categories } = useApi(() => api.categories());
  const { data: suppliers } = useApi(() => api.suppliers());
  const { data: warehouses } = useApi(() => api.warehouses({ limit: 50 }));

  useEffect(() => {
    if (!modalOpen || formData.warehouse_id || !warehouses?.items?.length) return;
    setFormData((prev) => ({ ...prev, warehouse_id: String(warehouses.items[0].id) }));
  }, [modalOpen, warehouses, formData.warehouse_id]);

  const items = data?.items || [];
  const total = data?.total || 0;
  const totalPages = data?.pages || 1;

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setFormData(emptyForm);
    setModalOpen(true);
  };

  const handleOpenEdit = (p: Product) => {
    setEditingProduct(p);
    setFormData({
      name: p.name,
      sku: p.sku,
      category_id: p.category_id ? String(p.category_id) : '',
      supplier_id: p.supplier_id ? String(p.supplier_id) : '',
      cost_price: String(p.cost_price),
      sell_price: String(p.sell_price),
      gst_rate: String(p.gst_rate),
      stock: String(p.stock),
      warehouse_id: '',
      reorder_level: String(p.reorder_level),
      unit: p.unit || 'pcs',
      barcode: p.barcode || '',
      description: p.description || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.sku.trim()) {
      toast.show('Product name and SKU are mandatory.', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        sku: formData.sku.trim(),
        category_id: formData.category_id ? Number(formData.category_id) : null,
        supplier_id: formData.supplier_id ? Number(formData.supplier_id) : null,
        cost_price: Number(formData.cost_price) || 0,
        sell_price: Number(formData.sell_price) || 0,
        gst_rate: Number(formData.gst_rate) || 5,
        stock: Number(formData.stock) || 0,
        warehouse_id: formData.warehouse_id ? Number(formData.warehouse_id) : undefined,
        reorder_level: Number(formData.reorder_level) || 0,
        unit: formData.unit.trim() || 'pcs',
        barcode: formData.barcode.trim(),
        description: formData.description.trim(),
      };

      if (editingProduct) {
        await api.updateProduct(editingProduct.id, payload);
        toast.show('Product updated successfully.', 'emerald');
      } else {
        await api.createProduct(payload);
        toast.show('Product created successfully.', 'emerald');
      }

      setModalOpen(false);
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Operation failed', 'rose');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    setIsSubmitting(true);
    try {
      await api.deleteProduct(deleteConfirm.id);
      toast.show('Product removed from catalog.', 'emerald');
      setDeleteConfirm(null);
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to delete product', 'rose');
    } finally {
      setIsSubmitting(false);
    }
  };

  const exportProducts = () => {
    if (!items.length) return;
    const exportData = items.map((p) => ({
      SKU: p.sku,
      Name: p.name,
      Category: p.category_name || '',
      Supplier: p.supplier_name || '',
      CostPrice: p.cost_price,
      SellPrice: p.sell_price,
      Stock: p.stock,
      Unit: p.unit,
      ReorderLevel: p.reorder_level,
      Valuation: p.cost_value,
    }));
    downloadCsv(exportData, `catalog-export-${new Date().toISOString().slice(0, 10)}.csv`);
    toast.show('Catalog CSV generated.', 'cyan');
  };

  return (
    <div className="page">
      {/* Header & Controls */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Product & Stock Catalog</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Central inventory master data, multi-variant hierarchy, and real-time stock valuation.
          </p>
        </div>

        <div className="toolbar">
          <button className="btn sm" onClick={exportProducts}>
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button className="btn sm primary" onClick={handleOpenAdd}>
            <Plus size={14} />
            <span>New Master SKU</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="card" style={{ padding: '16px 20px' }}>
        <div className="toolbar">
          <div className="search">
            <Search size={15} />
            <input
              type="text"
              className="input"
              placeholder="Search by name, SKU, or barcode..."
              value={query.q || ''}
              onChange={(e) => setQuery((prev) => ({ ...prev, q: e.target.value, page: 1 }))}
            />
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="select"
              style={{ width: 170 }}
              value={query.category || ''}
              onChange={(e) => setQuery((prev) => ({ ...prev, category: e.target.value, page: 1 }))}
            >
              <option value="">All Categories</option>
              {categories?.items?.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>

            <select
              className="select"
              style={{ width: 170 }}
              value={query.supplier || ''}
              onChange={(e) => setQuery((prev) => ({ ...prev, supplier: e.target.value, page: 1 }))}
            >
              <option value="">All Suppliers</option>
              {suppliers?.items?.map((s) => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>

            <select
              className="select"
              style={{ width: 150 }}
              value={query.state || ''}
              onChange={(e) => setQuery((prev) => ({ ...prev, state: e.target.value, page: 1 }))}
            >
              <option value="">All Stock States</option>
              <option value="healthy">Healthy Stock</option>
              <option value="low">Low Stock</option>
              <option value="out">Out of Stock</option>
            </select>

            <button className="btn sm ghost" onClick={() => setQuery({ q: '', category: '', supplier: '', state: '', page: 1, limit: 15 })}>
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Product Master Table */}
      <Panel title={`Active SKUs (${total})`} flush>
        {items.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Product Details</th>
                  <th>SKU / Barcode</th>
                  <th>Category</th>
                  <th className="num">Cost / Sell</th>
                  <th className="num">Stock Level</th>
                  <th className="num">Valuation</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="cell-main">
                        <div className="avatar-emoji">📦</div>
                        <div>
                          <div className="cell-title" style={{ cursor: 'pointer' }} onClick={() => setDetailProduct(p)}>
                            {p.name}
                          </div>
                          <div className="cell-sub">{p.supplier_name || 'Direct Procurement'}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 600 }}>{p.sku}</div>
                      {p.barcode ? <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{p.barcode}</div> : null}
                    </td>
                    <td>
                      <span className="badge" style={{ textTransform: 'none' }}>
                        {p.category_name || 'General'}
                      </span>
                    </td>
                    <td className="num">
                      <div style={{ fontWeight: 600 }}>{money(p.sell_price)}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Cost: {money(p.cost_price)}</div>
                    </td>
                    <td className="num">
                      <div style={{ fontWeight: 700, fontSize: 14, color: p.stock <= 0 ? 'var(--rose)' : p.stock <= p.reorder_level ? 'var(--accent-amber)' : 'var(--surface-secondary)' }}>
                        {p.stock} {p.unit}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Reorder at {p.reorder_level}</div>
                    </td>
                    <td className="num" style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                      {money(p.cost_value)}
                    </td>
                    <td>
                      <span className={`badge ${p.stock <= 0 ? 'danger' : p.stock <= p.reorder_level ? 'warning' : 'active'}`}>
                        {p.stock <= 0 ? 'Stockout' : p.stock <= p.reorder_level ? 'Low Stock' : 'Optimal'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button className="btn sm icon ghost" onClick={() => handleOpenEdit(p)} title="Edit SKU">
                          <Pencil size={13} />
                        </button>
                        <button className="btn sm icon danger" onClick={() => setDeleteConfirm(p)} title="Delete SKU">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Boxes size={32} />}
            title="No Products Match Filter"
            sub="Try adjusting your search criteria or add a new master product SKU."
            action={
              <button className="btn sm primary" onClick={handleOpenAdd}>
                <Plus size={13} />
                <span>Create Product</span>
              </button>
            }
          />
        )}

        {/* Pagination Controls */}
        {totalPages > 1 ? (
          <div style={{ padding: '12px 20px', borderTop: '1px solid var(--surface-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Showing Page {query.page} of {totalPages}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="btn sm"
                disabled={(query.page ?? 1) <= 1}
                onClick={() => setQuery((prev) => ({ ...prev, page: Math.max(1, (prev.page ?? 1) - 1) }))}
              >
                Previous
              </button>
              <button
                className="btn sm"
                disabled={(query.page ?? 1) >= totalPages}
                onClick={() => setQuery((prev) => ({ ...prev, page: (prev.page ?? 1) + 1 }))}
              >
                Next
              </button>
            </div>
          </div>
        ) : null}
      </Panel>

      {/* Product Master Creation/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProduct ? 'Update Product SKU' : 'Register Master Product SKU'}
        sub="Provide detailed master catalog specifications and inventory controls."
        size="lg"
        footer={
          <>
            <button className="btn" onClick={() => setModalOpen(false)} disabled={isSubmitting}>
              Cancel
            </button>
            <button className="btn primary" onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingProduct ? 'Save Updates' : 'Create Master SKU'}
            </button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="form-grid">
          <div className="field">
            <label className="label">Product Name *</label>
            <input
              type="text"
              className="input"
              required
              value={formData.name}
              onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="e.g. Classic Cotton Crewneck"
            />
          </div>

          <div className="field">
            <label className="label">SKU Code *</label>
            <input
              type="text"
              className="input"
              required
              value={formData.sku}
              onChange={(e) => setFormData((prev) => ({ ...prev, sku: e.target.value.toUpperCase() }))}
              placeholder="e.g. APP-CTN-001"
            />
          </div>

          <div className="field">
            <label className="label">Category</label>
            <select
              className="select"
              value={formData.category_id}
              onChange={(e) => setFormData((prev) => ({ ...prev, category_id: e.target.value }))}
            >
              <option value="">Unassigned</option>
              {categories?.items?.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="label">Primary Supplier</label>
            <select
              className="select"
              value={formData.supplier_id}
              onChange={(e) => setFormData((prev) => ({ ...prev, supplier_id: e.target.value }))}
            >
              <option value="">Unassigned</option>
              {suppliers?.items?.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="label">Cost Price (₹)</label>
            <input
              type="number"
              step="0.01"
              className="input"
              value={formData.cost_price}
              onChange={(e) => setFormData((prev) => ({ ...prev, cost_price: e.target.value }))}
              placeholder="0.00"
            />
          </div>

          <div className="field">
            <label className="label">Selling Price (₹)</label>
            <input
              type="number"
              step="0.01"
              className="input"
              value={formData.sell_price}
              onChange={(e) => setFormData((prev) => ({ ...prev, sell_price: e.target.value }))}
              placeholder="0.00"
            />
          </div>

          <div className="field">
            <label className="label">Current Stock</label>
            <input
              type="number"
              className="input"
              value={formData.stock}
              onChange={(e) => setFormData((prev) => ({ ...prev, stock: e.target.value }))}
            />
          </div>

          <div className="field">
            <label className="label">Stock Warehouse</label>
            <select
              className="select"
              value={formData.warehouse_id}
              onChange={(e) => setFormData((prev) => ({ ...prev, warehouse_id: e.target.value }))}
            >
              {(warehouses?.items ?? []).map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>{warehouse.name} ({warehouse.code})</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="label">Reorder Safety Level</label>
            <input
              type="number"
              className="input"
              value={formData.reorder_level}
              onChange={(e) => setFormData((prev) => ({ ...prev, reorder_level: e.target.value }))}
            />
          </div>

          <div className="field">
            <label className="label">Unit of Measure</label>
            <input
              type="text"
              className="input"
              value={formData.unit}
              onChange={(e) => setFormData((prev) => ({ ...prev, unit: e.target.value }))}
              placeholder="pcs, kg, box"
            />
          </div>

          <div className="field">
            <label className="label">Barcode / GTIN</label>
            <input
              type="text"
              className="input"
              value={formData.barcode}
              onChange={(e) => setFormData((prev) => ({ ...prev, barcode: e.target.value }))}
            />
          </div>

          <div className="field span-2">
            <label className="label">Specifications & Description</label>
            <textarea
              className="textarea"
              value={formData.description}
              onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Material breakdown, notes, or product details..."
            />
          </div>
        </form>
      </Modal>

      {/* Product Detail Drawer / Inspection */}
      <Modal
        open={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        title={detailProduct?.name || 'Product Details'}
        sub={`SKU: ${detailProduct?.sku}`}
        size="md"
        footer={
          <button className="btn" onClick={() => setDetailProduct(null)}>
            Close
          </button>
        }
      >
        {detailProduct ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="stats-grid">
              <div className="stat" style={{ padding: 14 }}>
                <div className="stat-label">On Hand Stock</div>
                <div className="stat-value">{detailProduct.stock} {detailProduct.unit}</div>
              </div>
              <div className="stat" style={{ padding: 14 }}>
                <div className="stat-label">Valuation</div>
                <div className="stat-value">{money(detailProduct.cost_value)}</div>
              </div>
            </div>

            <div style={{ fontSize: 13, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--surface-border)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Category:</span>
                <b>{detailProduct.category_name || 'None'}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--surface-border)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Supplier:</span>
                <b>{detailProduct.supplier_name || 'None'}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--surface-border)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Cost / Sell:</span>
                <b>{money(detailProduct.cost_price)} / {money(detailProduct.sell_price)}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--surface-border)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Reorder Threshold:</span>
                <b>{detailProduct.reorder_level} {detailProduct.unit}</b>
              </div>
            </div>

            {detailProduct.description ? (
              <div style={{ fontSize: 13, backgroundColor: 'var(--surface-subtle)', padding: 12, borderRadius: 6 }}>
                <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--surface-secondary)' }}>Specifications:</div>
                <div style={{ color: 'var(--text-muted)' }}>{detailProduct.description}</div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteConfirm)}
        onClose={() => setDeleteConfirm(null)}
        title="Confirm Product Deletion"
        sub="Destructive Action"
        size="sm"
        footer={
          <>
            <button className="btn" onClick={() => setDeleteConfirm(null)} disabled={isSubmitting}>
              Cancel
            </button>
            <button className="btn danger" onClick={handleDelete} disabled={isSubmitting}>
              {isSubmitting ? 'Deleting...' : 'Delete Master SKU'}
            </button>
          </>
        }
      >
        <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          Are you sure you want to permanently remove <b>{deleteConfirm?.name}</b> ({deleteConfirm?.sku})?
          This action will unlink historical movements and transactions.
        </p>
      </Modal>
    </div>
  );
}
