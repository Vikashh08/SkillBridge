import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import type { AuthUser, RoleAssignment, UserRole } from '../types.js';

export const SESSION_COOKIE_NAME = 'sb_session';

const secretKey = new TextEncoder().encode(config.sessionSecret);
let jwksResolver: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks() {
  if (!jwksResolver) {
    const jwksUrl = new URL(`${config.oidcIssuerUrl}/protocol/openid-connect/certs`);
    jwksResolver = createRemoteJWKSet(jwksUrl);
  }
  return jwksResolver;
}

export async function issueSessionToken(userId: string, activeRole: UserRole): Promise<string> {
  return new SignJWT({ sub: userId, activeRole })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer('skillbridge-api')
    .setExpirationTime('8h')
    .sign(secretKey);
}

export async function loadAuthUser(
  userId: string,
  preferredRole?: UserRole,
): Promise<AuthUser | null> {
  const userRes = await query<{
    id: string;
    email: string;
    full_name: string;
    status: AuthUser['status'];
    onboarding_completed: boolean;
  }>(
    `SELECT id, email, full_name, status, onboarding_completed
     FROM users WHERE id = $1`,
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

  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    status: user.status,
    onboardingCompleted: user.onboarding_completed,
    activeRole: chosenRole ? chosenRole.role : 'student',
    organizationId: chosenRole ? chosenRole.organizationId : null,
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
 * Accepts either our signed HttpOnly session cookie or an OIDC Bearer JWT.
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

    try {
      const verified = await jwtVerify(token, secretKey, { issuer: 'skillbridge-api' });
      userId = verified.payload.sub;
      activeRole = verified.payload.activeRole as UserRole | undefined;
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

    const authUser = await loadAuthUser(userId, activeRole);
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
