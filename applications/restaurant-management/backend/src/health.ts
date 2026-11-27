import { Request, Response } from 'express';

export function healthRouter() {
  return async (_req: Request, res: Response) => {
    const checks: Record<string, { status: 'ok' | 'error'; detail?: string }> = {
      db: { status: 'ok' },
    };

    try {
      const { getDb } = await import('@esenziat/db');
      const db = getDb();
      await db
        .selectFrom('platform_tenants')
        .select('id')
        .limit(1)
        .executeTakeFirst();
    } catch (err) {
      checks.db = { status: 'error', detail: String(err) };
    }

    const overall = Object.values(checks).every((c) => c.status === 'ok') ? 'ok' : 'degraded';

    res.json({
      status: overall,
      environment: process.env.ESENZIAT_ENV ?? 'development',
      timestamp: new Date().toISOString(),
      checks,
    });
  };
}
