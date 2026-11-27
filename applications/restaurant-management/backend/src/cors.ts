import cors, { CorsOptions } from 'cors';
import { env } from './env.js';

function parseAllowedOrigins(): string[] {
  return env.ESENZIAT_ALLOWED_ORIGINS
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

export const corsOptions: CorsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (e.g., mobile apps, curl) in development
    if (!origin) {
      callback(null, true);
      return;
    }

    const allowed = parseAllowedOrigins();
    if (allowed.includes(origin)) {
      callback(null, true);
      return;
    }

    callback(new Error(`Origin ${origin} not allowed`), false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-Id', 'Idempotency-Key'],
  exposedHeaders: ['X-Request-Id', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
  maxAge: 86400,
};

export const corsMiddleware = cors(corsOptions);
