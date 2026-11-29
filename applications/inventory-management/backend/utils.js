export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const bad = (message) => {
  throw new HttpError(400, message);
};

export const notFound = (message = 'Not found') => {
  throw new HttpError(404, message);
};

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const num = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export const clamp = (n, min, max) => Math.min(Math.max(n, min), max);

export const str = (value, fallback = '') =>
  value === undefined || value === null ? fallback : String(value).trim();

export const nowSql = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

export const actorOf = (req) => str(req?.user?.username, 'operator') || 'operator';

export function requireFields(body, fields) {
  for (const field of fields) {
    const value = body?.[field];
    if (value === undefined || value === null || String(value).trim() === '') {
      bad(`Field "${field}" is required`);
    }
  }
}
