export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface AiConfig {
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  maxOutputTokens: number;
}

export interface AiCompletion {
  content: string;
  model: string;
  usage?: { promptTokens?: number; completionTokens?: number };
  latencyMs: number;
}

export class AiError extends Error {
  code:
    | 'not_configured'
    | 'unauthorized'
    | 'rate_limited'
    | 'timeout'
    | 'bad_response'
    | 'network'
    | 'server_error';
  hint: string;
  status?: number;

  constructor(code: AiError['code'], message: string, hint: string, status?: number) {
    super(message);
    this.code = code;
    this.hint = hint;
    this.status = status;
  }
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}

async function requestWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      throw new AiError(
        'timeout',
        `The AI provider did not respond within ${Math.round(timeoutMs / 1000)}s`,
        'Increase AI_TIMEOUT_MS or retry with a shorter prompt.',
      );
    }
    throw new AiError(
      'network',
      `Could not reach the AI provider: ${(error as Error).message}`,
      'Check AI_BASE_URL and outbound network access from the server.',
    );
  } finally {
    clearTimeout(timer);
  }
}

function authHeaders(config: AiConfig): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${config.apiKey}`,
  };
}

async function assertOk(response: Response, providerLabel: string): Promise<void> {
  if (response.ok) return;
  const status = response.status;
  let detail = '';
  try {
    const text = await response.text();
    detail = text.slice(0, 400);
  } catch {
    detail = '';
  }
  if (status === 401 || status === 403) {
    throw new AiError(
      'unauthorized',
      `${providerLabel} rejected the API key (HTTP ${status})`,
      'Set a valid server-side API key in AI settings or the AI_API_KEY environment variable.',
      status,
    );
  }
  if (status === 429) {
    throw new AiError(
      'rate_limited',
      `${providerLabel} rate limit reached (HTTP 429)`,
      'Wait for the limit window to reset, then retry. The assistant never retries silently.',
      status,
    );
  }
  if (status === 404) {
    throw new AiError(
      'bad_response',
      `${providerLabel} endpoint not found (HTTP 404)`,
      'Verify AI_BASE_URL points at the OpenAI-compatible base (for example https://freebuff.com/api/v1/paid).',
      status,
    );
  }
  throw new AiError(
    'server_error',
    `${providerLabel} returned HTTP ${status}`,
    detail || 'The provider reported an error. Check provider status and retry.',
    status,
  );
}

export async function listModels(config: AiConfig): Promise<string[]> {
  if (!config.apiKey) {
    throw new AiError('not_configured', 'No AI API key configured', 'Add a key in Settings → AI assistant.');
  }
  const response = await requestWithTimeout(
    joinUrl(config.baseUrl, '/models'),
    { method: 'GET', headers: authHeaders(config) },
    Math.min(config.timeoutMs, 20000),
  );
  await assertOk(response, config.provider);
  const payload = (await response.json().catch(() => null)) as
    | { data?: { id?: string }[]; models?: { id?: string }[] }
    | null;
  const ids = payload?.data?.map((model) => model.id ?? '').filter(Boolean) ??
    payload?.models?.map((model) => model.id ?? '').filter(Boolean) ??
    [];
  return ids;
}

export async function chatCompletion(
  config: AiConfig,
  messages: ChatMessage[],
): Promise<AiCompletion> {
  if (!config.apiKey) {
    throw new AiError(
      'not_configured',
      'The AI assistant is not connected',
      'Add a provider API key on the server (Settings → AI assistant, or AI_API_KEY). No key is ever sent to the browser.',
    );
  }
  const started = Date.now();
  const response = await requestWithTimeout(
    joinUrl(config.baseUrl, '/chat/completions'),
    {
      method: 'POST',
      headers: authHeaders(config),
      body: JSON.stringify({
        model: config.model || undefined,
        messages,
        max_tokens: config.maxOutputTokens,
        temperature: 0.3,
      }),
    },
    config.timeoutMs,
  );
  await assertOk(response, config.provider);

  const payload = (await response.json().catch(() => null)) as
    | {
        model?: string;
        choices?: { message?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      }
    | null;

  const content = payload?.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new AiError(
      'bad_response',
      'The AI provider returned an empty response',
      'Try a shorter prompt or select a different model.',
    );
  }
  return {
    content,
    model: payload?.model ?? config.model ?? 'unknown',
    usage: {
      promptTokens: payload?.usage?.prompt_tokens,
      completionTokens: payload?.usage?.completion_tokens,
    },
    latencyMs: Date.now() - started,
  };
}

export interface DiagnosticsResult {
  ok: boolean;
  provider: string;
  baseUrlHost: string;
  configured: boolean;
  modelRequested: string | null;
  availableModels: string[];
  latencyMs: number;
  message: string;
  code?: AiError['code'];
  hint?: string;
}

export function hostOf(baseUrl: string): string {
  try {
    return new URL(baseUrl).host;
  } catch {
    return baseUrl;
  }
}

export async function diagnose(config: AiConfig): Promise<DiagnosticsResult> {
  const started = Date.now();
  if (!config.apiKey) {
    return {
      ok: false,
      provider: config.provider,
      baseUrlHost: hostOf(config.baseUrl),
      configured: false,
      modelRequested: config.model || null,
      availableModels: [],
      latencyMs: 0,
      message: 'No API key is configured on the server.',
      code: 'not_configured',
      hint: 'Set AI_API_KEY in .env or save a key in AI settings. Keys stay server-side.',
    };
  }
  try {
    const models = await listModels(config);
    const latencyMs = Date.now() - started;
    const modelOk = !config.model || models.length === 0 || models.includes(config.model);
    return {
      ok: modelOk,
      provider: config.provider,
      baseUrlHost: hostOf(config.baseUrl),
      configured: true,
      modelRequested: config.model || null,
      availableModels: models.slice(0, 60),
      latencyMs,
      message: modelOk
        ? `Connected. ${models.length} model(s) reported by the provider.`
        : `Connected, but the configured model "${config.model}" was not in the provider's model list.`,
      hint: modelOk ? undefined : 'Choose one of the available models or clear AI_MODEL.',
    };
  } catch (error) {
    const aiError = error as AiError;
    return {
      ok: false,
      provider: config.provider,
      baseUrlHost: hostOf(config.baseUrl),
      configured: true,
      modelRequested: config.model || null,
      availableModels: [],
      latencyMs: Date.now() - started,
      message: aiError.message,
      code: aiError.code,
      hint: aiError.hint,
    };
  }
}
