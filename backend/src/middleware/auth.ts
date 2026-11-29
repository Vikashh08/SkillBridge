import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import type { AuthUser, RoleAssignment, UserRole } from '../types.js';

export const SESSION_COOKIE_NAME = 'sb_session';
export const REFRESH_COOKIE_NAME = 'sb_refresh';

const secretKey = new TextEncoder().encode(config.sessionSecret);
let jwksResolver: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks() {
  if (!jwksResolver) {
    const jwksUrl = new URL(`${config.oidcIssuerUrl}/protocol/openid-connect/certs`);
    jwksResolver = createRemoteJWKSet(jwksUrl);
  }
  return jwksResolver;
}

export async function issueSessionToken(
  userId: string,
  activeRole: UserRole,
  sessionId?: string,
): Promise<string> {
  return new SignJWT({ sub: userId, activeRole, ...(sessionId ? { sid: sessionId } : {}) })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer('skillbridge-api')
    .setExpirationTime('8h')
    .sign(secretKey);
}

export async function loadAuthUser(
  userId: string,
  preferredRole?: UserRole,
  sessionId?: string,
): Promise<AuthUser | null> {
  const userRes = await query<{
    id: string;
    email: string;
    full_name: string;
    status: AuthUser['status'];
    onboarding_completed: boolean;
    email_verified_at: string | null;
    mfa_enabled: boolean | null;
  }>(
    `SELECT u.id, u.email, u.full_name, u.status, u.onboarding_completed, u.email_verified_at,
            COALESCE(m.enabled, FALSE) AS mfa_enabled
     FROM users u
     LEFT JOIN mfa_settings m ON m.user_id = u.id
     WHERE u.id = $1`,
    [userId],
  );
  if (!userRes.rowCount) return null;
  const user = userRes.rows[0];

  const rolesRes = await query<{
    id: string;
    role: UserRole;
    organization_id: string | null;
    organization_name: string | null;
    organization_type: 'institution' | 'company' | null;
    approval_status: RoleAssignment['approvalStatus'];
  }>(
    `SELECT ur.id, ur.role, ur.organization_id, o.name AS organization_name,
            o.organization_type, ur.approval_status
     FROM user_roles ur
     LEFT JOIN organizations o ON o.id = ur.organization_id
     WHERE ur.user_id = $1
     ORDER BY ur.created_at ASC`,
    [userId],
  );

  const roles: RoleAssignment[] = rolesRes.rows.map((r) => ({
    id: r.id,
    role: r.role,
    organizationId: r.organization_id,
    organizationName: r.organization_name,
    organizationType: r.organization_type,
    approvalStatus: r.approval_status,
  }));

  const approvedRoles = roles.filter((r) => r.approvalStatus === 'approved');
  const chosenRole =
    (preferredRole && approvedRoles.find((r) => r.role === preferredRole)) ||
    approvedRoles[0] ||
    roles[0];

  const activeRole = chosenRole ? chosenRole.role : 'student';
  const permsRes = await query<{ name: string }>(
    `SELECT p.name
     FROM permissions p
     JOIN role_permissions rp ON rp.permission_id = p.id
     JOIN roles r ON r.id = rp.role_id
     WHERE r.name = $1`,
    [activeRole],
  );

  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    status: user.status,
    onboardingCompleted: user.onboarding_completed,
    emailVerified: Boolean(user.email_verified_at),
    mfaEnabled: Boolean(user.mfa_enabled),
    activeRole,
    organizationId: chosenRole ? chosenRole.organizationId : null,
    sessionId,
    permissions: permsRes.rows.map((p) => p.name),
    roles,
  };
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

/**
 * Default-deny authentication middleware.
 * Accepts signed HttpOnly session cookies (backed by user_sessions when sid is set) or OIDC Bearer JWTs.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const token = bearerToken ?? cookieToken;

    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    let userId: string | undefined;
    let activeRole: UserRole | undefined;
    let sessionId: string | undefined;

    try {
      const verified = await jwtVerify(token, secretKey, { issuer: 'skillbridge-api' });
      userId = verified.payload.sub;
      activeRole = verified.payload.activeRole as UserRole | undefined;
      sessionId = verified.payload.sid as string | undefined;
    } catch {
      if (config.oidcMode === 'oidc' && bearerToken) {
        const verifiedOidc = await jwtVerify(bearerToken, getJwks(), {
          issuer: config.oidcIssuerUrl,
        });
        const email = verifiedOidc.payload.email as string | undefined;
        const sub = verifiedOidc.payload.sub;
        if (sub || email) {
          const found = await query<{ id: string }>(
            'SELECT id FROM users WHERE identity_provider_id = $1 OR email = $2 LIMIT 1',
            [sub ?? '', email ?? ''],
          );
          userId = found.rows[0]?.id;
        }
      }
    }

    if (!userId) {
      res.status(401).json({ error: 'Invalid or expired authentication token' });
      return;
    }

    if (sessionId) {
      const sessRes = await query<{ id: string }>(
        `SELECT id FROM user_sessions
         WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL AND expires_at > NOW()`,
        [sessionId, userId],
      );
      if (!sessRes.rowCount) {
        res.status(401).json({ error: 'Session revoked or expired' });
        return;
      }
      await query('UPDATE user_sessions SET last_seen_at = NOW() WHERE id = $1', [sessionId]);
    }

    const authUser = await loadAuthUser(userId, activeRole, sessionId);
    if (!authUser) {
      res.status(401).json({ error: 'User account not found' });
      return;
    }

    req.authUser = authUser;
    next();
  } catch {
    res.status(401).json({ error: 'Authentication verification failed' });
  }
}

export function requireActiveAccount(req: Request, res: Response, next: NextFunction): void {
  const user = req.authUser;
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (user.status === 'suspended') {
    res.status(403).json({ error: 'Account is suspended. Contact your institution administrator.' });
    return;
  }
  if (user.status === 'pending_verification') {
    res.status(403).json({
      error: 'Account role verification is pending administrator approval.',
      code: 'PENDING_VERIFICATION',
    });
    return;
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const hasApprovedRole = user.roles.some(
      (r) => allowedRoles.includes(r.role) && r.approvalStatus === 'approved',
    );
    if (!hasApprovedRole || !allowedRoles.includes(user.activeRole)) {
      res.status(403).json({
        error: `Forbidden: requires one of [${allowedRoles.join(', ')}]`,
      });
      return;
    }
    next();
  };
}

export function requirePermission(...requiredPermissions: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const hasAll = requiredPermissions.every((p) => user.permissions.includes(p));
    if (!hasAll) {
      res.status(403).json({
        error: `Forbidden: missing required permission [${requiredPermissions.join(', ')}]`,
      });
      return;
    }
    next();
  };
}
