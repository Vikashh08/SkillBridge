import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { issueSessionToken } from '../middleware/auth.js';

describe('Backend Default-Deny Auth & RBAC', () => {
  const app = createApp();

  it('rejects unauthenticated requests to protected endpoints (401)', async () => {
    const endpoints = [
      '/api/auth/me',
      '/api/students/me',
      '/api/portfolios/me',
      '/api/jobs/mine',
      '/api/courses',
      '/api/analytics/institution',
      '/api/analytics/benchmarking',
      '/api/analytics/industry',
      '/api/integrations',
      '/api/notifications',
      '/api/admin/system-health',
      '/api/admin/audit-logs',
    ];

    for (const ep of endpoints) {
      const res = await request(app).get(ep);
      expect(res.status, `Expected 401 for ${ep}`).toBe(401);
    }
  });

  it('rejects tampered bearer tokens with 401', async () => {
    const res = await request(app)
      .get('/api/students/me')
      .set('Authorization', 'Bearer tampered.jwt.token');
    expect(res.status).toBe(401);
  });

  it('issues verifiable HS256 session tokens for authorized roles', async () => {
    const token = await issueSessionToken('00000000-0000-0000-0000-000000000001', 'student');
    expect(token.split('.')).toHaveLength(3);
  });
});
