import { describe, expect, it } from 'vitest';
import {
  computeTotpCode,
  generateRecoveryCodes,
  generateSecureToken,
  generateTotpSecret,
  hashPassword,
  hashToken,
  verifyPassword,
  verifyTotpCode,
} from '../services/security.js';

describe('Section 1 Security Primitives', () => {
  it('hashes and verifies passwords with scrypt timing-safe comparison', async () => {
    const hash = await hashPassword('SkillBridge123!');
    expect(hash.startsWith('scrypt:')).toBe(true);
    expect(await verifyPassword('SkillBridge123!', hash)).toBe(true);
    expect(await verifyPassword('WrongPassword!', hash)).toBe(false);
  });

  it('generates and verifies SHA-256 verification/reset tokens', () => {
    const { raw, hash } = generateSecureToken();
    expect(raw.length).toBe(64);
    expect(hash).toBe(hashToken(raw));
  });

  it('generates and verifies RFC 6238 TOTP codes and recovery codes', () => {
    const secret = generateTotpSecret();
    const code = computeTotpCode(secret);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code)).toBe(true);
    expect(verifyTotpCode(secret, '000000')).toBe(false);

    const recovery = generateRecoveryCodes(4);
    expect(recovery).toHaveLength(4);
    expect(recovery[0].hash).toBe(hashToken(recovery[0].raw));
  });
});
