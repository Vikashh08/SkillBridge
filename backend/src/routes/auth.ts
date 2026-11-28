import crypto from 'node:crypto';
import { Router } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import {
  issueSessionToken,
  loadAuthUser,
  requireAuth,
  SESSION_COOKIE_NAME,
} from '../middleware/auth.js';
import { recordAuditLog } from '../services/audit.js';
import type { UserRole } from '../types.js';

export const authRouter = Router();

const PKCE_COOKIE = 'sb_oidc_tx';

function setSessionCookie(res: Parameters<Router['get']>[1] extends (...args: infer A) => unknown ? A[1] : never, token: string) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.nodeEnv === 'production',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/',
  });
}

authRouter.get('/config', (_req, res) => {
  res.json({
    oidcMode: config.oidcMode,
    providerName: config.oidcMode === 'oidc' ? 'Keycloak / OpenID Connect' : 'Local Dev OIDC',
    issuerUrl: config.oidcPublicIssuerUrl,
    loginUrl: '/api/auth/login',
  });
});

authRouter.get('/login', (req, res) => {
  const state = crypto.randomBytes(16).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

  if (config.oidcMode === 'dev-oidc') {
    res.redirect(`${config.frontendUrl}/login?mode=dev-oidc`);
    return;
  }

  res.cookie(
    PKCE_COOKIE,
    JSON.stringify({ state, codeVerifier }),
    {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.nodeEnv === 'production',
      maxAge: 10 * 60 * 1000,
      path: '/',
    },
  );

  const authUrl = new URL(`${config.oidcPublicIssuerUrl}/protocol/openid-connect/auth`);
  authUrl.searchParams.set('client_id', config.oidcClientId);
  authUrl.searchParams.set('redirect_uri', config.oidcRedirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid profile email');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  if (typeof req.query.kc_idp_hint === 'string') {
    authUrl.searchParams.set('kc_idp_hint', req.query.kc_idp_hint);
  }

  res.redirect(authUrl.toString());
});

authRouter.get('/callback', async (req, res) => {
  try {
    const code = typeof req.query.code === 'string' ? req.query.code : null;
    const state = typeof req.query.state === 'string' ? req.query.state : null;
    const txRaw = req.cookies?.[PKCE_COOKIE] as string | undefined;

    if (!code || !state || !txRaw) {
      res.redirect(`${config.frontendUrl}/login?error=invalid_oidc_callback`);
      return;
    }

    const tx = JSON.parse(txRaw) as { state: string; codeVerifier: string };
    if (tx.state !== state) {
      res.redirect(`${config.frontendUrl}/login?error=state_mismatch`);
      return;
    }

    const tokenRes = await fetch(`${config.oidcIssuerUrl}/protocol/openid-connect/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: config.oidcClientId,
        client_secret: config.oidcClientSecret,
        code,
        redirect_uri: config.oidcRedirectUri,
        code_verifier: tx.codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      res.redirect(`${config.frontendUrl}/login?error=token_exchange_failed`);
      return;
    }

    const tokenData = (await tokenRes.json()) as { id_token?: string; access_token?: string };
    if (!tokenData.id_token) {
      res.redirect(`${config.frontendUrl}/login?error=missing_id_token`);
      return;
    }

    const jwks = createRemoteJWKSet(
      new URL(`${config.oidcIssuerUrl}/protocol/openid-connect/certs`),
    );
    const verified = await jwtVerify(tokenData.id_token, jwks, {
      issuer: config.oidcPublicIssuerUrl,
      audience: config.oidcClientId,
    });

    const sub = verified.payload.sub ?? '';
    const email = (verified.payload.email as string | undefined)?.toLowerCase();
    const fullName =
      (verified.payload.name as string | undefined) ?? email?.split('@')[0] ?? 'SkillBridge User';

    if (!email) {
      res.redirect(`${config.frontendUrl}/login?error=email_claim_required`);
      return;
    }

    let userRow = await query<{ id: string }>(
      'SELECT id FROM users WHERE identity_provider_id = $1 OR email = $2 LIMIT 1',
      [sub, email],
    );

    let userId: string;
    if (userRow.rowCount && userRow.rowCount > 0) {
      userId = userRow.rows[0].id;
      await query(
        'UPDATE users SET identity_provider_id = COALESCE(identity_provider_id, $1), updated_at = NOW() WHERE id = $2',
        [sub, userId],
      );
    } else {
      const inserted = await query<{ id: string }>(
        `INSERT INTO users (email, full_name, identity_provider_id, status, onboarding_completed)
         VALUES ($1, $2, $3, 'active', FALSE)
         RETURNING id`,
        [email, fullName, sub],
      );
      userId = inserted.rows[0].id;

      const realmRoles =
        (verified.payload.realm_access as { roles?: string[] } | undefined)?.roles ?? [];
      const mappedRole = (['student', 'industry', 'academician', 'institution'] as UserRole[]).find(
        (r) => realmRoles.includes(r),
      );
      if (mappedRole) {
        const approvalStatus = mappedRole === 'student' ? 'approved' : 'pending';
        await query(
          `INSERT INTO user_roles (user_id, role, approval_status, approved_at)
           VALUES ($1, $2, $3, CASE WHEN $3 = 'approved' THEN NOW() ELSE NULL END)`,
          [userId, mappedRole, approvalStatus],
        );
      }
    }

    const authUser = await loadAuthUser(userId);
    if (!authUser) {
      res.redirect(`${config.frontendUrl}/login?error=user_load_failed`);
      return;
    }

    const sessionToken = await issueSessionToken(authUser.id, authUser.activeRole);
    res.clearCookie(PKCE_COOKIE, { path: '/' });
    setSessionCookie(res, sessionToken);

    await recordAuditLog({
      actorId: authUser.id,
      actorRole: authUser.activeRole,
      action: 'AUTH_OIDC_LOGIN',
      resourceType: 'session',
      resourceId: authUser.id,
      ipAddress: req.ip,
    });

    res.redirect(
      authUser.onboardingCompleted
        ? `${config.frontendUrl}/dashboard`
        : `${config.frontendUrl}/onboarding`,
    );
  } catch (err) {
    console.error('OIDC callback error:', err);
    res.redirect(`${config.frontendUrl}/login?error=oidc_callback_exception`);
  }
});

const devLoginSchema = z.object({
  email: z.string().email(),
  role: z.enum(['student', 'industry', 'academician', 'institution']).optional(),
});

/**
 * Local/test sign-in endpoint when OIDC_MODE=dev-oidc or NODE_ENV=test.
 */
authRouter.post('/dev-login', async (req, res) => {
  if (config.oidcMode !== 'dev-oidc' && config.nodeEnv !== 'test') {
    res.status(403).json({ error: 'Dev login is disabled when OIDC_MODE=oidc' });
    return;
  }

  const parsed = devLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const found = await query<{ id: string }>('SELECT id FROM users WHERE email = $1 LIMIT 1', [
    parsed.data.email.toLowerCase(),
  ]);
  if (!found.rowCount) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const authUser = await loadAuthUser(found.rows[0].id, parsed.data.role);
  if (!authUser) {
    res.status(404).json({ error: 'User profile not found' });
    return;
  }

  if (authUser.status === 'suspended') {
    res.status(403).json({ error: 'Account is suspended' });
    return;
  }

  const token = await issueSessionToken(authUser.id, authUser.activeRole);
  setSessionCookie(res, token);

  await recordAuditLog({
    actorId: authUser.id,
    actorRole: authUser.activeRole,
    action: 'AUTH_DEV_LOGIN',
    resourceType: 'session',
    resourceId: authUser.id,
    ipAddress: req.ip,
  });

  res.json({ user: authUser, token });
});

const registerSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(2).max(120),
  role: z.enum(['student', 'industry', 'academician', 'institution']),
  organizationName: z.string().min(2).max(160).optional(),
  industry: z.string().max(120).optional(),
});

authRouter.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (existing.rowCount && existing.rowCount > 0) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }

  const isPrivileged = parsed.data.role !== 'student';
  const accountStatus = isPrivileged ? 'pending_verification' : 'active';
  const approvalStatus = isPrivileged ? 'pending' : 'approved';

  let orgId: string | null = null;
  if (parsed.data.organizationName) {
    const orgType = parsed.data.role === 'industry' ? 'company' : 'institution';
    const existingOrg = await query<{ id: string }>(
      'SELECT id FROM organizations WHERE LOWER(name) = LOWER($1) LIMIT 1',
      [parsed.data.organizationName],
    );
    if (existingOrg.rowCount && existingOrg.rowCount > 0) {
      orgId = existingOrg.rows[0].id;
    } else {
      const newOrg = await query<{ id: string }>(
        `INSERT INTO organizations (name, organization_type, industry)
         VALUES ($1, $2, $3) RETURNING id`,
        [parsed.data.organizationName, orgType, parsed.data.industry ?? null],
      );
      orgId = newOrg.rows[0].id;
    }
  } else {
    const defaultOrg = await query<{ id: string }>(
      `SELECT id FROM organizations WHERE organization_type = $1 ORDER BY created_at ASC LIMIT 1`,
      [parsed.data.role === 'industry' ? 'company' : 'institution'],
    );
    orgId = defaultOrg.rows[0]?.id ?? null;
  }

  const inserted = await query<{ id: string }>(
    `INSERT INTO users (email, full_name, identity_provider_id, status, onboarding_completed)
     VALUES ($1, $2, $3, $4, FALSE)
     RETURNING id`,
    [email, parsed.data.fullName, `local-${crypto.randomUUID()}`, accountStatus],
  );
  const userId = inserted.rows[0].id;

  await query(
    `INSERT INTO user_roles (user_id, role, organization_id, approval_status, approved_at)
     VALUES ($1, $2, $3, $4, CASE WHEN $4 = 'approved' THEN NOW() ELSE NULL END)`,
    [userId, parsed.data.role, orgId, approvalStatus],
  );

  if (parsed.data.role === 'student') {
    await query(
      `INSERT INTO student_profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [userId],
    );
    await query(
      `INSERT INTO portfolios (student_id, title, visibility) VALUES ($1, $2, 'applied_recruiters')
       ON CONFLICT (student_id) DO NOTHING`,
      [userId, `${parsed.data.fullName} — Portfolio`],
    );
  }

  const authUser = await loadAuthUser(userId, parsed.data.role);
  const token = await issueSessionToken(userId, parsed.data.role);
  setSessionCookie(res, token);

  await recordAuditLog({
    actorId: userId,
    actorRole: parsed.data.role,
    action: 'ACCOUNT_REGISTERED',
    resourceType: 'user',
    resourceId: userId,
    metadata: { role: parsed.data.role, approvalStatus },
    ipAddress: req.ip,
  });

  res.status(201).json({
    user: authUser,
    token,
    message: isPrivileged
      ? 'Account created and pending administrator verification before activation.'
      : 'Student account activated.',
  });
});

const onboardingSchema = z.object({
  education: z.string().max(160).optional(),
  department: z.string().max(120).optional(),
  program: z.string().max(120).optional(),
  graduationYear: z.number().int().min(2000).max(2040).optional(),
  careerGoals: z.string().max(500).optional(),
  headline: z.string().max(160).optional(),
});

authRouter.post('/onboarding', requireAuth, async (req, res) => {
  const parsed = onboardingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const user = req.authUser!;
  if (user.activeRole === 'student') {
    await query(
      `INSERT INTO student_profiles (user_id, education, department, program, graduation_year, career_goals, headline)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id) DO UPDATE SET
         education = COALESCE(EXCLUDED.education, student_profiles.education),
         department = COALESCE(EXCLUDED.department, student_profiles.department),
         program = COALESCE(EXCLUDED.program, student_profiles.program),
         graduation_year = COALESCE(EXCLUDED.graduation_year, student_profiles.graduation_year),
         career_goals = COALESCE(EXCLUDED.career_goals, student_profiles.career_goals),
         headline = COALESCE(EXCLUDED.headline, student_profiles.headline),
         updated_at = NOW()`,
      [
        user.id,
        parsed.data.education ?? null,
        parsed.data.department ?? null,
        parsed.data.program ?? null,
        parsed.data.graduationYear ?? null,
        parsed.data.careerGoals ?? null,
        parsed.data.headline ?? null,
      ],
    );
  }

  await query('UPDATE users SET onboarding_completed = TRUE, updated_at = NOW() WHERE id = $1', [
    user.id,
  ]);
  const updated = await loadAuthUser(user.id, user.activeRole);
  res.json({ user: updated });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.authUser });
});

authRouter.post('/logout', async (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  if (req.authUser) {
    await recordAuditLog({
      actorId: req.authUser.id,
      actorRole: req.authUser.activeRole,
      action: 'AUTH_LOGOUT',
      resourceType: 'session',
      resourceId: req.authUser.id,
      ipAddress: req.ip,
    });
  }
  res.json({ ok: true });
});
