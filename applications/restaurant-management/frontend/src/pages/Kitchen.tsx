import { useState, useEffect, useCallback } from 'react';
import { Card, Badge, Button, Empty, Skeleton, Tabs, Toast } from '../components/ui';
import { webConfig } from '../env';

interface KitchenStation {
  id: string;
  name: string;
  color?: string | null;
}

interface KitchenTicketItem {
  id: string;
  quantity: number;
  status?: string | null;
  menu_item_id?: string | null;
}

interface KitchenTicket {
  id: string;
  ticket_number?: string | null;
  station_id?: string | null;
  status?: string | null;
  priority?: number | null;
  customer_name?: string | null;
  table_number?: string | null;
  special_instructions?: string | null;
  started_at?: string | null;
  items?: KitchenTicketItem[];
}

interface ToastState {
  message: string;
  type: 'success' | 'error' | 'warn';
}

const DEFAULT_STATION_COLOR = '#c8e54a';

export function Kitchen() {
  const [loading, setLoading] = useState(true);
  const [stations, setStations] = useState<KitchenStation[]>([]);
  const [tickets, setTickets] = useState<KitchenTicket[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [activeStation, setActiveStation] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'queue' | 'completed'>('queue');
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const apiUrl = webConfig.apiUrl;

  const load = useCallback(async () => {
    try {
      const [stationsRes, ticketsRes] = await Promise.all([
        fetch(`${apiUrl}/kitchen/stations`),
        fetch(`${apiUrl}/kitchen/tickets?pageSize=200`),
      ]);

      const stationsBody = stationsRes.ok ? await stationsRes.json() : { items: [] };
      const ticketsBody = ticketsRes.ok ? await ticketsRes.json() : { items: [] };

      const stationItems = (stationsBody.items || []) as KitchenStation[];
      setStations(stationItems);
      setTickets((ticketsBody.items || []) as KitchenTicket[]);
      setActiveStation((current) => current ?? stationItems[0]?.id ?? null);
      setError(null);
    } catch {
      setError('Failed to load kitchen data.');
    } finally {
      setLoading(false);
    }
  }, [apiUrl]);

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => {
      void load();
    }, 8000);
    return () => clearInterval(interval);
  }, [load]);

  const updateTicket = async (ticket: KitchenTicket, action: 'start' | 'complete') => {
    setBusyTicketId(ticket.id);
    try {
      const res = await fetch(`${apiUrl}/kitchen/tickets/${ticket.id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error((data?.error?.message as string) || `Failed to ${action} ticket.`);
      setToast({ message: action === 'start' ? 'Ticket started.' : 'Ticket completed.', type: 'success' });
      await load();
    } catch (err) {
      setToast({ message: (err as Error).message, type: 'error' });
    } finally {
      setBusyTicketId(null);
    }
  };

  const stationTickets = activeStation ? tickets.filter((t) => t.station_id === activeStation) : tickets;
  const pending = stationTickets.filter((t) => !['completed', 'cancelled'].includes(t.status ?? ''));
  const completed = stationTickets.filter((t) => t.status === 'completed');

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((i) => <Card key={i}><Skeleton className="h-64 w-full" /></Card>)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Kitchen Display</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Real-time order queue by kitchen station.</p>
        </div>
      </div>

      {error && <Card className="p-4 text-sm text-[var(--color-esenziat-error)] border-[var(--color-esenziat-error)]">{error}</Card>}

      {stations.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">No kitchen stations configured.</p>
          <Button className="mt-3">Configure Stations</Button>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Station list */}
          <Card className="lg:col-span-1">
            <h2 className="mb-3 text-sm font-semibold text-[var(--color-esenziat-text)]">Stations</h2>
            <div className="space-y-1">
              {stations.map((station) => (
                <button
                  key={station.id}
                  type="button"
                  onClick={() => setActiveStation(station.id)}
                  className={`w-full flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-left transition-colors ${
                    activeStation === station.id
                      ? 'bg-[var(--color-essenziat-accent-soft)] text-[var(--color-essenziat-accent)]'
                      : 'text-[var(--color-esenziat-text-muted)] hover:bg-[var(--color-esenziat-surface-2)] hover:text-[var(--color-esenziat-text)]'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: station.color || DEFAULT_STATION_COLOR }} />
                  <span className={activeStation === station.id ? 'font-medium' : ''}>{station.name}</span>
                  <Badge variant="default" className="ml-auto">{pending.filter((t) => t.station_id === station.id).length}</Badge>
                </button>
              ))}
            </div>
          </Card>

          {/* KDS main */}
          <div className="lg:col-span-2 space-y-4">
            <Tabs
              tabs={[
                { value: 'queue', label: 'Queue' },
                { value: 'completed', label: 'Completed' },
              ]}
              value={activeTab}
              onChange={(value) => setActiveTab(value === 'completed' ? 'completed' : 'queue')}
            />

            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--color-esenziat-text)]">
                  {activeStation ? stations.find((s) => s.id === activeStation)?.name || 'Station' : 'All Stations'} — {activeTab === 'queue' ? 'In Progress' : 'Completed'}
                </h2>
                <Badge variant={activeTab === 'queue' ? 'accent' : 'default'}>{activeTab === 'queue' ? pending.length : completed.length}</Badge>
              </div>

              {activeTab === 'queue' ? (
                pending.length === 0 ? (
                  <Empty message="No pending tickets for this station." />
                ) : (
                  <div className="space-y-2">
                    {pending.map((ticket) => (
                      <TicketCard
                        key={ticket.id}
                        ticket={ticket}
                        stationColor={stations.find((s) => s.id === ticket.station_id)?.color || DEFAULT_STATION_COLOR}
                        busy={busyTicketId === ticket.id}
                        onStart={() => void updateTicket(ticket, 'start')}
                        onComplete={() => void updateTicket(ticket, 'complete')}
                      />
                    ))}
                  </div>
                )
              ) : completed.length === 0 ? (
                <Empty message="No completed tickets yet." />
              ) : (
                <div className="space-y-2">
                  {completed.slice(0, 20).map((ticket) => (
                    <TicketCard
                      key={ticket.id}
                      ticket={ticket}
                      stationColor={stations.find((s) => s.id === ticket.station_id)?.color || DEFAULT_STATION_COLOR}
                      completed
                    />
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 right-4 z-50">
          <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
        </div>
      )}
    </div>
  );
}

interface TicketCardProps {
  ticket: KitchenTicket;
  stationColor: string;
  completed?: boolean;
  busy?: boolean;
  onStart?: () => void;
  onComplete?: () => void;
}

function TicketCard({ ticket, stationColor, completed = false, busy = false, onStart, onComplete }: TicketCardProps) {
  const [elapsed, setElapsed] = useState(0);
  const startedAt = ticket.started_at ? new Date(ticket.started_at).getTime() : Date.now();

  useEffect(() => {
    const tick = setInterval(() => {
      const now = Date.now();
      const diff = Math.max(0, Math.floor((now - startedAt) / 1000));
      setElapsed(diff);
    }, 1000);
    return () => clearInterval(tick);
  }, [startedAt]);

  const mins = Math.floor(elapsed / 60);
  const secs = elapsed % 60;
  const isPending = ticket.status === 'pending';

  return (
    <div className={`flex items-start gap-3 rounded-xl border p-3 transition-colors ${
      completed
        ? 'border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface-2)] opacity-70'
        : 'border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface-2)]'
    }`} style={completed ? {} : { borderLeftColor: stationColor, borderLeftWidth: 4 }}>
      <div className="flex flex-col items-center gap-1 min-w-[60px]">
        <div className={`text-lg font-mono font-bold ${completed ? 'text-[var(--color-esenziat-text-muted)]' : 'text-[var(--color-esenziat-text)]'}`}>
          #{ticket.ticket_number?.slice(-4) || ticket.id.slice(-4).toUpperCase()}
        </div>
        <div className={`text-[10px] font-mono tabular-nums ${completed ? 'text-[var(--color-esenziat-text-muted)]' : 'text-[var(--color-essenziat-accent)]'}`}>
          {completed ? 'Done' : `${mins}:${String(secs).padStart(2, '0')}`}
        </div>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-[var(--color-esenziat-text)]">{ticket.customer_name || 'Guest'}</span>
          {ticket.table_number && <Badge variant="default">Table {ticket.table_number}</Badge>}
          {ticket.priority != null && ticket.priority > 0 && <Badge variant="warn">Priority</Badge>}
        </div>
        <div className="mt-1 space-y-1">
          {(ticket.items || []).map((item) => (
            <div key={item.id} className="flex items-center justify-between text-xs">
              <span className="text-[var(--color-esenziat-text-muted)]">{item.quantity}</span>
              <div className="flex items-center gap-1">
                {item.status === 'ready' && <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-essenziat-accent)]" />}
                {item.status === 'completed' && <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-esenziat-success)]" />}
                {item.status === 'in_progress' && <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-esenziat-warn)]" />}
                {!['ready', 'completed', 'in_progress', 'cancelled'].includes(item.status ?? '') && <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-esenziat-border)]" />}
              </div>
            </div>
          ))}
        </div>
        {ticket.special_instructions && (
          <div className="mt-2 rounded bg-[var(--color-essenziat-accent-soft)] px-2 py-1 text-xs text-[var(--color-essenziat-accent)]">
            {ticket.special_instructions}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1">
        {!completed && isPending && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={onStart}>Start</Button>
        )}
        {!completed && (
          <Button size="sm" variant="secondary" disabled={busy} onClick={onComplete}>Ready</Button>
        )}
      </div>
    </div>
  );
}
