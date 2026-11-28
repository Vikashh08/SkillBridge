import { query } from '../db/pool.js';

export type NotificationCategory =
  | 'application'
  | 'deadline'
  | 'profile'
  | 'governance'
  | 'collaboration';

export async function createNotification(input: {
  userId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  link?: string | null;
}): Promise<void> {
  try {
    await query(
      `INSERT INTO notifications (user_id, category, title, message, link)
       VALUES ($1, $2, $3, $4, $5)`,
      [input.userId, input.category, input.title, input.message, input.link ?? null],
    );
  } catch (err) {
    console.error('Failed to create notification:', err);
  }
}
