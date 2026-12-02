import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import {
  issueSessionToken,
  loadAuthUser,
  REFRESH_COOKIE_NAME,
  requireAuth,
  SESSION_COOKIE_NAME,
} from '../middleware/auth.js';
import { recordAuditLog } from '../services/audit.js';
import { sendTransactionalEmail } from '../services/mailer.js';
import {
  generateRecoveryCodes,
  generateSecureToken,
  generateTotpSecret,
  hashPassword,
  hashToken,
  verifyPassword,
  verifyTotpCode,
} from '../services/security.js';
import type { UserRole } from '../types.js';

export const authRouter = Router();

const PKCE_COOKIE = 'sb_oidc_tx';

function setAuthCookies(res: Response, sessionToken: string, refreshToken?: string) {
  res.cookie(SESSION_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.nodeEnv === 'production',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/',
  });
  if (refreshToken) {
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.nodeEnv === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });
  }
}

async function createUserSession(
  userId: string,
  activeRole: UserRole,
  userAgent: string | undefined,
  ipAddress: string | undefined,
): Promise<{ sessionId: string; sessionToken: string; refreshToken: string }> {
  const refresh = generateSecureToken();
  const sessRes = await query<{ id: string }>(
    `INSERT INTO user_sessions (user_id, refresh_token_hash, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, NOW() + INTERVAL '7 days')
     RETURNING id`,
    [userId, refresh.hash, userAgent ?? 'Unknown client', ipAddress ?? null],
  );
  const sessionId = sessRes.rows[0].id;
  const sessionToken = await issueSessionToken(userId, activeRole, sessionId);
  return { sessionId, sessionToken, refreshToken: refresh.raw };
}

authRouter.get('/config', (_req, res) => {
  res.json({
    oidcMode: config.oidcMode,
    providerName: config.oidcMode === 'oidc' ? 'Keycloak / OpenID Connect' : 'Local Dev OIDC',
    issuerUrl: config.oidcPublicIssuerUrl,
    loginUrl: '/api/auth/login',
    googleLoginUrl: '/api/auth/login?kc_idp_hint=google',
    supportsPasswordAuth: true,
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

    const userRow = await query<{ id: string }>(
      'SELECT id FROM users WHERE identity_provider_id = $1 OR email = $2 LIMIT 1',
      [sub, email],
    );

    let userId: string;
    if (userRow.rowCount && userRow.rowCount > 0) {
      userId = userRow.rows[0].id;
      await query(
        `UPDATE users
         SET identity_provider_id = COALESCE(identity_provider_id, $1),
             email_verified_at = COALESCE(email_verified_at, NOW()),
             updated_at = NOW()
         WHERE id = $2`,
        [sub, userId],
      );
    } else {
      const inserted = await query<{ id: string }>(
        `INSERT INTO users (email, full_name, identity_provider_id, email_verified_at, status, onboarding_completed)
         VALUES ($1, $2, $3, NOW(), 'active', FALSE)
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

    const { sessionToken, refreshToken } = await createUserSession(
      authUser.id,
      authUser.activeRole,
      req.headers['user-agent'],
      req.ip,
    );
    res.clearCookie(PKCE_COOKIE, { path: '/' });
    setAuthCookies(res, sessionToken, refreshToken);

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

const registerSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(2).max(120),
  password: z.string().min(8).max(128).optional(),
  phone: z.string().max(30).optional(),
  role: z.enum(['student', 'industry', 'academician', 'institution']),
  organizationName: z.string().min(2).max(160).optional(),
  website: z.string().url().optional().or(z.literal('')),
  industry: z.string().max(120).optional(),
  // Role-specific metadata
  education: z.string().max(160).optional(),
  department: z.string().max(120).optional(),
  program: z.string().max(120).optional(),
  graduationYear: z.number().int().min(2000).max(2040).optional(),
  semester: z.string().max(40).optional(),
  companySize: z.string().max(60).optional(),
  contactPerson: z.string().max(120).optional(),
  designation: z.string().max(120).optional(),
  specialization: z.string().max(160).optional(),
  institutionType: z.string().max(80).optional(),
  address: z.string().max(300).optional(),
});

authRouter.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const email = d.email.toLowerCase();
  const existing = await query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (existing.rowCount && existing.rowCount > 0) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }

  const isPrivileged = d.role !== 'student';
  const accountStatus = isPrivileged ? 'pending_verification' : 'active';
  const approvalStatus = isPrivileged ? 'pending' : 'approved';
  const passwordHash = d.password ? await hashPassword(d.password) : null;

  let orgId: string | null = null;
  if (d.organizationName) {
    const orgType = d.role === 'industry' ? 'company' : 'institution';
    const existingOrg = await query<{ id: string }>(
      'SELECT id FROM organizations WHERE LOWER(name) = LOWER($1) LIMIT 1',
      [d.organizationName],
    );
    if (existingOrg.rowCount && existingOrg.rowCount > 0) {
      orgId = existingOrg.rows[0].id;
    } else {
      const domain = email.includes('@') ? email.split('@')[1] : null;
      const newOrg = await query<{ id: string }>(
        `INSERT INTO organizations (name, organization_type, industry, website, domain)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [d.organizationName, orgType, d.industry ?? null, d.website || null, domain],
      );
      orgId = newOrg.rows[0].id;
    }
  } else {
    const defaultOrg = await query<{ id: string }>(
      `SELECT id FROM organizations WHERE organization_type = $1 ORDER BY created_at ASC LIMIT 1`,
      [d.role === 'industry' ? 'company' : 'institution'],
    );
    orgId = defaultOrg.rows[0]?.id ?? null;
  }

  const roleMetadata = {
    semester: d.semester ?? null,
    companySize: d.companySize ?? null,
    contactPerson: d.contactPerson ?? null,
    designation: d.designation ?? null,
    specialization: d.specialization ?? null,
    institutionType: d.institutionType ?? null,
    address: d.address ?? null,
  };

  const inserted = await query<{ id: string }>(
    `INSERT INTO users (email, full_name, identity_provider_id, password_hash, phone, role_metadata, status, onboarding_completed)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, FALSE)
     RETURNING id`,
    [
      email,
      d.fullName,
      `local-${crypto.randomUUID()}`,
      passwordHash,
      d.phone ?? null,
      JSON.stringify(roleMetadata),
      accountStatus,
    ],
  );
  const userId = inserted.rows[0].id;

  await query(
    `INSERT INTO user_roles (user_id, role, organization_id, approval_status, approved_at)
     VALUES ($1, $2, $3, $4, CASE WHEN $4 = 'approved' THEN NOW() ELSE NULL END)`,
    [userId, d.role, orgId, approvalStatus],
  );

  if (d.role === 'student') {
    await query(
      `INSERT INTO student_profiles (user_id, education, department, program, graduation_year)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (user_id) DO NOTHING`,
      [userId, d.education ?? null, d.department ?? null, d.program ?? d.specialization ?? null, d.graduationYear ?? null],
    );
    await query(
      `INSERT INTO portfolios (student_id, title, visibility) VALUES ($1, $2, 'applied_recruiters')
       ON CONFLICT (student_id) DO NOTHING`,
      [userId, `${d.fullName} — Portfolio`],
    );
  }

  const verifyToken = generateSecureToken();
  await query(
    `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '24 hours')`,
    [userId, verifyToken.hash],
  );
  const mailResult = await sendTransactionalEmail({
    to: email,
    subject: 'Verify your SkillBridge email address',
    actionUrl: `${config.frontendUrl}/verify-email?token=${verifyToken.raw}`,
    previewText: `Welcome to SkillBridge, ${d.fullName}. Confirm your email to activate full access.`,
  });

  const { sessionToken, refreshToken } = await createUserSession(
    userId,
    d.role,
    req.headers['user-agent'],
    req.ip,
  );
  const authUser = await loadAuthUser(userId, d.role);
  setAuthCookies(res, sessionToken, refreshToken);

  await recordAuditLog({
    actorId: userId,
    actorRole: d.role,
    action: 'ACCOUNT_REGISTERED',
    resourceType: 'user',
    resourceId: userId,
    metadata: { role: d.role, approvalStatus },
    ipAddress: req.ip,
  });

  res.status(201).json({
    user: authUser,
    token: sessionToken,
    emailVerificationRequired: true,
    ...(mailResult.devPreviewUrl ? { devVerificationUrl: mailResult.devPreviewUrl } : {}),
    message: isPrivileged
      ? 'Account created. Please verify your email and wait for administrator role approval.'
      : 'Student account created. Please check your email verification link.',
  });
});

authRouter.post('/verify-email', async (req, res) => {
  const token = typeof req.body.token === 'string' ? req.body.token.trim() : '';
  if (!token) {
    res.status(400).json({ error: 'Verification token is required' });
    return;
  }

  const tokenHash = hashToken(token);
  const found = await query<{ id: string; user_id: string }>(
    `SELECT id, user_id FROM email_verification_tokens
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
     LIMIT 1`,
    [tokenHash],
  );
  if (!found.rowCount) {
    res.status(400).json({ error: 'Invalid or expired verification token' });
    return;
  }

  await query('UPDATE email_verification_tokens SET used_at = NOW() WHERE id = $1', [
    found.rows[0].id,
  ]);
  await query('UPDATE users SET email_verified_at = NOW(), updated_at = NOW() WHERE id = $1', [
    found.rows[0].user_id,
  ]);

  await recordAuditLog({
    actorId: found.rows[0].user_id,
    action: 'EMAIL_VERIFIED',
    resourceType: 'user',
    resourceId: found.rows[0].user_id,
    ipAddress: req.ip,
  });

  res.json({ ok: true, message: 'Email verified successfully.' });
});

authRouter.post('/resend-verification', requireAuth, async (req, res) => {
  const user = req.authUser!;
  const verifyToken = generateSecureToken();
  await query(
    `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '24 hours')`,
    [user.id, verifyToken.hash],
  );
  const mailResult = await sendTransactionalEmail({
    to: user.email,
    subject: 'Verify your SkillBridge email address',
    actionUrl: `${config.frontendUrl}/verify-email?token=${verifyToken.raw}`,
    previewText: 'Confirm your email address.',
  });
  res.json({
    ok: true,
    ...(mailResult.devPreviewUrl ? { devVerificationUrl: mailResult.devPreviewUrl } : {}),
  });
});

const passwordLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  mfaCode: z.string().optional(),
});

authRouter.post('/login', async (req, res) => {
  const parsed = passwordLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const userAgent = req.headers['user-agent'] ?? 'Unknown';

  // Suspicious login / brute-force check: 5 failed attempts in 15 minutes
  const recentFailures = await query<{ cnt: number }>(
    `SELECT count(*)::int AS cnt FROM login_attempts
     WHERE LOWER(email) = $1 AND success = FALSE AND created_at > NOW() - INTERVAL '15 minutes'`,
    [email],
  );
  if ((recentFailures.rows[0]?.cnt ?? 0) >= 5) {
    res.status(429).json({
      error: 'Too many failed login attempts. Please wait 15 minutes or reset your password.',
    });
    return;
  }

  const userRes = await query<{
    id: string;
    password_hash: string | null;
    status: string;
    email_verified_at: string | null;
  }>('SELECT id, password_hash, status, email_verified_at FROM users WHERE email = $1 LIMIT 1', [
    email,
  ]);

  const recordAttempt = async (success: boolean, reason: string) => {
    await query(
      `INSERT INTO login_attempts (email, ip_address, user_agent, success, reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [email, req.ip ?? null, userAgent, success, reason],
    );
  };

  if (!userRes.rowCount || !userRes.rows[0].password_hash) {
    await recordAttempt(false, 'invalid_credentials');
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const validPw = await verifyPassword(parsed.data.password, userRes.rows[0].password_hash);
  if (!validPw) {
    await recordAttempt(false, 'invalid_password');
    await recordAuditLog({
      actorId: userRes.rows[0].id,
      action: 'AUTH_LOGIN_FAILED',
      resourceType: 'session',
      resourceId: userRes.rows[0].id,
      ipAddress: req.ip,
    });
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const userId = userRes.rows[0].id;
  if (userRes.rows[0].status === 'suspended') {
    await recordAttempt(false, 'account_suspended');
    res.status(403).json({ error: 'Account is suspended. Contact your institution administrator.' });
    return;
  }
  if (!userRes.rows[0].email_verified_at) {
    await recordAttempt(false, 'email_not_verified');
    res.status(403).json({
      error: 'Please verify your email address before signing in.',
      code: 'EMAIL_NOT_VERIFIED',
    });
    return;
  }

  // Optional TOTP MFA check
  const mfaRes = await query<{
    enabled: boolean;
    totp_secret: string | null;
    recovery_code_hashes: string[];
  }>('SELECT enabled, totp_secret, recovery_code_hashes FROM mfa_settings WHERE user_id = $1', [
    userId,
  ]);
  if (mfaRes.rowCount && mfaRes.rows[0].enabled && mfaRes.rows[0].totp_secret) {
    const code = parsed.data.mfaCode?.trim();
    if (!code) {
      res.status(200).json({ mfaRequired: true, message: 'Enter your 6-digit authenticator code.' });
      return;
    }
    const totpOk = verifyTotpCode(mfaRes.rows[0].totp_secret, code);
    const codeHash = hashToken(code.toUpperCase());
    const recoveryOk = mfaRes.rows[0].recovery_code_hashes.includes(codeHash);
    if (!totpOk && !recoveryOk) {
      await recordAttempt(false, 'invalid_mfa');
      res.status(401).json({ error: 'Invalid MFA or recovery code' });
      return;
    }
    if (recoveryOk) {
      await query(
        `UPDATE mfa_settings
         SET recovery_code_hashes = array_remove(recovery_code_hashes, $1), updated_at = NOW()
         WHERE user_id = $2`,
        [codeHash, userId],
      );
    }
  }

  const authUser = await loadAuthUser(userId);
  if (!authUser) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  const { sessionId, sessionToken, refreshToken } = await createUserSession(
    authUser.id,
    authUser.activeRole,
    userAgent,
    req.ip,
  );
  await recordAttempt(true, 'password_login');
  setAuthCookies(res, sessionToken, refreshToken);

  await recordAuditLog({
    actorId: authUser.id,
    actorRole: authUser.activeRole,
    action: 'AUTH_PASSWORD_LOGIN',
    resourceType: 'session',
    resourceId: sessionId,
    ipAddress: req.ip,
  });

  res.json({
    user: { ...authUser, sessionId },
    token: sessionToken,
    emailVerified: Boolean(userRes.rows[0].email_verified_at),
  });
});

authRouter.post('/refresh', async (req, res) => {
  const refreshRaw = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (!refreshRaw) {
    res.status(401).json({ error: 'Refresh token missing' });
    return;
  }

  const refreshHash = hashToken(refreshRaw);
  const sessRes = await query<{ id: string; user_id: string }>(
    `SELECT id, user_id FROM user_sessions
     WHERE refresh_token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()
     LIMIT 1`,
    [refreshHash],
  );
  if (!sessRes.rowCount) {
    res.status(401).json({ error: 'Invalid or expired refresh session' });
    return;
  }

  const authUser = await loadAuthUser(sessRes.rows[0].user_id);
  if (!authUser || authUser.status === 'suspended') {
    res.status(403).json({ error: 'Account unavailable' });
    return;
  }

  const nextRefresh = generateSecureToken();
  await query(
    `UPDATE user_sessions SET refresh_token_hash = $1, last_seen_at = NOW() WHERE id = $2`,
    [nextRefresh.hash, sessRes.rows[0].id],
  );
  const sessionToken = await issueSessionToken(
    authUser.id,
    authUser.activeRole,
    sessRes.rows[0].id,
  );
  setAuthCookies(res, sessionToken, nextRefresh.raw);
  res.json({ user: authUser, token: sessionToken });
});

authRouter.post('/forgot-password', async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email) {
    res.status(400).json({ error: 'Email is required' });
    return;
  }

  const userRes = await query<{ id: string }>('SELECT id FROM users WHERE email = $1 LIMIT 1', [
    email,
  ]);
  let devResetUrl: string | undefined;

  if (userRes.rowCount && userRes.rowCount > 0) {
    const resetToken = generateSecureToken();
    await query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '1 hour')`,
      [userRes.rows[0].id, resetToken.hash],
    );
    const mailResult = await sendTransactionalEmail({
      to: email,
      subject: 'Reset your SkillBridge password',
      actionUrl: `${config.frontendUrl}/reset-password?token=${resetToken.raw}`,
      previewText: 'Use this link within 1 hour to reset your SkillBridge password.',
    });
    devResetUrl = mailResult.devPreviewUrl;
  }

  res.json({
    ok: true,
    message: 'If an account matches that email, a password reset link has been sent.',
    ...(devResetUrl ? { devResetUrl } : {}),
  });
});

const resetPasswordSchema = z.object({
  token: z.string().min(16),
  newPassword: z.string().min(8).max(128),
});

authRouter.post('/reset-password', async (req, res) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid token and password (min 8 chars) are required' });
    return;
  }

  const tokenHash = hashToken(parsed.data.token);
  const found = await query<{ id: string; user_id: string }>(
    `SELECT id, user_id FROM password_reset_tokens
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
     LIMIT 1`,
    [tokenHash],
  );
  if (!found.rowCount) {
    res.status(400).json({ error: 'Invalid or expired password reset token' });
    return;
  }

  const newHash = await hashPassword(parsed.data.newPassword);
  await query('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1', [found.rows[0].id]);
  await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
    newHash,
    found.rows[0].user_id,
  ]);
  // Revoke all existing sessions on password reset
  await query('UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [
    found.rows[0].user_id,
  ]);

  await recordAuditLog({
    actorId: found.rows[0].user_id,
    action: 'PASSWORD_RESET',
    resourceType: 'user',
    resourceId: found.rows[0].user_id,
    ipAddress: req.ip,
  });

  res.json({ ok: true, message: 'Password updated. All previous sessions have been revoked.' });
});

authRouter.get('/sessions', requireAuth, async (req, res) => {
  const rows = await query(
    `SELECT id, user_agent, ip_address, last_seen_at, revoked_at, expires_at, created_at
     FROM user_sessions
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 20`,
    [req.authUser!.id],
  );
  res.json({
    currentSessionId: req.authUser!.sessionId ?? null,
    sessions: rows.rows,
  });
});

authRouter.delete('/sessions/:id', requireAuth, async (req, res) => {
  const updated = await query(
    `UPDATE user_sessions SET revoked_at = NOW()
     WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
     RETURNING id`,
    [req.params.id, req.authUser!.id],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Active session not found' });
    return;
  }
  await recordAuditLog({
    actorId: req.authUser!.id,
    actorRole: req.authUser!.activeRole,
    action: 'SESSION_REVOKED',
    resourceType: 'session',
    resourceId: String(req.params.id),
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

authRouter.get('/login-history', requireAuth, async (req, res) => {
  const rows = await query(
    `SELECT id, ip_address, user_agent, success, reason, created_at
     FROM login_attempts
     WHERE LOWER(email) = LOWER($1)
     ORDER BY created_at DESC
     LIMIT 25`,
    [req.authUser!.email],
  );
  res.json({ attempts: rows.rows });
});

authRouter.post('/mfa/setup', requireAuth, async (req, res) => {
  const user = req.authUser!;
  const secret = generateTotpSecret();
  const recovery = generateRecoveryCodes(6);

  await query(
    `INSERT INTO mfa_settings (user_id, enabled, totp_secret, recovery_code_hashes, updated_at)
     VALUES ($1, FALSE, $2, $3, NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       totp_secret = EXCLUDED.totp_secret,
       recovery_code_hashes = EXCLUDED.recovery_code_hashes,
       updated_at = NOW()`,
    [user.id, secret, recovery.map((r) => r.hash)],
  );

  const otpauthUri = `otpauth://totp/SkillBridge:${encodeURIComponent(user.email)}?secret=${secret}&issuer=SkillBridge`;
  res.json({
    secret,
    otpauthUri,
    recoveryCodes: recovery.map((r) => r.raw),
  });
});

authRouter.post('/mfa/enable', requireAuth, async (req, res) => {
  const code = typeof req.body.code === 'string' ? req.body.code.trim() : '';
  const mfaRes = await query<{ totp_secret: string | null }>(
    'SELECT totp_secret FROM mfa_settings WHERE user_id = $1',
    [req.authUser!.id],
  );
  if (!mfaRes.rowCount || !mfaRes.rows[0].totp_secret) {
    res.status(400).json({ error: 'Run MFA setup first' });
    return;
  }
  if (!verifyTotpCode(mfaRes.rows[0].totp_secret, code)) {
    res.status(400).json({ error: 'Invalid 6-digit authenticator code' });
    return;
  }
  await query('UPDATE mfa_settings SET enabled = TRUE, updated_at = NOW() WHERE user_id = $1', [
    req.authUser!.id,
  ]);
  await recordAuditLog({
    actorId: req.authUser!.id,
    actorRole: req.authUser!.activeRole,
    action: 'MFA_ENABLED',
    resourceType: 'user',
    resourceId: req.authUser!.id,
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

authRouter.post('/mfa/disable', requireAuth, async (req, res) => {
  await query('UPDATE mfa_settings SET enabled = FALSE, updated_at = NOW() WHERE user_id = $1', [
    req.authUser!.id,
  ]);
  await recordAuditLog({
    actorId: req.authUser!.id,
    actorRole: req.authUser!.activeRole,
    action: 'MFA_DISABLED',
    resourceType: 'user',
    resourceId: req.authUser!.id,
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

const devLoginSchema = z.object({
  email: z.string().email(),
  role: z.enum(['student', 'industry', 'academician', 'institution']).optional(),
});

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

  const { sessionToken, refreshToken } = await createUserSession(
    authUser.id,
    authUser.activeRole,
    req.headers['user-agent'],
    req.ip,
  );
  setAuthCookies(res, sessionToken, refreshToken);

  await recordAuditLog({
    actorId: authUser.id,
    actorRole: authUser.activeRole,
    action: 'AUTH_DEV_LOGIN',
    resourceType: 'session',
    resourceId: authUser.id,
    ipAddress: req.ip,
  });

  res.json({ user: authUser, token: sessionToken });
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
  const updated = await loadAuthUser(user.id, user.activeRole, user.sessionId);
  res.json({ user: updated });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.authUser });
});

authRouter.post('/logout', async (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/' });
  const refreshRaw = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (refreshRaw) {
    await query('UPDATE user_sessions SET revoked_at = NOW() WHERE refresh_token_hash = $1', [
      hashToken(refreshRaw),
    ]);
  }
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
