import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../utils/http.js';

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

/**
 * Small in-memory fixed-window limiter for authentication endpoints. In a multi-instance
 * deployment this would be backed by Redis; the interface stays the same.
 */
export function rateLimit(options: { windowMs: number; max: number; key?: (req: Request) => string }) {
  const { windowMs, max, key } = options;
  return (req: Request, res: Response, next: NextFunction) => {
    const bucketKey = `${key ? key(req) : req.ip}:${req.path}`;
    const now = Date.now();
    const bucket = buckets.get(bucketKey);
    if (!bucket || bucket.resetAt < now) {
      buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      res.setHeader('Retry-After', Math.ceil((bucket.resetAt - now) / 1000));
      return next(new ApiError(429, 'Too many attempts. Please wait a moment and try again.', 'RATE_LIMITED'));
    }
    next();
  };
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt < now) buckets.delete(key);
  }
}, 60_000).unref();
