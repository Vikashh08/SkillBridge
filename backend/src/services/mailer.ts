import { config } from '../config.js';

export interface OutboundEmail {
  to: string;
  subject: string;
  actionUrl: string;
  previewText: string;
}

/**
 * Transactional email dispatcher.
 * If EMAIL_WEBHOOK_URL is configured (e.g., Resend/SES bridge), posts there;
 * otherwise emits a redacted notification in non-production environments.
 */
export async function sendTransactionalEmail(mail: OutboundEmail): Promise<{ devPreviewUrl?: string }> {
  const webhook = process.env.EMAIL_WEBHOOK_URL;
  if (webhook) {
    await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mail),
    });
    return {};
  }

  if (config.nodeEnv !== 'production') {
    console.info(`[SkillBridge Dev Mailer] To=${mail.to} Subject="${mail.subject}"`);
    return { devPreviewUrl: mail.actionUrl };
  }
  return {};
}
