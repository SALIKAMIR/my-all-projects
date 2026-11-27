import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/client.js';
import { env } from '../../config/env.js';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, forbidden, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { decryptSecret, encryptSecret, maskSecret, uuid } from '../../lib/crypto.js';
import { AiError, chatCompletion, diagnose, hostOf, type AiConfig, type ChatMessage } from './provider.js';
import { ASSISTANT_SYSTEM_PROMPT, buildAssistantContext } from './context.js';
import type { AuthedRequest } from '../../types.js';

const router = Router();
router.use(requireAuth);

async function resolveConfig(req: AuthedRequest): Promise<AiConfig> {
  const { rows } = await db.query<{
    provider: string;
    base_url: string | null;
    model: string | null;
    api_key_encrypted: string | null;
    timeout_ms: number;
  }>('SELECT * FROM ai_provider_settings WHERE company_id = $1', [req.companyId]);

  const row = rows[0];
  let storedKey = '';
  if (row?.api_key_encrypted) {
    try {
      storedKey = decryptSecret(row.api_key_encrypted);
    } catch {
      storedKey = '';
    }
  }
  return {
    provider: row?.provider || env.ai.provider,
    baseUrl: row?.base_url || env.ai.baseUrl,
    apiKey: storedKey || env.ai.apiKey,
    model: row?.model || env.ai.model,
    timeoutMs: row?.timeout_ms || env.ai.timeoutMs,
    maxOutputTokens: env.ai.maxOutputTokens,
  };
}

router.get(
  '/status',
  requirePermission('ai.view'),
  asyncHandler(async (req, res) => {
    const config = await resolveConfig(req as AuthedRequest);
    const { rows } = await db.query<{ api_key_encrypted: string | null; updated_at: string | null; updated_by: string | null }>(
      'SELECT api_key_encrypted, updated_at, updated_by FROM ai_provider_settings WHERE company_id = $1',
      [req.companyId],
    );
    res.json({
      provider: config.provider,
      baseUrlHost: hostOf(config.baseUrl),
      baseUrl: config.baseUrl,
      configured: Boolean(config.apiKey),
      keySource: rows[0]?.api_key_encrypted ? 'company_settings' : config.apiKey ? 'server_environment' : 'none',
      keyPreview: config.apiKey ? maskSecret(config.apiKey) : null,
      model: config.model || null,
      timeoutMs: config.timeoutMs,
      maxOutputTokens: config.maxOutputTokens,
      capabilities: {
        chat: true,
        streaming: false,
        tools: false,
        note: 'This build calls an OpenAI-compatible chat completions endpoint without tool execution.',
      },
      updatedAt: rows[0]?.updated_at ?? null,
    });
  }),
);

router.post(
  '/test',
  requirePermission('ai.view'),
  asyncHandler(async (req, res) => {
    const config = await resolveConfig(req as AuthedRequest);
    const result = await diagnose(config);
    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'diagnostics',
      entityType: 'ai_provider',
      entityId: config.provider,
      summary: `AI connection test: ${result.ok ? 'ok' : result.code ?? 'failed'}`,
      metadata: { baseUrlHost: result.baseUrlHost, model: result.modelRequested },
      ip: req.ip,
    });
    res.status(result.ok ? 200 : 502).json(result);
  }),
);

router.put(
  '/settings',
  requirePermission('ai.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        provider: z.string().trim().max(40).optional(),
        baseUrl: z.string().url().optional(),
        model: z.string().trim().max(120).optional().nullable(),
        apiKey: z.string().trim().min(8).max(400).optional(),
        timeoutMs: z.coerce.number().int().min(5000).max(180000).optional(),
        clearApiKey: z.boolean().optional(),
      })
      .parse(req.body);

    const existing = await db.query<{ api_key_encrypted: string | null }>(
      'SELECT api_key_encrypted FROM ai_provider_settings WHERE company_id = $1',
      [req.companyId],
    );
    let encrypted = existing.rows[0]?.api_key_encrypted ?? null;
    if (body.clearApiKey) encrypted = null;
    if (body.apiKey) encrypted = encryptSecret(body.apiKey);

    const provider = body.provider ?? env.ai.provider;
    const baseUrl = body.baseUrl ?? env.ai.baseUrl;
    const model = body.model ?? env.ai.model ?? null;
    const timeoutMs = body.timeoutMs ?? env.ai.timeoutMs;

    if (existing.rows.length) {
      await db.query(
        `UPDATE ai_provider_settings SET provider = $1, base_url = $2, model = $3, api_key_encrypted = $4,
                timeout_ms = $5, updated_by = $6, updated_at = now() WHERE company_id = $7`,
        [provider, baseUrl, model, encrypted, timeoutMs, req.user!.id, req.companyId],
      );
    } else {
      await db.query(
        `INSERT INTO ai_provider_settings (company_id, provider, base_url, model, api_key_encrypted, timeout_ms, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [req.companyId, provider, baseUrl, model, encrypted, timeoutMs, req.user!.id],
      );
    }

    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'update',
      entityType: 'ai_provider',
      entityId: provider,
      summary: 'Updated AI provider settings',
      metadata: { baseUrl, model, keyChanged: Boolean(body.apiKey), keyCleared: Boolean(body.clearApiKey) },
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

router.get(
  '/conversations',
  requirePermission('ai.view'),
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT c.*, (SELECT COUNT(*) FROM ai_messages m WHERE m.conversation_id = c.id) AS message_count
         FROM ai_conversations c WHERE c.company_id = $1 AND c.user_id = $2
        ORDER BY c.updated_at DESC LIMIT 50`,
      [req.companyId, req.user!.id],
    );
    res.json({ conversations: rows });
  }),
);

router.get(
  '/conversations/:id',
  requirePermission('ai.view'),
  asyncHandler(async (req, res) => {
    const conversation = await db.query(
      'SELECT * FROM ai_conversations WHERE id = $1 AND company_id = $2 AND user_id = $3',
      [req.params.id, req.companyId, req.user!.id],
    );
    if (!conversation.rows[0]) throw notFound('Conversation not found');
    const messages = await db.query(
      'SELECT id, role, content, metadata, created_at FROM ai_messages WHERE conversation_id = $1 ORDER BY created_at',
      [req.params.id],
    );
    res.json({ conversation: conversation.rows[0], messages: messages.rows });
  }),
);

router.delete(
  '/conversations/:id',
  requirePermission('ai.view'),
  asyncHandler(async (req, res) => {
    const result = await db.query(
      'DELETE FROM ai_conversations WHERE id = $1 AND company_id = $2 AND user_id = $3 RETURNING id',
      [req.params.id, req.companyId, req.user!.id],
    );
    if (!result.rows[0]) throw notFound('Conversation not found');
    res.json({ deleted: true });
  }),
);

router.post(
  '/chat',
  requirePermission('ai.view'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        message: z.string().trim().min(1, 'Type a message').max(8000),
        conversationId: z.string().uuid().optional().nullable(),
        projectId: z.string().uuid().optional().nullable(),
      })
      .parse(req.body);

    const config = await resolveConfig(req as AuthedRequest);

    let conversationId = body.conversationId ?? null;
    if (conversationId) {
      const existing = await db.query('SELECT id FROM ai_conversations WHERE id = $1 AND company_id = $2 AND user_id = $3', [
        conversationId,
        req.companyId,
        req.user!.id,
      ]);
      if (!existing.rows[0]) throw forbidden('That conversation is not yours');
    }

    const context = await buildAssistantContext(req as AuthedRequest, body.projectId ?? null);

    const userContent = `WORKSPACE CONTEXT (authorized records only):\n${context.text}\n\nUSER QUESTION:\n${body.message}`;

    const history: ChatMessage[] = [{ role: 'system', content: ASSISTANT_SYSTEM_PROMPT }];
    if (conversationId) {
      const previous = await db.query<{ role: string; content: string }>(
        `SELECT role, content FROM ai_messages WHERE conversation_id = $1 ORDER BY created_at DESC LIMIT 8`,
        [conversationId],
      );
      previous.rows
        .reverse()
        .forEach((message) => {
          if (message.role === 'user' || message.role === 'assistant') {
            history.push({ role: message.role as 'user' | 'assistant', content: message.content });
          }
        });
    }
    history.push({ role: 'user', content: userContent });

    try {
      const completion = await chatCompletion(config, history);

      if (!conversationId) {
        conversationId = uuid();
        await db.query(
          `INSERT INTO ai_conversations (id, company_id, user_id, project_id, title, provider, model)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            conversationId,
            req.companyId,
            req.user!.id,
            context.projectId,
            body.message.slice(0, 70),
            config.provider,
            completion.model,
          ],
        );
      }
      await db.query(
        `INSERT INTO ai_messages (id, company_id, conversation_id, role, content) VALUES ($1,$2,$3,'user',$4)`,
        [uuid(), req.companyId, conversationId, body.message],
      );
      await db.query(
        `INSERT INTO ai_messages (id, company_id, conversation_id, role, content, metadata)
         VALUES ($1,$2,$3,'assistant',$4,$5)`,
        [
          uuid(),
          req.companyId,
          conversationId,
          completion.content,
          JSON.stringify({
            model: completion.model,
            latencyMs: completion.latencyMs,
            usage: completion.usage ?? null,
            citations: context.citations,
          }),
        ],
      );
      await db.query('UPDATE ai_conversations SET updated_at = now(), model = $1 WHERE id = $2', [
        completion.model,
        conversationId,
      ]);

      res.json({
        conversationId,
        message: completion.content,
        model: completion.model,
        latencyMs: completion.latencyMs,
        citations: context.citations,
        contextUsed: Boolean(context.text),
      });
    } catch (error) {
      if (error instanceof AiError) {
        await recordAudit({
          companyId: req.companyId,
          userId: req.user!.id,
          action: 'ai.error',
          entityType: 'ai_provider',
          entityId: config.provider,
          summary: `AI request failed: ${error.code}`,
          metadata: { message: error.message },
          ip: req.ip,
        });
        res.status(error.code === 'not_configured' ? 503 : error.code === 'rate_limited' ? 429 : 502).json({
          error: {
            code: `ai_${error.code}`,
            message: error.message,
            details: { hint: error.hint, provider: config.provider, baseUrlHost: hostOf(config.baseUrl) },
          },
        });
        return;
      }
      throw error;
    }
  }),
);

router.post(
  '/suggestions',
  requirePermission('ai.view'),
  asyncHandler(async (req, res) => {
    const projectId = z.string().uuid().optional().nullable().parse(req.body?.projectId);
    if (!projectId) throw badRequest('projectId is required');
    const context = await buildAssistantContext(req as AuthedRequest, projectId);
    res.json({
      suggestions: [
        'Summarise the current project status and the biggest delivery risks.',
        'Which tasks are overdue and what should be recovered first?',
        'Explain the cost variance against the approved budget.',
        'Draft a concise client progress update for this week.',
      ],
      contextPreview: context.text,
    });
  }),
);

export default router;
