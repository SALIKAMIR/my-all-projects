import { serialize } from 'cookie';
import { getEnv } from '@esenziat/config';
import { SESSION_TTL_SECONDS } from './session.js';

export const SESSION_COOKIE_NAME = 'esz_rest_sid';

function isProduction(): boolean {
  const env = getEnv();
  return env.ESENZIAT_ENV === 'production' || env.NODE_ENV === 'production';
}

export function sessionCookie(token: string, maxAgeSeconds: number = SESSION_TTL_SECONDS): string {
  return serialize(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeSeconds,
  });
}

export function clearedSessionCookie(): string {
  return serialize(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure: isProduction(),
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    expires: new Date(0),
  });
}

export function readSessionCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    const name = part.slice(0, separator).trim();
    if (name !== SESSION_COOKIE_NAME) continue;
    const value = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value) || null;
    } catch {
      return value || null;
    }
  }
  return null;
}
