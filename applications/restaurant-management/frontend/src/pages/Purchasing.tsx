import React, { useState, useEffect } from 'react';
import { Card, Table, TableHead, TableBody, TableHeadCell, TableCell, Button, Input, Select, Badge, Toast, Modal, Tabs } from '../components/ui';
import { webConfig } from '../env';

interface Supplier {
  id: string;
  name: string;
  contact_person?: string;
  email?: string;
  phone?: string;
  payment_terms?: string;
}

interface PurchaseOrder {
  id: string;
  po_number: string;
  supplier_id: string;
  supplier_name?: string;
  status: 'draft' | 'ordered' | 'partially_received' | 'received' | 'cancelled';
  total_amount: number | string;
  order_date: string;
}

export function Purchasing() {
  const [activeTab, setActiveTab] = useState<'orders' | 'suppliers'>('orders');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Supplier modal
  const [supplierModal, setSupplierModal] = useState(false);
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supTerms, setSupTerms] = useState('Net 15');

  // Goods receiving modal (GRN)
  const [receiveModal, setReceiveModal] = useState<PurchaseOrder | null>(null);
  const [receivedQty, setReceivedQty] = useState('10');
  const [rejectedQty, setRejectedQty] = useState('0');

  const apiUrl = webConfig.apiUrl;

  const loadData = async () => {
    try {
      const [supRes, poRes] = await Promise.all([
        fetch(`${apiUrl}/suppliers`),
        fetch(`${apiUrl}/purchasing/orders`),
      ]);

      const supData = supRes.ok ? await supRes.json() : { data: [] };
      const poData = poRes.ok ? await poRes.json() : { data: [] };

      setSuppliers(supData.data || []);
      setPurchaseOrders(poData.data || []);
    } catch {
      setToast({ message: 'Failed to load purchasing data', type: 'error' });
    }
  };

  useEffect(() => {
    loadData();
  }, [apiUrl]);

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${apiUrl}/suppliers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: supName,
          contact_person: supContact || undefined,
          email: supEmail || undefined,
          phone: supPhone || undefined,
          payment_terms: supTerms,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to create supplier');

      setToast({ message: 'Supplier registered successfully', type: 'success' });
      setSupplierModal(false);
      setSupName('');
      setSupContact('');
      setSupEmail('');
      setSupPhone('');
      loadData();
    } catch (err: any) {
      setToast({ message: err.message, type: 'error' });
    }
  };

  const handleReceiveGoods = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveModal) return;

    try {
      const res = await fetch(`${apiUrl}/purchasing/orders/${receiveModal.id}/receive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [
            {
              received_quantity: parseFloat(receivedQty) || 0,
              rejected_quantity: parseFloat(rejectedQty) || 0,
            },
          ],
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Goods receipt note creation failed');

      setToast({ message: 'GRN processed & stock ledger updated atomically', type: 'success' });
      setReceiveModal(null);
      loadData();
    } catch (err: any) {
      setToast({ message: err.message, type: 'error' });
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-esenziat-text)]">
            Suppliers & Purchasing
          </h1>
          <p className="text-xs text-[var(--color-esenziat-text-muted)]">
            Manage vendor profiles, purchase orders (PO), Goods Receipt Notes (GRN), and stock ledger sync.
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setSupplierModal(true)}>+ New Supplier</Button>
        </div>
      </div>

      <Tabs
        tabs={[
          { value: 'orders', label: 'Purchase Orders & GRN', count: purchaseOrders.length },
          { value: 'suppliers', label: 'Suppliers Directory', count: suppliers.length },
        ]}
        value={activeTab}
        onChange={(v) => setActiveTab(v as any)}
      />

      {activeTab === 'orders' ? (
        <Card>
          {purchaseOrders.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--color-esenziat-text-muted)]">
              No purchase orders recorded yet.
            </div>
          ) : (
            <Table>
              <TableHead>
                <tr>
                  <TableHeadCell>PO Number</TableHeadCell>
                  <TableHeadCell>Supplier</TableHeadCell>
                  <TableHeadCell>Date</TableHeadCell>
                  <TableHeadCell>Total (₹)</TableHeadCell>
                  <TableHeadCell>Status</TableHeadCell>
                  <TableHeadCell>Actions</TableHeadCell>
                </tr>
              </TableHead>
              <TableBody>
                {purchaseOrders.map((po) => (
                  <tr key={po.id}>
                    <TableCell className="font-mono font-medium">{po.po_number}</TableCell>
                    <TableCell>{po.supplier_name || 'Vendor'}</TableCell>
                    <TableCell className="text-xs text-[var(--color-esenziat-text-muted)]">
                      {new Date(po.order_date).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="font-mono">₹{Number(po.total_amount).toFixed(2)}</TableCell>
                    <TableCell>
                      <Badge variant={po.status === 'received' ? 'success' : 'warn'}>
                        {po.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {po.status !== 'received' && (
                        <Button size="sm" variant="secondary" onClick={() => setReceiveModal(po)}>
                          Receive (GRN)
                        </Button>
                      )}
                    </TableCell>
                  </tr>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      ) : (
        <Card>
          {suppliers.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--color-esenziat-text-muted)]">
              No suppliers registered yet.
            </div>
          ) : (
            <Table>
              <TableHead>
                <tr>
                  <TableHeadCell>Vendor Name</TableHeadCell>
                  <TableHeadCell>Contact Person</TableHeadCell>
                  <TableHeadCell>Phone</TableHeadCell>
                  <TableHeadCell>Email</TableHeadCell>
                  <TableHeadCell>Terms</TableHeadCell>
                </tr>
              </TableHead>
              <TableBody>
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <TableCell className="font-medium text-[var(--color-esenziat-text)]">
                      {s.name}
                    </TableCell>
                    <TableCell>{s.contact_person || '—'}</TableCell>
                    <TableCell className="font-mono text-xs">{s.phone || '—'}</TableCell>
                    <TableCell className="text-xs text-[var(--color-esenziat-text-muted)]">
                      {s.email || '—'}
                    </TableCell>
                    <TableCell>
                      <Badge variant="default">{s.payment_terms || 'Standard'}</Badge>
                    </TableCell>
                  </tr>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      {/* Register Supplier Modal */}
      {supplierModal && (
        <Modal
          open={supplierModal}
          onClose={() => setSupplierModal(false)}
          title="Register Supplier Profile"
        >
          <form onSubmit={handleCreateSupplier} className="space-y-3">
            <Input
              label="Supplier / Company Name"
              placeholder="Fresh Farm Dairy & Produce"
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              required
            />
            <Input
              label="Contact Person"
              placeholder="Rajesh Sharma"
              value={supContact}
              onChange={(e) => setSupContact(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Phone"
                placeholder="+919876543210"
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
              />
              <Input
                label="Email"
                type="email"
                placeholder="vendor@freshfarm.in"
                value={supEmail}
                onChange={(e) => setSupEmail(e.target.value)}
              />
            </div>
            <Select
              label="Payment Terms"
              value={supTerms}
              onChange={(e) => setSupTerms(e.target.value)}
              options={[
                { value: 'Immediate / Cash', label: 'Immediate / Cash' },
                { value: 'Net 15', label: 'Net 15 Days' },
                { value: 'Net 30', label: 'Net 30 Days' },
              ]}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setSupplierModal(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Supplier</Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Goods Receipt (GRN) Modal */}
      {receiveModal && (
        <Modal
          open={!!receiveModal}
          onClose={() => setReceiveModal(null)}
          title={`Receive Goods — ${receiveModal.po_number}`}
        >
          <form onSubmit={handleReceiveGoods} className="space-y-3 text-xs">
            <p className="text-[var(--color-esenziat-text-muted)]">
              Validate accepted quantity and log rejected stock. Accepted goods will update inventory current stock automatically with a traceable ledger record.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Accepted Quantity"
                type="number"
                min="0"
                step="0.01"
                value={receivedQty}
                onChange={(e) => setReceivedQty(e.target.value)}
                required
              />
              <Input
                label="Rejected Quantity (Damaged/Spoiled)"
                type="number"
                min="0"
                step="0.01"
                value={rejectedQty}
                onChange={(e) => setRejectedQty(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <Button variant="ghost" onClick={() => setReceiveModal(null)}>
                Cancel
              </Button>
              <Button type="submit">Confirm & Post to Ledger</Button>
            </div>
          </form>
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
