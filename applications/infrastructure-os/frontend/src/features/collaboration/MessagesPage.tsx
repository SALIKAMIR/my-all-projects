import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Plus, Send } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { dateTime, initials, relative, titleCase } from '@/lib/format';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Spinner,
  Textarea,
} from '@/components/ui/primitives';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ProjectPicker } from '@/components/ProjectPicker';
import { useAuth } from '@/store/auth';

interface Thread {
  id: string;
  title: string;
  created_by_name: string | null;
  message_count: number;
  last_message: string | null;
  last_message_at: string | null;
  created_at: string;
}

interface Message {
  id: string;
  body: string;
  sender_id: string | null;
  sender_name: string | null;
  created_at: string;
}

export function MessagesPage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const [activeId, setActiveId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState('');
  const { me, has } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const threads = useQuery({
    queryKey: ['threads', projectId],
    queryFn: () => api.get<{ threads: Thread[] }>(`/api/collaboration/threads?projectId=${projectId}`),
    enabled: Boolean(projectId),
  });

  const active = activeId ?? threads.data?.threads[0]?.id ?? null;

  const messages = useQuery({
    queryKey: ['thread-messages', active],
    queryFn: () => api.get<{ thread: { title: string }; messages: Message[] }>(`/api/collaboration/threads/${active}/messages`),
    enabled: Boolean(active),
    refetchInterval: 15_000,
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.data?.messages.length]);

  const send = useMutation({
    mutationFn: () => api.post(`/api/collaboration/threads/${active}/messages`, { body: draft }),
    onSuccess: () => {
      setDraft('');
      void queryClient.invalidateQueries({ queryKey: ['thread-messages', active] });
      void queryClient.invalidateQueries({ queryKey: ['threads', projectId] });
    },
    onError: (error) => toast.error('Message not sent', errorMessage(error)),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Collaboration"
        title="Project Discussions"
        description="Threaded conversations persisted server-side, visible to everyone with project access."
        actions={
          <>
            <ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />
            {has('collaboration.create') ? (
              <Button variant="primary" disabled={!projectId} onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> New thread
              </Button>
            ) : null}
          </>
        }
      />

      {!projectId ? (
        <EmptyState title="Select a project" description="Discussions are scoped to a project and its members." />
      ) : threads.isLoading ? (
        <Spinner label="Loading threads" />
      ) : !threads.data?.threads.length ? (
        <EmptyState
          title="No discussions yet"
          description="Start a thread for coordination, RFIs follow-ups or meeting actions."
          action={
            has('collaboration.create') ? (
              <Button variant="primary" onClick={() => setCreating(true)}>Start a thread</Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-[300px_1fr]">
          <div className="panel max-h-[70vh] overflow-y-auto scroll-thin">
            <ul className="divide-y divide-hairline/70">
              {threads.data.threads.map((thread) => (
                <li key={thread.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(thread.id)}
                    className={`w-full px-3 py-2 text-left ${active === thread.id ? 'bg-surface-hover' : 'hover:bg-surface-hover/50'}`}
                  >
                    <p className="truncate text-xs text-ink-soft">{thread.title}</p>
                    <p className="truncate text-[10px] text-ink-faint">{thread.last_message ?? 'No messages yet'}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink-faint">
                      <MessageSquare className="h-2.5 w-2.5" /> {thread.message_count} · {relative(thread.last_message_at ?? thread.created_at)}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="panel flex max-h-[70vh] flex-col">
            <div className="border-b border-hairline px-3 py-2">
              <p className="text-sm text-ink">{messages.data?.thread.title ?? 'Thread'}</p>
              <p className="text-[10px] text-ink-faint">Messages refresh every 15 seconds.</p>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-3 scroll-thin">
              {(messages.data?.messages ?? []).map((message) => {
                const mine = message.sender_id === me?.user?.id;
                return (
                  <div key={message.id} className={`flex gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-hover text-[9px] text-ink-muted">
                      {initials(message.sender_name ?? '?')}
                    </div>
                    <div className={`max-w-[80%] rounded-lg px-2.5 py-1.5 ${mine ? 'bg-amber-soft text-ink' : 'bg-surface-hover text-ink-soft'}`}>
                      <p className="text-[10px] text-ink-faint">{message.sender_name ?? 'Unknown'} · {dateTime(message.created_at)}</p>
                      <p className="whitespace-pre-wrap text-xs">{message.body}</p>
                    </div>
                  </div>
                );
              })}
              {!messages.data?.messages.length ? <p className="text-xs text-ink-muted">No messages in this thread yet.</p> : null}
              <div ref={bottomRef} />
            </div>
            <div className="border-t border-hairline p-2">
              <div className="flex items-end gap-2">
                <Textarea
                  rows={2}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Write a message…"
                  className="text-xs"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      if (draft.trim()) send.mutate();
                    }
                  }}
                />
                <Button variant="primary" disabled={!draft.trim() || !active} loading={send.isPending} onClick={() => send.mutate()}>
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <NewThreadModal
        open={creating}
        projectId={projectId}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          setCreating(false);
          setActiveId(id);
          void queryClient.invalidateQueries({ queryKey: ['threads', projectId] });
        }}
      />
    </div>
  );
}

function NewThreadModal({
  open,
  projectId,
  onClose,
  onCreated,
}: {
  open: boolean;
  projectId: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [firstMessage, setFirstMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => api.post<{ threadId: string }>('/api/collaboration/threads', { projectId, title, firstMessage: firstMessage || null }),
    onSuccess: (data) => onCreated(data.threadId),
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New discussion thread"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={create.isPending} onClick={() => create.mutate()}>Create thread</Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <Field label="Title" required>
          <Input value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="First message">
          <Textarea rows={3} value={firstMessage} onChange={(event) => setFirstMessage(event.target.value)} />
        </Field>
        <p className="text-[11px] text-ink-faint">Members with project access see the thread immediately.</p>
      </div>
    </Modal>
  );
}
