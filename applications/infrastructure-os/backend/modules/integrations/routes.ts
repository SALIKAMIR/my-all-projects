import { Router } from 'express';
import fs from 'node:fs/promises';
import { z } from 'zod';
import { db } from '../../db/client.js';
import { env } from '../../config/env.js';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { decryptSecret, maskSecret, uuid } from '../../lib/crypto.js';
import { diagnose, hostOf, type AiConfig } from '../ai/provider.js';

const router = Router();
router.use(requireAuth);

const CATALOG = [
  {
    key: 'local-storage',
    name: 'File storage (local driver)',
    category: 'storage',
    description: 'Stores uploaded documents on the server filesystem.',
    config: {},
  },
  {
    key: 'ai-provider',
    name: 'Freebuff AI provider',
    category: 'ai',
    description: 'OpenAI-compatible chat completions used by the AI assistant.',
    config: {},
  },
  {
    key: 'email-smtp',
    name: 'Email notifications (SMTP)',
    category: 'email',
    description: 'Invitation and password-reset delivery. Requires an SMTP transport implementation.',
    config: { host: env.smtp.host || null, from: env.smtp.from },
  },
  {
    key: 'pdf-processing',
    name: 'PDF processing',
    category: 'documents',
    description: 'Client-side PDF.js rendering and markup. Server-side PDF generation is not implemented.',
    config: {},
  },
  {
    key: 'spreadsheet-export',
    name: 'Spreadsheet import / export',
    category: 'documents',
    description: 'CSV import for BOQ and CSV export for BOQ, reports and registers.',
    config: {},
  },
  {
    key: 'cad-processing',
    name: 'CAD processing',
    category: 'engineering',
    description: 'Native JSON geometry plus SVG export. DWG/DXF conversion is not implemented.',
    config: {},
  },
  {
    key: 'accounting-sync',
    name: 'Accounting system sync',
    category: 'finance',
    description: 'Extension point for external accounting systems. No provider is connected.',
    config: {},
  },
];

async function ensureCatalog(companyId: string) {
  for (const entry of CATALOG) {
    await db.query(
      `INSERT INTO integrations (id, company_id, key, name, category, config, status)
       VALUES ($1,$2,$3,$4,$5,$6,'not_configured')
       ON CONFLICT (company_id, key) DO NOTHING`,
      [uuid(), companyId, entry.key, entry.name, entry.category, JSON.stringify(entry.config)],
    );
  }
}

router.get(
  '/',
  requirePermission('integrations.view'),
  asyncHandler(async (req, res) => {
    await ensureCatalog(req.companyId!);
    const { rows } = await db.query(
      `SELECT * FROM integrations WHERE company_id = $1 ORDER BY category, name`,
      [req.companyId],
    );
    const { rows: aiRows } = await db.query<{ api_key_encrypted: string | null; base_url: string | null; model: string | null }>(
      'SELECT api_key_encrypted, base_url, model FROM ai_provider_settings WHERE company_id = $1',
      [req.companyId],
    );
    res.json({
      integrations: rows.map((row) => {
        if (row.key === 'ai-provider') {
          const key = aiRows[0]?.api_key_encrypted ? decryptSecret(aiRows[0].api_key_encrypted) : env.ai.apiKey;
          return {
            ...row,
            status: key ? 'configured' : 'not_configured',
            config: {
              baseUrlHost: hostOf(aiRows[0]?.base_url || env.ai.baseUrl),
              model: aiRows[0]?.model || env.ai.model || null,
              keyPreview: maskSecret(key),
            },
          };
        }
        if (row.key === 'email-smtp') {
          return {
            ...row,
            status: env.smtp.host ? 'configured' : 'not_configured',
            config: { host: env.smtp.host || null, from: env.smtp.from },
          };
        }
        if (row.key === 'local-storage') {
          return { ...row, status: 'connected', enabled: true };
        }
        return row;
      }),
      environment: {
        storageDriver: env.storageDriver,
        smtpConfigured: Boolean(env.smtp.host),
        aiKeyConfigured: Boolean(env.ai.apiKey),
      },
    });
  }),
);

router.patch(
  '/:id',
  requirePermission('integrations.edit'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        enabled: z.boolean().optional(),
        config: z.record(z.unknown()).optional(),
      })
      .parse(req.body);

    const secretKeyPattern = /(key|secret|password|token|credential)/i;
    if (body.config && Object.keys(body.config).some((key) => secretKeyPattern.test(key))) {
      throw badRequest(
        'Credentials must not be stored in integration configuration. Use environment variables or the AI provider settings.',
      );
    }

    const existing = await db.query<{ key: string }>(
      'SELECT key FROM integrations WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!existing.rows[0]) throw notFound('Integration not found');

    const sets: string[] = [];
    const params: unknown[] = [];
    if (body.enabled !== undefined) {
      params.push(body.enabled);
      sets.push(`enabled = $${params.length}`);
    }
    if (body.config !== undefined) {
      params.push(JSON.stringify(body.config));
      sets.push(`config = $${params.length}`);
    }
    params.push(req.params.id);
    await db.query(`UPDATE integrations SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length}`, params);
    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'update',
      entityType: 'integration',
      entityId: req.params.id,
      summary: `Updated integration ${existing.rows[0].key}`,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

router.post(
  '/:id/test',
  requirePermission('integrations.edit'),
  asyncHandler(async (req, res) => {
    const existing = await db.query<{ key: string }>(
      'SELECT key FROM integrations WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const integration = existing.rows[0];
    if (!integration) throw notFound('Integration not found');

    let result: { ok: boolean; message: string; hint?: string; details?: Record<string, unknown> } = {
      ok: false,
      message: 'No test is implemented for this integration.',
      hint: 'This integration is an extension point in the current build.',
    };

    if (integration.key === 'local-storage') {
      try {
        await fs.mkdir(env.storageDir, { recursive: true });
        const probe = `${env.storageDir}/.probe-${Date.now()}`;
        await fs.writeFile(probe, 'ok');
        await fs.unlink(probe);
        result = { ok: true, message: `Local storage is writable at ${env.storageDir}.`, details: { driver: 'local' } };
      } catch (error) {
        result = { ok: false, message: `Storage directory is not writable: ${(error as Error).message}` };
      }
    } else if (integration.key === 'ai-provider') {
      const { rows } = await db.query<{ api_key_encrypted: string | null; base_url: string | null; model: string | null; timeout_ms: number }>(
        'SELECT api_key_encrypted, base_url, model, timeout_ms FROM ai_provider_settings WHERE company_id = $1',
        [req.companyId],
      );
      const row = rows[0];
      let storedKey = '';
      if (row?.api_key_encrypted) {
        try {
          storedKey = decryptSecret(row.api_key_encrypted);
        } catch {
          storedKey = '';
        }
      }
      const config: AiConfig = {
        provider: env.ai.provider,
        baseUrl: row?.base_url || env.ai.baseUrl,
        apiKey: storedKey || env.ai.apiKey,
        model: row?.model || env.ai.model,
        timeoutMs: row?.timeout_ms || env.ai.timeoutMs,
        maxOutputTokens: env.ai.maxOutputTokens,
      };
      const diagnosis = await diagnose(config);
      result = {
        ok: diagnosis.ok,
        message: diagnosis.message,
        hint: diagnosis.hint,
        details: {
          baseUrlHost: diagnosis.baseUrlHost,
          modelRequested: diagnosis.modelRequested,
          availableModels: diagnosis.availableModels,
          latencyMs: diagnosis.latencyMs,
          provider: diagnosis.provider,
        },
      };
    } else if (integration.key === 'email-smtp') {
      result = env.smtp.host
        ? {
            ok: false,
            message: 'SMTP host is configured, but this build has no mail transport driver.',
            hint: 'Connect a transactional email provider, then implement the transport in server/lib/mailer.ts.',
            details: { host: env.smtp.host, port: env.smtp.port, from: env.smtp.from },
          }
        : {
            ok: false,
            message: 'SMTP is not configured.',
            hint: 'Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and SMTP_FROM. Invitation links remain available in the admin UI until then.',
          };
    } else if (integration.key === 'spreadsheet-export') {
      result = { ok: true, message: 'CSV import/export is implemented and available (XLSX binary files are not).' };
    } else if (integration.key === 'cad-processing') {
      result = {
        ok: true,
        message: 'Native JSON geometry and server-side SVG export are available. DWG/DXF import/export is not implemented.',
      };
    } else if (integration.key === 'pdf-processing') {
      result = {
        ok: true,
        message: 'PDF viewing and markup annotations are implemented in the client with PDF.js. Server-side PDF generation is not implemented.',
      };
    }

    await db.query(
      `UPDATE integrations SET last_tested_at = now(), last_test_ok = $1, last_error = $2,
              status = CASE WHEN $1 THEN 'connected' WHEN status = 'connected' THEN 'error' ELSE status END,
              updated_at = now()
        WHERE id = $3`,
      [result.ok, result.ok ? null : result.message, req.params.id],
    );
    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'diagnostics',
      entityType: 'integration',
      entityId: req.params.id,
      summary: `Tested integration ${integration.key}: ${result.ok ? 'ok' : 'failed'}`,
      metadata: { message: result.message },
      ip: req.ip,
    });
    res.status(200).json(result);
  }),
);

export default router;
