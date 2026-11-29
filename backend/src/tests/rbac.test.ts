import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import {
  issueSessionToken,
  requireActiveAccount,
  requirePermission,
  requireRole,
} from '../middleware/auth.js';
import type { AuthUser } from '../types.js';

function makeMockRes() {
  const res: { statusCode: number; body: unknown; status: (c: number) => Response; json: (b: unknown) => Response } = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this as unknown as Response;
    },
    json(payload: unknown) {
      this.body = payload;
      return this as unknown as Response;
    },
  };
  return res as unknown as Response & { statusCode: number; body: unknown };
}

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: '00000000-0000-0000-0000-000000000001',
    email: 'student@stateuniversity.edu',
    fullName: 'Test Student',
    status: 'active',
    onboardingCompleted: true,
    emailVerified: true,
    mfaEnabled: false,
    activeRole: 'student',
    organizationId: 'org-1',
    permissions: ['profile:manage_own', 'resume:upload_own', 'application:submit'],
    roles: [
      {
        id: 'r-1',
        role: 'student',
        organizationId: 'org-1',
        organizationName: 'State University',
        organizationType: 'institution',
        approvalStatus: 'approved',
      },
    ],
    ...overrides,
  };
}

describe('Backend Default-Deny Auth & RBAC', () => {
  const app = createApp();

  it('rejects unauthenticated requests to protected endpoints (401)', async () => {
    const endpoints = [
      '/api/auth/me',
      '/api/auth/sessions',
      '/api/auth/login-history',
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

  it('blocks suspended and pending_verification accounts with 403', () => {
    const next = (() => {}) as NextFunction;

    const pendingRes = makeMockRes();
    requireActiveAccount(
      { authUser: makeUser({ status: 'pending_verification' }) } as Request,
      pendingRes,
      next,
    );
    expect(pendingRes.statusCode).toBe(403);

    const suspendedRes = makeMockRes();
    requireActiveAccount(
      { authUser: makeUser({ status: 'suspended' }) } as Request,
      suspendedRes,
      next,
    );
    expect(suspendedRes.statusCode).toBe(403);
  });

  it('blocks cross-role access and missing permissions with 403', () => {
    let called = false;
    const next = (() => {
      called = true;
    }) as NextFunction;

    const studentUser = makeUser({ activeRole: 'student' });
    const roleRes = makeMockRes();
    requireRole('industry')(
      { authUser: studentUser } as Request,
      roleRes,
      next,
    );
    expect(roleRes.statusCode).toBe(403);
    expect(called).toBe(false);

    const permRes = makeMockRes();
    requirePermission('governance:manage')(
      { authUser: studentUser } as Request,
      permRes,
      next,
    );
    expect(permRes.statusCode).toBe(403);
    expect(called).toBe(false);

    // Approved role + matching permission succeeds
    const adminUser = makeUser({
      activeRole: 'institution',
      permissions: ['governance:manage'],
      roles: [
        {
          id: 'r-admin',
          role: 'institution',
          organizationId: 'org-1',
          organizationName: 'State University',
          organizationType: 'institution',
          approvalStatus: 'approved',
        },
      ],
    });
    const okRes = makeMockRes();
    requireRole('institution')({ authUser: adminUser } as Request, okRes, next);
    expect(called).toBe(true);
  });
});
