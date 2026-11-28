import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireActiveAccount, requireAuth, requireRole } from '../middleware/auth.js';
import { recordAuditLog } from '../services/audit.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireActiveAccount, requireRole('institution'));

adminRouter.get('/users', async (_req, res) => {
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
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     LEFT JOIN organizations o ON o.id = ur.organization_id
     GROUP BY u.id
     ORDER BY u.created_at DESC`,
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

  const updated = await query(
    'UPDATE users SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING id, email, full_name, status',
    [parsed.data.status, req.params.id],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'User not found' });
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

  const updated = await query<{ user_id: string; role: string; approval_status: string }>(
    `UPDATE user_roles
     SET approval_status = $1, approved_by = $2, approved_at = NOW()
     WHERE id = $3
     RETURNING user_id, role, approval_status`,
    [parsed.data.approvalStatus, req.authUser!.id, req.params.id],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Role assignment not found' });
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

adminRouter.get('/audit-logs', async (_req, res) => {
  const rows = await query(
    `SELECT al.id, al.actor_id, u.email AS actor_email, al.actor_role,
            al.action, al.resource_type, al.resource_id, al.metadata_json, al.created_at
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.actor_id
     ORDER BY al.created_at DESC
     LIMIT 100`,
  );
  res.json({ auditLogs: rows.rows });
});
