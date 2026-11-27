import React from 'react';

interface KanbanColumn {
  id: string;
  label: string;
  tasks: any[];
}

interface KanbanViewProps {
  tasks: any[];
}

export const KanbanView: React.FC<KanbanViewProps> = ({ tasks }) => {
  const columns: KanbanColumn[] = [
    { id: 'backlog', label: 'Backlog', tasks: tasks.filter((t: any) => t.status === 'BACKLOG') },
    { id: 'in-progress', label: 'In Progress', tasks: tasks.filter((t: any) => t.status === 'IN_PROGRESS') },
    { id: 'review', label: 'Review', tasks: tasks.filter((t: any) => t.status === 'IN_REVIEW') },
    { id: 'done', label: 'Done', tasks: tasks.filter((t: any) => t.status === 'DONE') },
  ];

  return (
    <div className="space-y-6">
      {columns.map((column) => (
        <div
          key={column.id}
          className="panel-surface rounded-xl p-6 border border-[var(--border-subtle)]"
        >
          <h2 className="text-[var(--text-primary)] font-semibold mb-4">
            {column.label} <span className="badge badge-accent">{column.tasks.length}</span>
          </h2>
          <div className="space-y-3">
            {column.tasks.map((task) => (
              <div
                key={task.id}
                className="flex items-start gap-3"
              >
                <div className="w-2 h-2 rounded-full">{task.priority}</div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-[var(--text-primary)]">{task.title}</p>
                  <p className="text-[var(--text-muted)] text-xs">{task.description || ''}</p>
                </div>
              </div>
            ))}
          </div>
          {column.tasks.length === 0 && (
            <p className="text-[var(--text-muted)] text-sm italic">No tasks</p>
          )}
        </div>
      ))}
    </div>
  );
};