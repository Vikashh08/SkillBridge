import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireActiveAccount, requireAuth, requireRole } from '../middleware/auth.js';
import { recordAuditLog } from '../services/audit.js';

export const integrationsRouter = Router();

integrationsRouter.use(requireAuth, requireActiveAccount);

integrationsRouter.get('/', async (req, res) => {
  const user = req.authUser!;
  const [platformsRes, syncedRes] = await Promise.all([
    query(
      `SELECT id, organization_id, provider_name, integration_type, endpoint_url, status, last_synced_at, created_at
       FROM learning_platform_integrations
       WHERE ($1::uuid IS NULL OR organization_id = $1)
       ORDER BY provider_name ASC`,
      [user.organizationId],
    ),
    user.activeRole === 'student'
      ? query(
          `SELECT ecs.id, ecs.external_course_title, ecs.completion_date, ecs.credential_code, ecs.verified,
                  lpi.provider_name, s.name AS mapped_skill_name, s.external_id
           FROM external_credential_syncs ecs
           JOIN learning_platform_integrations lpi ON lpi.id = ecs.integration_id
           LEFT JOIN skills s ON s.id = ecs.mapped_skill_id
           WHERE ecs.student_id = $1
           ORDER BY ecs.completion_date DESC`,
          [user.id],
        )
      : query(
          `SELECT ecs.id, u.full_name AS student_name, ecs.external_course_title, ecs.completion_date,
                  ecs.credential_code, ecs.verified, lpi.provider_name, s.name AS mapped_skill_name
           FROM external_credential_syncs ecs
           JOIN users u ON u.id = ecs.student_id
           JOIN learning_platform_integrations lpi ON lpi.id = ecs.integration_id
           LEFT JOIN skills s ON s.id = ecs.mapped_skill_id
           WHERE ($1::uuid IS NULL OR lpi.organization_id = $1)
           ORDER BY ecs.created_at DESC
           LIMIT 25`,
          [user.organizationId],
        ),
  ]);

  res.json({
    integrations: platformsRes.rows,
    syncedCredentials: syncedRes.rows,
  });
});

const createIntegrationSchema = z.object({
  providerName: z.string().min(2).max(120),
  integrationType: z.enum(['lti_1_3', 'rest_api', 'webhook']),
  endpointUrl: z.string().url().optional().or(z.literal('')),
});

integrationsRouter.post('/', requireRole('institution'), async (req, res) => {
  const parsed = createIntegrationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  const user = req.authUser!;
  if (!user.organizationId) {
    res.status(400).json({ error: 'Institution organization context required' });
    return;
  }

  const created = await query(
    `INSERT INTO learning_platform_integrations (organization_id, provider_name, integration_type, endpoint_url, status)
     VALUES ($1, $2, $3, $4, 'active')
     ON CONFLICT (organization_id, provider_name) DO UPDATE SET
       integration_type = EXCLUDED.integration_type,
       endpoint_url = EXCLUDED.endpoint_url,
       status = 'active'
     RETURNING *`,
    [user.organizationId, parsed.data.providerName, parsed.data.integrationType, parsed.data.endpointUrl || null],
  );

  await recordAuditLog({
    actorId: user.id,
    actorRole: 'institution',
    action: 'LEARNING_INTEGRATION_CONFIGURED',
    resourceType: 'integration',
    resourceId: created.rows[0].id,
    metadata: { providerName: parsed.data.providerName, type: parsed.data.integrationType },
    ipAddress: req.ip,
  });

  res.status(201).json({ integration: created.rows[0] });
});

integrationsRouter.post('/:id/sync', requireRole('institution', 'student'), async (req, res) => {
  const integRes = await query<{ id: string; provider_name: string }>(
    'SELECT id, provider_name FROM learning_platform_integrations WHERE id = $1',
    [req.params.id],
  );
  if (!integRes.rowCount) {
    res.status(404).json({ error: 'Integration not found' });
    return;
  }

  await query('UPDATE learning_platform_integrations SET last_synced_at = NOW() WHERE id = $1', [
    req.params.id,
  ]);

  if (req.authUser!.activeRole === 'student') {
    const skillRes = await query<{ id: string }>('SELECT id FROM skills ORDER BY name ASC LIMIT 1');
    const code = `SYNC-${Date.now().toString().slice(-6)}`;
    await query(
      `INSERT INTO external_credential_syncs (student_id, integration_id, external_course_title, mapped_skill_id, credential_code, verified)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       ON CONFLICT DO NOTHING`,
      [
        req.authUser!.id,
        req.params.id,
        `${integRes.rows[0].provider_name} — Verified Skill Module`,
        skillRes.rows[0]?.id ?? null,
        code,
      ],
    );
  }

  await recordAuditLog({
    actorId: req.authUser!.id,
    actorRole: req.authUser!.activeRole,
    action: 'LEARNING_INTEGRATION_SYNCED',
    resourceType: 'integration',
    resourceId: String(req.params.id),
    ipAddress: req.ip,
  });

  res.json({ ok: true, syncedAt: new Date().toISOString() });
});
