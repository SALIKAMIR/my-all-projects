import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  validatePasswordStrength,
  isLegacyInsecureHash,
  equalizeTiming,
} from '../src/auth/password.js';

test('password hashing uses a salted scrypt hash and verifies correctly', async () => {
  const password = 'CorrectHorseBattery9!';
  const first = await hashPassword(password);
  const second = await hashPassword(password);

  assert.match(first, /^scrypt\$16384\$8\$1\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
  assert.notEqual(first, second, 'each hash must use a fresh salt');
  assert.equal(await verifyPassword(password, first), true);
  assert.equal(await verifyPassword(password, second), true);
  assert.equal(await verifyPassword('WrongPassword1!', first), false);
});

test('verifyPassword rejects malformed, weak and legacy hashes', async () => {
  assert.equal(await verifyPassword('anything', ''), false);
  assert.equal(await verifyPassword('anything', 'plaintext'), false);
  assert.equal(await verifyPassword('anything', 'hashed:anything'), false);
  assert.equal(await verifyPassword('anything', 'scrypt$1$1$1$AAAA$AAAA'), false);
  assert.equal(isLegacyInsecureHash('hashed:secret'), true);
  assert.equal(isLegacyInsecureHash('scrypt$16384$8$1$a$b'), false);
  assert.equal(isLegacyInsecureHash(null), false);
});

test('password strength policy enforces length and character classes', () => {
  assert.equal(validatePasswordStrength('short').valid, false);

  const weak = validatePasswordStrength('alllowercase123!');
  assert.equal(weak.valid, false);
  assert.ok(weak.errors.some((error) => error.includes('uppercase')));

  const strong = validatePasswordStrength('StrongPassw0rd!2026');
  assert.deepEqual(strong, { valid: true, errors: [] });
});

test('timing equalization completes for unknown accounts', async () => {
  await assert.doesNotReject(equalizeTiming('SomePassword1!'));
});
