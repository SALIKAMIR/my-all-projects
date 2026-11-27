import { useState } from 'react';
import { useApi } from '../lib/useApi';
import { api } from '../api';
import { useToast } from '../components/Toast';
import { Panel, Modal, EmptyState, Badge } from '../components/ui';
import {
  MessageSquare,
  Users,
  Pin,
  Send,
  Plus,
  CheckCircle2,
  Clock,
  AlertCircle,
  Briefcase,
  Megaphone,
} from 'lucide-react';
import type { WorkspaceChannel, WorkspaceMessage, WorkspaceTask } from '../types';
import { dateTime } from '../lib/format';

export default function Workspace() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'discussions' | 'announcements' | 'tasks'>('discussions');
  const [selectedChannelId, setSelectedChannelId] = useState<number | undefined>(undefined);

  // APIs
  const { data: channelsData, refresh: refreshChannels } = useApi(api.workspaceChannels, []);
  const { data: messagesData, refresh: refreshMessages } = useApi(
    () => api.workspaceMessages(selectedChannelId, activeTab === 'announcements'),
    [selectedChannelId, activeTab]
  );
  const { data: tasksData, refresh: refreshTasks } = useApi(api.workspaceTasks, []);

  const channels = channelsData?.items || [];
  const messages = messagesData?.items || [];
  const tasks = tasksData?.items || [];

  // Create Channel Modal
  const [channelModal, setChannelModal] = useState(false);
  const [newChannel, setNewChannel] = useState({ name: '', department: 'Operations', description: '', is_pinned: 0 });

  // Post Message
  const [newMsg, setNewMsg] = useState({ author: 'Operations Lead', content: '', is_announcement: 0, is_pinned: 0 });

  // Create Task Modal
  const [taskModal, setTaskModal] = useState(false);
  const [newTask, setNewTask] = useState({ title: '', description: '', status: 'todo' as const, priority: 'medium' as const, assignee: 'Operations Lead', due_date: '' });

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannel.name) return;
    try {
      await api.createWorkspaceChannel(newChannel);
      toast.show('Workspace channel created', 'emerald');
      setChannelModal(false);
      setNewChannel({ name: '', department: 'Operations', description: '', is_pinned: 0 });
      refreshChannels();
    } catch (err: any) {
      toast.show(err.message || 'Failed to create channel', 'rose');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMsg.content.trim()) return;
    try {
      await api.sendWorkspaceMessage({
        ...newMsg,
        channel_id: selectedChannelId || channels[0]?.id || 1,
        is_announcement: activeTab === 'announcements' ? 1 : 0,
      });
      setNewMsg((prev) => ({ ...prev, content: '' }));
      refreshMessages();
      toast.show('Message posted to stream', 'emerald');
    } catch (err: any) {
      toast.show(err.message || 'Failed to post message', 'rose');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title) return;
    try {
      await api.createWorkspaceTask(newTask);
      toast.show('Workspace task assigned', 'emerald');
      setTaskModal(false);
      setNewTask({ title: '', description: '', status: 'todo', priority: 'medium', assignee: 'Operations Lead', due_date: '' });
      refreshTasks();
    } catch (err: any) {
      toast.show(err.message || 'Failed to create task', 'rose');
    }
  };

  const handleToggleTaskStatus = async (task: WorkspaceTask) => {
    const nextStatus = task.status === 'done' ? 'todo' : 'done';
    try {
      await api.updateWorkspaceTask(task.id, { status: nextStatus });
      refreshTasks();
      toast.show(`Task marked as ${nextStatus}`, 'cyan');
    } catch (err: any) {
      toast.show('Failed to update task', 'rose');
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Workspace & Collaboration</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Centralized operational channels, company announcements, team taskboards, and decision records.
          </p>
        </div>
        <div className="toolbar">
          <button className="btn sm" onClick={() => setChannelModal(true)}>
            <Plus size={14} />
            <span>New Channel</span>
          </button>
          <button className="btn sm primary" onClick={() => setTaskModal(true)}>
            <Plus size={14} />
            <span>Assign Task</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs" style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--surface-border)', paddingBottom: 8 }}>
        <button
          className={`btn sm ${activeTab === 'discussions' ? 'primary' : 'ghost'}`}
          onClick={() => { setActiveTab('discussions'); setSelectedChannelId(undefined); }}
        >
          <MessageSquare size={14} />
          <span>Operational Discussions</span>
        </button>
        <button
          className={`btn sm ${activeTab === 'announcements' ? 'primary' : 'ghost'}`}
          onClick={() => { setActiveTab('announcements'); setSelectedChannelId(undefined); }}
        >
          <Megaphone size={14} />
          <span>Company Announcements</span>
        </button>
        <button
          className={`btn sm ${activeTab === 'tasks' ? 'primary' : 'ghost'}`}
          onClick={() => setActiveTab('tasks')}
        >
          <Briefcase size={14} />
          <span>Collaborative Task Board ({tasks.length})</span>
        </button>
      </div>

      {/* Content for Discussions / Announcements */}
      {activeTab !== 'tasks' ? (
        <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 20, alignItems: 'start' }}>
          {/* Channels Sidebar */}
          <Panel title="Active Channels" flush>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: 8 }}>
              <button
                className={`btn sm ${selectedChannelId === undefined ? 'primary' : 'ghost'}`}
                style={{ justifyContent: 'flex-start', width: '100%' }}
                onClick={() => setSelectedChannelId(undefined)}
              >
                # all-streams
              </button>
              {channels.map((ch) => (
                <button
                  key={ch.id}
                  className={`btn sm ${selectedChannelId === ch.id ? 'primary' : 'ghost'}`}
                  style={{ justifyContent: 'flex-start', width: '100%', display: 'flex', alignItems: 'center' }}
                  onClick={() => setSelectedChannelId(ch.id)}
                >
                  {ch.is_pinned ? <Pin size={12} style={{ marginRight: 4, transform: 'rotate(45deg)' }} /> : null}
                  <span>#{ch.name}</span>
                </button>
              ))}
            </div>
          </Panel>

          {/* Messages Feed */}
          <Panel title={activeTab === 'announcements' ? 'Official Announcements' : 'Operational Stream'}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Message Composer */}
              <form onSubmit={handleSendMessage} style={{ display: 'flex', gap: 10 }}>
                <input
                  type="text"
                  className="input"
                  placeholder={`Post message to stream as ${newMsg.author}...`}
                  value={newMsg.content}
                  onChange={(e) => setNewMsg((prev) => ({ ...prev, content: e.target.value }))}
                  style={{ flex: 1 }}
                />
                <button type="submit" className="btn primary">
                  <Send size={14} />
                  <span>Post</span>
                </button>
              </form>

              {/* Message Feed Items */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
                {messages.length ? (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className="card"
                      style={{
                        padding: '14px 16px',
                        borderLeft: m.is_announcement ? '3px solid var(--accent-amber)' : '3px solid var(--surface-secondary)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontWeight: 600, color: 'var(--surface-secondary)', fontSize: 13 }}>{m.author}</span>
                          {m.is_announcement ? <Badge tone="amber">Announcement</Badge> : null}
                          {m.is_pinned ? <Badge tone="cyan">Pinned</Badge> : null}
                        </div>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{dateTime(m.created_at)}</span>
                      </div>
                      <p style={{ color: 'var(--text-main)', fontSize: 13, lineHeight: 1.5 }}>{m.content}</p>
                    </div>
                  ))
                ) : (
                  <EmptyState title="No messages posted" sub="Start a thread or share operational directives." />
                )}
              </div>
            </div>
          </Panel>
        </div>
      ) : (
        /* Collaborative Task Board */
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
          {(['todo', 'in_progress', 'done'] as const).map((col) => {
            const colTasks = tasks.filter((t) => t.status === col);
            return (
              <Panel
                key={col}
                title={`${col.replace('_', ' ').toUpperCase()} (${colTasks.length})`}
                flush
              >
                <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 280 }}>
                  {colTasks.length ? (
                    colTasks.map((t) => (
                      <div
                        key={t.id}
                        className="card"
                        style={{ padding: 12, border: '1px solid var(--surface-border)', background: 'var(--surface-card)' }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <h4 style={{ fontSize: 13, fontWeight: 600, color: 'var(--surface-secondary)' }}>{t.title}</h4>
                          <span className={`badge ${t.priority === 'urgent' || t.priority === 'high' ? 'danger' : 'active'}`}>
                            {t.priority}
                          </span>
                        </div>
                        {t.description ? <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{t.description}</p> : null}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--surface-border)' }}>
                          <span style={{ fontSize: 11, color: 'var(--text-subtle)' }}>Assignee: {t.assignee}</span>
                          <button
                            className="btn sm icon ghost"
                            onClick={() => handleToggleTaskStatus(t)}
                            title="Toggle state"
                          >
                            <CheckCircle2 size={13} color={t.status === 'done' ? 'var(--teal)' : 'var(--text-subtle)'} />
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-muted)', fontSize: 12 }}>
                      No tasks in this lane
                    </div>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
      )}

      {/* Channel Modal */}
      <Modal open={channelModal} onClose={() => setChannelModal(false)} title="Create Workspace Channel">
        <form onSubmit={handleCreateChannel} className="form-grid">
          <div className="field">
            <label className="label">Channel Name *</label>
            <input
              type="text"
              className="input"
              required
              value={newChannel.name}
              onChange={(e) => setNewChannel((prev) => ({ ...prev, name: e.target.value.toLowerCase().replace(/\s+/g, '-') }))}
              placeholder="e.g. logistics-dispatch"
            />
          </div>
          <div className="field">
            <label className="label">Department</label>
            <input
              type="text"
              className="input"
              value={newChannel.department}
              onChange={(e) => setNewChannel((prev) => ({ ...prev, department: e.target.value }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Description & Purpose</label>
            <textarea
              className="textarea"
              rows={2}
              value={newChannel.description}
              onChange={(e) => setNewChannel((prev) => ({ ...prev, description: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }} className="span-2">
            <button type="button" className="btn" onClick={() => setChannelModal(false)}>Cancel</button>
            <button type="submit" className="btn primary">Create Channel</button>
          </div>
        </form>
      </Modal>

      {/* Task Modal */}
      <Modal open={taskModal} onClose={() => setTaskModal(false)} title="Assign Operational Task">
        <form onSubmit={handleCreateTask} className="form-grid">
          <div className="field span-2">
            <label className="label">Task Title *</label>
            <input
              type="text"
              className="input"
              required
              value={newTask.title}
              onChange={(e) => setNewTask((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="e.g. Reconcile South Dock physical stock"
            />
          </div>
          <div className="field">
            <label className="label">Assignee</label>
            <input
              type="text"
              className="input"
              value={newTask.assignee}
              onChange={(e) => setNewTask((prev) => ({ ...prev, assignee: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Priority</label>
            <select
              className="select"
              value={newTask.priority}
              onChange={(e) => setNewTask((prev) => ({ ...prev, priority: e.target.value as any }))}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div className="field">
            <label className="label">Target Due Date</label>
            <input
              type="date"
              className="input"
              value={newTask.due_date}
              onChange={(e) => setNewTask((prev) => ({ ...prev, due_date: e.target.value }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Instructions / Description</label>
            <textarea
              className="textarea"
              rows={2}
              value={newTask.description}
              onChange={(e) => setNewTask((prev) => ({ ...prev, description: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }} className="span-2">
            <button type="button" className="btn" onClick={() => setTaskModal(false)}>Cancel</button>
            <button type="submit" className="btn primary">Assign Task</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
