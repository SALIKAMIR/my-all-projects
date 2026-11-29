import { History, RefreshCw } from 'lucide-react';
import { dateTime } from '../../lib/format';
import { EmptyState, Panel } from '../../components/ui';
import type { UniversalAuditLog } from '../../types';

export default function AuditPanel({ logs, onRefresh }: { logs: UniversalAuditLog[]; onRefresh: () => void }) {
  return (
    <Panel
      title="Central Business Operation Audit Log"
      sub="Traceable history of creation, modification, stock movements, and reconciliations."
      actions={
        <button className="btn sm ghost" onClick={onRefresh}>
          <RefreshCw size={13} />
          <span>Refresh Log</span>
        </button>
      }
      flush
    >
      {logs.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>Target Entity</th>
                <th>Entity Ref</th>
                <th>Operator</th>
                <th>Summary Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {dateTime(log.created_at)}
                  </td>
                  <td>
                    <span className="badge active" style={{ textTransform: 'uppercase' }}>
                      {log.event_type}
                    </span>
                  </td>
                  <td style={{ fontWeight: 600 }}>{log.entity_type}</td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{log.entity_id || '—'}</td>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{log.actor || 'operator'}</td>
                  <td style={{ color: 'var(--text-main)', maxWidth: 400 }}>{log.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={<History size={32} />}
          title="No Audit Records"
          sub="Business operations will automatically appear in this immutable timeline."
        />
      )}
    </Panel>
  );
}
