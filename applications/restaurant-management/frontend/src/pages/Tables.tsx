import React, { useState, useEffect } from 'react';
import { Card, Button, Input, Select, Badge, Toast, Modal } from '../components/ui';
import { webConfig } from '../env';

interface DiningArea {
  id: string;
  name: string;
  code?: string;
  sort_order?: number;
}

interface RestaurantTable {
  id: string;
  table_number: string;
  name?: string;
  area_id?: string;
  capacity: number;
  shape: string;
  status: 'available' | 'occupied' | 'reserved' | 'cleaning' | 'out_of_service';
  position_x: number;
  position_y: number;
}

export function Tables() {
  const [areas, setAreas] = useState<DiningArea[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Modal controls
  const [createTableModal, setCreateTableModal] = useState(false);
  const [transferModal, setTransferModal] = useState<RestaurantTable | null>(null);
  const [targetTableId, setTargetTableId] = useState('');

  // Table form
  const [tableNumber, setTableNumber] = useState('');
  const [tableName, setTableName] = useState('');
  const [capacity, setCapacity] = useState('4');
  const [shape, setShape] = useState('rectangle');
  const [formAreaId, setFormAreaId] = useState('');

  const apiUrl = webConfig.apiUrl;

  const loadData = async () => {
    try {
      const [areasRes, tablesRes] = await Promise.all([
        fetch(`${apiUrl}/tables/areas`),
        fetch(`${apiUrl}/tables`),
      ]);

      const areasData = areasRes.ok ? await areasRes.json() : { data: [] };
      const tablesData = tablesRes.ok ? await tablesRes.json() : { data: [] };

      const areaList = areasData.data || [];
      setAreas(areaList);
      setTables(tablesData.data || []);
      if (areaList.length > 0 && selectedArea === 'all') {
        setFormAreaId(areaList[0].id);
      }
    } catch {
      setToast({ message: 'Failed to load floor tables', type: 'error' });
    }
  };

  useEffect(() => {
    loadData();
  }, [apiUrl]);

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tableNumber) {
      setToast({ message: 'Table number is required', type: 'error' });
      return;
    }

    try {
      const res = await fetch(`${apiUrl}/tables`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table_number: tableNumber,
          name: tableName || undefined,
          capacity: parseInt(capacity, 10) || 4,
          shape,
          area_id: formAreaId || undefined,
          position_x: Math.floor(Math.random() * 400) + 50,
          position_y: Math.floor(Math.random() * 300) + 50,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to create table');

      setToast({ message: `Table ${tableNumber} created successfully`, type: 'success' });
      setCreateTableModal(false);
      setTableNumber('');
      setTableName('');
      loadData();
    } catch (err: any) {
      setToast({ message: err.message, type: 'error' });
    }
  };

  const updateTableStatus = async (tableId: string, status: string) => {
    try {
      const endpoint = status === 'occupied' ? 'occupy' : status === 'available' ? 'vacate' : null;
      let res;
      if (endpoint) {
        res = await fetch(`${apiUrl}/tables/${tableId}/${endpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
      } else {
        res = await fetch(`${apiUrl}/tables/${tableId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        });
      }

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error?.message || 'Failed to update table status');
      }

      setToast({ message: 'Table updated successfully', type: 'success' });
      loadData();
    } catch (err: any) {
      setToast({ message: err.message, type: 'error' });
    }
  };

  const handleTransfer = async () => {
    if (!transferModal || !targetTableId) return;

    try {
      const res = await fetch(`${apiUrl}/tables/${transferModal.id}/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_table_id: targetTableId,
          reason: 'Guest requested table change',
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Transfer failed');

      setToast({ message: 'Table transferred successfully!', type: 'success' });
      setTransferModal(null);
      setTargetTableId('');
      loadData();
    } catch (err: any) {
      setToast({ message: err.message, type: 'error' });
    }
  };

  const filteredTables = tables.filter(
    (t) => selectedArea === 'all' || t.area_id === selectedArea
  );

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'available':
        return <Badge variant="success">Available</Badge>;
      case 'occupied':
        return <Badge variant="accent">Occupied</Badge>;
      case 'reserved':
        return <Badge variant="warn">Reserved</Badge>;
      case 'cleaning':
        return <Badge variant="default">Cleaning</Badge>;
      default:
        return <Badge variant="default">{status}</Badge>;
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-esenziat-text)]">
            Floor & Table Management
          </h1>
          <p className="text-xs text-[var(--color-esenziat-text-muted)]">
            Interactive visual floor layout, capacity states, and table transfers.
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setCreateTableModal(true)}>+ Add Table</Button>
        </div>
      </div>

      {/* Area Selector Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--color-esenziat-border)] pb-2">
        <Button
          size="sm"
          variant={selectedArea === 'all' ? 'primary' : 'secondary'}
          onClick={() => setSelectedArea('all')}
        >
          All Areas ({tables.length})
        </Button>
        {areas.map((a) => (
          <Button
            key={a.id}
            size="sm"
            variant={selectedArea === a.id ? 'primary' : 'secondary'}
            onClick={() => setSelectedArea(a.id)}
          >
            {a.name} ({tables.filter((t) => t.area_id === a.id).length})
          </Button>
        ))}
      </div>

      {/* 2D Interactive Floor Plan Canvas */}
      <Card className="flex-1 relative overflow-auto border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)] min-h-[480px] p-6">
        <div className="absolute top-3 left-4 text-xs font-mono text-[var(--color-esenziat-text-muted)]">
          2D Floor Plan • Top-View Perspective
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 mt-6">
          {filteredTables.map((t) => (
            <div
              key={t.id}
              className={`p-4 rounded-xl border transition-all flex flex-col justify-between h-40 ${
                t.status === 'occupied'
                  ? 'border-[var(--color-essenziat-accent)] bg-[var(--color-essenziat-accent-soft)]'
                  : t.status === 'available'
                  ? 'border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)] hover:border-[var(--color-essenziat-accent)]'
                  : 'border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface-2)] opacity-80'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-base text-[var(--color-esenziat-text)]">
                    {t.table_number}
                  </span>
                  {getStatusBadge(t.status)}
                </div>
                <div className="text-xs text-[var(--color-esenziat-text-muted)]">
                  {t.capacity} Seats • {t.shape}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-1 mt-2">
                {t.status === 'available' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1 text-[10px]"
                    onClick={() => updateTableStatus(t.id, 'occupied')}
                  >
                    Occupy
                  </Button>
                )}
                {t.status === 'occupied' && (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1 text-[10px]"
                      onClick={() => setTransferModal(t)}
                    >
                      Transfer
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1 text-[10px]"
                      onClick={() => updateTableStatus(t.id, 'available')}
                    >
                      Vacate
                    </Button>
                  </>
                )}
                {t.status !== 'available' && t.status !== 'occupied' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1 text-[10px]"
                    onClick={() => updateTableStatus(t.id, 'available')}
                  >
                    Set Available
                  </Button>
                )}
              </div>
            </div>
          ))}

          {filteredTables.length === 0 && (
            <div className="col-span-full py-16 text-center text-sm text-[var(--color-esenziat-text-muted)]">
              No tables configured in this dining area yet.
            </div>
          )}
        </div>
      </Card>

      {/* Create Table Modal */}
      {createTableModal && (
        <Modal
          open={createTableModal}
          onClose={() => setCreateTableModal(false)}
          title="Add New Table"
        >
          <form onSubmit={handleCreateTable} className="space-y-3">
            <Input
              label="Table Number / Code"
              placeholder="e.g. T-02"
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              required
            />
            <Input
              label="Label / Friendly Name (Optional)"
              placeholder="Window Table 2"
              value={tableName}
              onChange={(e) => setTableName(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Capacity (Seats)"
                type="number"
                min="1"
                max="20"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                required
              />
              <Select
                label="Shape"
                value={shape}
                onChange={(e) => setShape(e.target.value)}
                options={[
                  { value: 'rectangle', label: 'Rectangle' },
                  { value: 'square', label: 'Square' },
                  { value: 'round', label: 'Round' },
                  { value: 'booth', label: 'Booth' },
                ]}
              />
            </div>
            {areas.length > 0 && (
              <Select
                label="Dining Area"
                value={formAreaId}
                onChange={(e) => setFormAreaId(e.target.value)}
                options={areas.map((a) => ({ value: a.id, label: a.name }))}
              />
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setCreateTableModal(false)}>
                Cancel
              </Button>
              <Button type="submit">Create Table</Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Transfer Table Modal */}
      {transferModal && (
        <Modal
          open={!!transferModal}
          onClose={() => setTransferModal(null)}
          title={`Transfer Table ${transferModal.table_number}`}
        >
          <div className="space-y-4">
            <p className="text-xs text-[var(--color-esenziat-text-muted)]">
              Select an available target table to transfer the active session and orders to:
            </p>
            <Select
              label="Target Table"
              value={targetTableId}
              onChange={(e) => setTargetTableId(e.target.value)}
              options={[
                { value: '', label: 'Select available table' },
                ...tables
                  .filter((t) => t.id !== transferModal.id && t.status === 'available')
                  .map((t) => ({
                    value: t.id,
                    label: `${t.table_number} (${t.capacity} seats)`,
                  })),
              ]}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setTransferModal(null)}>
                Cancel
              </Button>
              <Button disabled={!targetTableId} onClick={handleTransfer}>
                Confirm Transfer
              </Button>
            </div>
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
