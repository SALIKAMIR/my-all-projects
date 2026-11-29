import { dateTime } from '../../lib/format';
import { EmptyState, Panel } from '../../components/ui';
import type { IntegrationEvent } from '../../types';

export default function EventsPanel({ events }: { events: IntegrationEvent[] }) {
  return (
    <Panel title="Event Synchronization Outbox" flush>
      {events.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Event ID</th>
                <th>Event Type</th>
                <th>Source Module</th>
                <th>Target Module</th>
                <th>Status</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>#{event.id}</td>
                  <td style={{ fontWeight: 600 }}>{event.event_type}</td>
                  <td>{event.source_app}</td>
                  <td>{event.target_app}</td>
                  <td>
                    <span className={`badge ${event.status === 'completed' ? 'active' : 'warning'}`}>
                      {event.status?.toUpperCase()}
                    </span>
                  </td>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{dateTime(event.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No Integration Events" sub="The outbox is currently clear." />
      )}
    </Panel>
  );
}
