import { Router } from 'express';
import { query } from '../db/pool.js';
import { requireActiveAccount, requireAuth } from '../middleware/auth.js';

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
