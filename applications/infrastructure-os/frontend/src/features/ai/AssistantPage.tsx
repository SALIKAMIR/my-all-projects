import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Bot, CheckCircle2, Send, Settings2, Sparkles, Trash2 } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { dateTime, relative, titleCase } from '@/lib/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  Tabs,
  Textarea,
} from '@/components/ui/primitives';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ProjectPicker } from '@/components/ProjectPicker';
import { useAuth } from '@/store/auth';

interface AiStatus {
  provider: string;
  baseUrlHost: string;
  baseUrl: string;
  configured: boolean;
  keySource: 'none' | 'company_settings' | 'server_environment';
  keyPreview: string | null;
  model: string | null;
  timeoutMs: number;
  maxOutputTokens: number;
  capabilities: { chat: boolean; streaming: boolean; tools: boolean; note: string };
  updatedAt: string | null;
}

interface Conversation {
  id: string;
  title: string;
  model: string | null;
  updated_at: string;
}

interface Citation {
  label: string;
  detail?: string;
}

interface Message {
  id?: string;
  role: 'user' | 'assistant';
  content: string;
  created_at?: string;
  citations?: Citation[];
}

export function AssistantPage() {
  const { has } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'chat' | 'setup'>('chat');
  const [projectId, setProjectId] = useState('');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [citations, setCitations] = useState<Citation[]>([]);
  const [configOpen, setConfigOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const status = useQuery({
    queryKey: ['ai-status'],
    queryFn: () => api.get<AiStatus>('/api/ai/status'),
    enabled: has('ai.view'),
  });

  const conversations = useQuery({
    queryKey: ['ai-conversations'],
    queryFn: () => api.get<{ conversations: Conversation[] }>('/api/ai/conversations'),
    enabled: has('ai.view'),
  });

  const suggestions = useQuery({
    queryKey: ['ai-suggestions', projectId],
    queryFn: () => api.post<{ suggestions: string[]; contextPreview: string }>('/api/ai/suggestions', { projectId }),
    enabled: false,
  });

  const openConversation = useMutation({
    mutationFn: (id: string) => api.get<{ conversation: Conversation; messages: Message[] }>(`/api/ai/conversations/${id}`),
    onSuccess: (data) => {
      setConversationId(data.conversation.id);
      setMessages(
        data.messages.map((message) => ({
          ...message,
          citations: (message as Message & { metadata?: { citations?: Citation[] } }).metadata?.citations,
        })),
      );
    },
    onError: (error) => toast.error('Could not open conversation', errorMessage(error)),
  });

  const removeConversation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/ai/conversations/${id}`),
    onSuccess: () => {
      setConversationId(null);
      setMessages([]);
      void queryClient.invalidateQueries({ queryKey: ['ai-conversations'] });
    },
  });

  const chat = useMutation({
    mutationFn: (message: string) =>
      api.post<{ conversationId: string; message: string; model: string; latencyMs: number; citations: Citation[]; contextUsed: boolean }>(
        '/api/ai/chat',
        { message, conversationId, projectId: projectId || null },
      ),
    onSuccess: (data) => {
      setConversationId(data.conversationId);
      setMessages((current) => [...current, { role: 'assistant', content: data.message }]);
      setCitations(data.citations ?? []);
      void queryClient.invalidateQueries({ queryKey: ['ai-conversations'] });
    },
    onError: (error) => {
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          content: `The assistant could not answer: ${errorMessage(error)}`,
        },
      ]);
    },
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, chat.isPending]);

  const send = () => {
    const value = input.trim();
    if (!value) return;
    setMessages((current) => [...current, { role: 'user', content: value }]);
    setInput('');
    chat.mutate(value);
  };

  if (!has('ai.view')) {
    return <EmptyState title="Assistant is restricted" description="Your role does not include ai.view." />;
  }
  if (status.isLoading) return <Spinner label="Checking assistant configuration" />;

  const aiStatus = status.data;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Intelligence"
        title="AI Assistant"
        description="Answers grounded in the authorised records of this workspace. The model key never reaches the browser."
        actions={
          <>
            <ProjectPicker value={projectId} onChange={setProjectId} allowAll />
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { value: 'chat', label: 'Chat' },
                { value: 'setup', label: 'Diagnostics' },
              ]}
            />
          </>
        }
      />

      {!aiStatus?.configured ? (
        <div className="flex items-start gap-2 rounded border border-amber/30 bg-amber-soft px-3 py-2 text-xs text-amber">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            No AI key is configured. Chat requests fail with an honest provider error. Set an OpenAI-compatible key in
            Integrations → AI provider{aiStatus?.keySource === 'none' ? '' : ` (current source: ${aiStatus?.keySource})`}.
          </span>
        </div>
      ) : null}

      {tab === 'chat' ? (
        <div className="grid gap-3 lg:grid-cols-[260px_1fr]">
          <div className="space-y-2">
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => {
                setConversationId(null);
                setMessages([]);
                setCitations([]);
              }}
            >
              <Sparkles className="h-3.5 w-3.5" /> New conversation
            </Button>
            <div className="panel max-h-[58vh] overflow-y-auto scroll-thin">
              <ul className="divide-y divide-hairline/60">
                {(conversations.data?.conversations ?? []).map((conversation) => (
                  <li key={conversation.id} className={`flex items-start gap-1 px-2 py-1.5 ${conversationId === conversation.id ? 'bg-surface-hover' : ''}`}>
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => openConversation.mutate(conversation.id)}
                    >
                      <p className="truncate text-[11px] text-ink-soft">{conversation.title}</p>
                      <p className="text-[10px] text-ink-faint">{relative(conversation.updated_at)}</p>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete conversation"
                      className="text-ink-faint hover:text-danger"
                      onClick={() => removeConversation.mutate(conversation.id)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </li>
                ))}
                {!conversations.data?.conversations.length ? <li className="p-2 text-[11px] text-ink-muted">No conversations yet.</li> : null}
              </ul>
            </div>
          </div>

          <div className="panel flex max-h-[70vh] flex-col">
            <div className="flex items-center justify-between border-b border-hairline px-3 py-2">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-amber" />
                <span className="text-xs text-ink-soft">{aiStatus?.model || 'Model decided by provider'}</span>
              </div>
              <Badge tone={aiStatus?.configured ? 'positive' : 'warning'}>
                {aiStatus?.configured ? `${aiStatus.provider} · ${aiStatus.baseUrlHost}` : 'Not configured'}
              </Badge>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-3 scroll-thin">
              {!messages.length ? (
                <div className="space-y-3">
                  <p className="text-xs text-ink-muted">
                    Ask about schedule slippage, cost variance, quality findings or draft a client update. Workspace
                    context is sent only for projects you can access.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(suggestions.data?.suggestions ?? [
                      'Summarise the current project status and the biggest delivery risks.',
                      'Which tasks are overdue and what should be recovered first?',
                      'Explain the cost variance against the approved budget.',
                    ]).map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => {
                          setMessages([{ role: 'user', content: suggestion }]);
                          chat.mutate(suggestion);
                        }}
                        className="rounded border border-hairline-strong px-2 py-1 text-left text-[11px] text-ink-muted hover:border-amber/40 hover:text-ink"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                  {projectId && has('ai.view') ? (
                    <Button size="sm" variant="ghost" onClick={() => suggestions.refetch()} loading={suggestions.isFetching}>
                      Load project-specific prompts
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {messages.map((message, index) => (
                <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] rounded-lg px-3 py-2 text-xs leading-relaxed ${message.role === 'user' ? 'bg-amber-soft text-ink' : 'bg-surface-hover text-ink-soft'}`}>
                    <p className="whitespace-pre-wrap">{message.content}</p>
                    {message.citations?.length ? (
                      <ul className="mt-1.5 space-y-0.5 border-t border-hairline/60 pt-1 text-[10px] text-ink-faint">
                        {message.citations.map((citation, citationIndex) => (
                          <li key={citationIndex}>{citation.label}{citation.detail ? ` · ${citation.detail}` : ''}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </div>
              ))}
              {chat.isPending ? <p className="text-[11px] text-ink-faint">Assistant is thinking…</p> : null}
              <div ref={bottomRef} />
            </div>

            {citations.length ? (
              <div className="border-t border-hairline px-3 py-1.5 text-[10px] text-ink-faint">
                Grounded in: {citations.map((citation) => citation.label).join(', ')}
              </div>
            ) : null}

            <div className="border-t border-hairline p-2">
              <div className="flex items-end gap-2">
                <Textarea
                  rows={2}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="Ask the assistant…"
                  className="text-xs"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      send();
                    }
                  }}
                />
                <Button variant="primary" disabled={!input.trim()} loading={chat.isPending} onClick={send}>
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
              <p className="mt-1 text-[10px] text-ink-faint">
                No retries or fabricated answers: provider failures are shown verbatim.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="text-sm font-medium text-ink">Runtime configuration</h2>
            <dl className="mt-2 space-y-1.5 text-xs">
              {[
                ['Provider', aiStatus?.provider ?? '—'],
                ['Base URL host', aiStatus?.baseUrlHost ?? '—'],
                ['Key source', aiStatus ? titleCase(aiStatus.keySource) : '—'],
                ['Key', aiStatus?.keyPreview ?? 'not set'],
                ['Model', aiStatus?.model ?? 'provider default'],
                ['Timeout', `${aiStatus?.timeoutMs ?? 0} ms`],
                ['Max output tokens', String(aiStatus?.maxOutputTokens ?? 0)],
                ['Last updated', aiStatus?.updatedAt ? dateTime(aiStatus.updatedAt) : 'never'],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 border-b border-hairline/50 py-1">
                  <dt className="text-ink-faint">{label}</dt>
                  <dd className="text-right text-ink-soft">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">{aiStatus?.capabilities.note}</p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setConfigOpen(true)} disabled={!has('ai.create')}>
                <Settings2 className="h-3 w-3" /> Configure
              </Button>
              <TestButton />
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="text-sm font-medium text-ink">How grounding works</h2>
            <ul className="mt-2 space-y-2 text-[11px] leading-relaxed text-ink-muted">
              <li className="flex gap-1.5"><CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-approve" /> Context is assembled on the server from projects, tasks, risks, financial summaries and quality records the caller may see.</li>
              <li className="flex gap-1.5"><CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-approve" /> Keys are encrypted at rest per company (AES-256-GCM) or supplied by the server environment.</li>
              <li className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber" /> This build supports single-shot chat completion only; streaming and tool execution are not implemented.</li>
              <li className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber" /> Responses are advisory. The assistant cannot mutate records.</li>
            </ul>
          </Card>
        </div>
      )}

      <AiConfigModal
        open={configOpen}
        status={aiStatus}
        onClose={() => setConfigOpen(false)}
        onSaved={() => {
          setConfigOpen(false);
          void queryClient.invalidateQueries({ queryKey: ['ai-status'] });
        }}
      />
    </div>
  );
}

function TestButton() {
  const [result, setResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <Button
        size="sm"
        variant="ghost"
        loading={loading}
        onClick={async () => {
          setLoading(true);
          setResult(null);
          try {
            const data = await api.post<{ ok: boolean; code?: string; message?: string; modelRequested?: string; latencyMs?: number }>('/api/ai/test', {});
            setResult(data.ok ? `OK · ${data.modelRequested ?? 'model'} · ${data.latencyMs ?? 0} ms` : `${data.code}: ${data.message}`);
          } catch (error) {
            setResult(errorMessage(error));
          } finally {
            setLoading(false);
          }
        }}
      >
        Test connection
      </Button>
      {result ? <span className="text-[10px] text-ink-faint">{result}</span> : null}
    </div>
  );
}

function AiConfigModal({
  open,
  status,
  onClose,
  onSaved,
}: {
  open: boolean;
  status?: AiStatus;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({ baseUrl: status?.baseUrl ?? '', model: status?.model ?? '', apiKey: '', timeoutMs: String(status?.timeoutMs ?? 60000) });
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      api.put('/api/ai/settings', {
        baseUrl: form.baseUrl,
        model: form.model || null,
        timeoutMs: Number(form.timeoutMs),
        ...(form.apiKey ? { apiKey: form.apiKey } : {}),
      }),
    onSuccess: onSaved,
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="AI provider settings"
      description="The key is encrypted before storage and never returned to the browser."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate()}>Save settings</Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <Field label="Base URL" required hint="OpenAI-compatible endpoint.">
          <Input value={form.baseUrl} onChange={(event) => setForm({ ...form, baseUrl: event.target.value })} />
        </Field>
        <Field label="Model" hint="Leave blank to use the provider default.">
          <Input value={form.model} onChange={(event) => setForm({ ...form, model: event.target.value })} />
        </Field>
        <Field label="API key" hint={status?.keyPreview ? `Current key ${status.keyPreview}. Leave blank to keep it.` : 'No key stored yet.'}>
          <Input type="password" value={form.apiKey} onChange={(event) => setForm({ ...form, apiKey: event.target.value })} autoComplete="off" />
        </Field>
        <Field label="Timeout (ms)">
          <Input type="number" min={5000} max={180000} value={form.timeoutMs} onChange={(event) => setForm({ ...form, timeoutMs: event.target.value })} />
        </Field>
        <p className="text-[11px] text-ink-faint">
          Requests use the company key first, then AI_API_KEY from the server environment. Never paste keys into project
          files committed to source control.
        </p>
      </div>
    </Modal>
  );
}
