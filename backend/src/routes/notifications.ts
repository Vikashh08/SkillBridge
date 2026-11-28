import { Router } from 'express';
import { query } from '../db/pool.js';
import { requireActiveAccount, requireAuth, requireRole } from '../middleware/auth.js';
import { createNotification } from '../services/notifications.js';

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth, requireActiveAccount);

notificationsRouter.get('/', async (req, res) => {
  const userId = req.authUser!.id;
  const [listRes, unreadRes] = await Promise.all([
    query(
      `SELECT id, category, title, message, link, is_read, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [userId],
    ),
    query<{ unread_count: number }>(
      'SELECT count(*)::int AS unread_count FROM notifications WHERE user_id = $1 AND is_read = FALSE',
      [userId],
    ),
  ]);

  res.json({
    notifications: listRes.rows,
    unreadCount: unreadRes.rows[0]?.unread_count ?? 0,
  });
});

notificationsRouter.patch('/:id/read', async (req, res) => {
  const updated = await query(
    `UPDATE notifications SET is_read = TRUE
     WHERE id = $1 AND user_id = $2
     RETURNING id, is_read`,
    [req.params.id, req.authUser!.id],
  );
  if (!updated.rowCount) {
    res.status(404).json({ error: 'Notification not found' });
    return;
  }
  res.json({ notification: updated.rows[0] });
});

notificationsRouter.post('/read-all', async (req, res) => {
  await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE', [
    req.authUser!.id,
  ]);
  res.json({ ok: true });
});

notificationsRouter.post('/sweep-deadlines', requireRole('institution'), async (_req, res) => {
  const upcomingJobs = await query<{ id: string; title: string; deadline: string }>(
    `SELECT id, title, deadline::text
     FROM jobs
     WHERE status = 'published' AND deadline IS NOT NULL
       AND deadline BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '35 days'`,
  );
  const activeStudents = await query<{ id: string }>(
    `SELECT u.id FROM users u
     JOIN user_roles ur ON ur.user_id = u.id
     WHERE ur.role = 'student' AND u.status = 'active'`,
  );

  let sent = 0;
  for (const job of upcomingJobs.rows) {
    for (const st of activeStudents.rows) {
      const existing = await query(
        `SELECT 1 FROM notifications WHERE user_id = $1 AND category = 'deadline' AND message LIKE $2 LIMIT 1`,
        [st.id, `%${job.title}%`],
      );
      if (!existing.rowCount) {
        await createNotification({
          userId: st.id,
          category: 'deadline',
          title: 'Upcoming Opportunity Deadline',
          message: `"${job.title}" closes on ${job.deadline}. Review your skill match before applying.`,
          link: `/student/skill-gap?jobId=${job.id}`,
        });
        sent += 1;
      }
    }
  }
  res.json({ alertsCreated: sent });
});
