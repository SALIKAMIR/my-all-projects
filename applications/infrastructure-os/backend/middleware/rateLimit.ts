import type { NextFunction, Request, Response } from 'express';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function consume(key: string, limit: number, windowMs: number): { allowed: boolean; retryAfter: number } {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfter: 0 };
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return { allowed: false, retryAfter: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfter: 0 };
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}, 60_000).unref?.();

export function rateLimit(options: { limit: number; windowMs: number; key?: (req: Request) => string }) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${options.key ? options.key(req) : req.ip}:${req.method}:${req.baseUrl}${req.path}`;
    const result = consume(key, options.limit, options.windowMs);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfter));
      res.status(429).json({
        error: {
          code: 'rate_limited',
          message: `Too many requests. Try again in ${result.retryAfter}s.`,
        },
      });
      return;
    }
    next();
  };
}
