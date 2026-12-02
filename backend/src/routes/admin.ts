import fs from 'node:fs/promises';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { requireActiveAccount, requireAuth, requireRole } from '../middleware/auth.js';
import { recordAuditLog } from '../services/audit.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireActiveAccount, requireRole('institution'));

adminRouter.get('/users', async (req, res) => {
  const orgId = req.authUser!.organizationId;
  const rows = await query(
    `SELECT u.id, u.email, u.full_name, u.status, u.onboarding_completed, u.created_at,
            json_agg(
              json_build_object(
                'roleAssignmentId', ur.id,
                'role', ur.role,
                'approvalStatus', ur.approval_status,
                'organizationName', o.name
              )
            ) AS roles
     FROM users u
     JOIN user_roles ur ON ur.user_id = u.id
     LEFT JOIN organizations o ON o.id = ur.organization_id
     WHERE ($1::uuid IS NULL OR ur.organization_id = $1)
     GROUP BY u.id
     ORDER BY u.created_at DESC`,
    [orgId],
  );
  res.json({ users: rows.rows });
});

const statusSchema = z.object({
  status: z.enum(['active', 'suspended', 'pending_verification']),
});

adminRouter.patch('/users/:id/status', async (req, res) => {
  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const orgId = req.authUser!.organizationId;
  const updated = await query(
    `UPDATE users u
     SET status = $1, updated_at = NOW()
     FROM user_roles ur
     WHERE u.id = $2 AND ur.user_id = u.id AND ($3::uuid IS NULL OR ur.organization_id = $3)
     RETURNING u.id, u.email, u.full_name, u.status`,
    [parsed.data.status, req.params.id, orgId],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'User not found in your institution' });
    return;
  }

  await recordAuditLog({
    actorId: req.authUser!.id,
    actorRole: 'institution',
    action: 'USER_STATUS_UPDATED',
    resourceType: 'user',
    resourceId: String(req.params.id),
    metadata: { status: parsed.data.status },
    ipAddress: req.ip,
  });

  res.json({ user: updated.rows[0] });
});

const roleApprovalSchema = z.object({
  approvalStatus: z.enum(['approved', 'rejected']),
});

adminRouter.patch('/roles/:id/approval', async (req, res) => {
  const parsed = roleApprovalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const orgId = req.authUser!.organizationId;
  const updated = await query<{ user_id: string; role: string; approval_status: string }>(
    `UPDATE user_roles
     SET approval_status = $1, approved_by = $2, approved_at = NOW()
     WHERE id = $3 AND ($4::uuid IS NULL OR organization_id = $4)
     RETURNING user_id, role, approval_status`,
    [parsed.data.approvalStatus, req.authUser!.id, req.params.id, orgId],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Role assignment not found in your institution' });
    return;
  }

  if (parsed.data.approvalStatus === 'approved') {
    await query(`UPDATE users SET status = 'active', updated_at = NOW() WHERE id = $1`, [
      updated.rows[0].user_id,
    ]);
  }

  await recordAuditLog({
    actorId: req.authUser!.id,
    actorRole: 'institution',
    action: 'ROLE_APPROVAL_UPDATED',
    resourceType: 'user_role',
    resourceId: String(req.params.id),
    metadata: updated.rows[0],
    ipAddress: req.ip,
  });

  res.json({ roleAssignment: updated.rows[0] });
});

adminRouter.get('/audit-logs', async (req, res) => {
  const orgId = req.authUser!.organizationId;
  const rows = await query(
    `SELECT DISTINCT al.id, al.actor_id, u.email AS actor_email, al.actor_role,
            al.action, al.resource_type, al.resource_id, al.metadata_json, al.created_at
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.actor_id
     LEFT JOIN user_roles ur ON ur.user_id = al.actor_id
     WHERE ($1::uuid IS NULL OR ur.organization_id = $1 OR al.actor_id = $2)
     ORDER BY al.created_at DESC
     LIMIT 100`,
    [orgId, req.authUser!.id],
  );
  res.json({ auditLogs: rows.rows });
});

adminRouter.get('/system-health', async (_req, res) => {
  const dbStart = Date.now();
  let dbStatus = 'healthy';
  try {
    await query('SELECT 1');
  } catch {
    dbStatus = 'degraded';
  }
  const dbLatencyMs = Date.now() - dbStart;

  let aiHealth: { status: string; model_version?: string } = { status: 'unreachable' };
  try {
    const aiRes = await fetch(`${config.aiServiceUrl}/health`, { signal: AbortSignal.timeout(2500) });
    if (aiRes.ok) {
      aiHealth = (await aiRes.json()) as { status: string; model_version?: string };
    }
  } catch {
    aiHealth = { status: 'unreachable' };
  }

  let storageWritable = true;
  try {
    await fs.mkdir(config.uploadDir, { recursive: true });
    await fs.access(config.uploadDir);
  } catch {
    storageWritable = false;
  }

  const [pendingRolesRes, pendingDocsRes, auditCountRes] = await Promise.all([
    query<{ cnt: number }>("SELECT count(*)::int AS cnt FROM user_roles WHERE approval_status = 'pending'"),
    query<{ cnt: number }>("SELECT count(*)::int AS cnt FROM documents WHERE verification_status = 'pending'"),
    query<{ cnt: number }>('SELECT count(*)::int AS cnt FROM audit_logs'),
  ]);

  res.json({
    database: { status: dbStatus, latencyMs: dbLatencyMs },
    aiService: aiHealth,
    storage: { writable: storageWritable, path: config.uploadDir },
    governance: {
      pendingRoleApprovals: pendingRolesRes.rows[0]?.cnt ?? 0,
      pendingDocumentVerifications: pendingDocsRes.rows[0]?.cnt ?? 0,
      totalAuditEvents: auditCountRes.rows[0]?.cnt ?? 0,
    },
  });
});
