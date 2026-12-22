import { Injectable, Logger } from '@nestjs/common';

/**
 * Sends transactional email through Brevo's HTTP API (free plan: ~300/day,
 * sender can be a plain Gmail address verified in Brevo — no domain needed).
 *
 * Env:
 *   BREVO_API_KEY     – Brevo API key (Settings → SMTP & API → API keys)
 *   MAIL_FROM_EMAIL   – sender address verified in Brevo (Senders)
 *   MAIL_FROM_NAME    – optional display name (default "Estate Manager")
 *
 * When BREVO_API_KEY or MAIL_FROM_EMAIL is missing, email is "not configured":
 * nothing is sent, links are logged, and signup skips verification so the
 * app keeps working.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  get configured(): boolean {
    return Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM_EMAIL);
  }

  appUrl(path: string): string {
    const base = (process.env.PUBLIC_APP_URL || 'http://localhost:5173').replace(
      /\/$/,
      '',
    );
    return `${base}${path}`;
  }

  async send(to: { email: string; name?: string }, subject: string, html: string) {
    if (!this.configured) {
      this.logger.warn(`Email not configured; skipped "${subject}" to ${to.email}`);
      return false;
    }

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY as string,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: {
          email: process.env.MAIL_FROM_EMAIL,
          name: process.env.MAIL_FROM_NAME || 'Estate Manager',
        },
        to: [to],
        subject,
        htmlContent: html,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      this.logger.error(`Brevo send failed (${res.status}): ${body}`);
      return false;
    }
    return true;
  }

  private layout(title: string, body: string, buttonText: string, link: string) {
    return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="100%" style="max-width:480px;background:#ffffff;border-radius:12px;padding:32px" cellpadding="0" cellspacing="0">
<tr><td style="font-size:18px;font-weight:bold;padding-bottom:16px">Estate Manager</td></tr>
<tr><td style="font-size:20px;font-weight:bold;padding-bottom:12px">${title}</td></tr>
<tr><td style="font-size:15px;line-height:1.5;padding-bottom:24px">${body}</td></tr>
<tr><td style="padding-bottom:24px"><a href="${link}" style="display:inline-block;background:#e8775a;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">${buttonText}</a></td></tr>
<tr><td style="font-size:12px;color:#71717a;line-height:1.5">If the button doesn't work, open this link:<br><a href="${link}" style="color:#71717a;word-break:break-all">${link}</a></td></tr>
</table></td></tr></table></body></html>`;
  }

  sendVerification(to: { email: string; name?: string }, token: string) {
    const link = this.appUrl(`/verify-email?token=${encodeURIComponent(token)}`);
    if (!this.configured) this.logger.log(`Verification link for ${to.email}: ${link}`);
    return this.send(
      to,
      'Confirm your email – Estate Manager',
      this.layout(
        'Confirm your email',
        `Hi ${escapeHtml(to.name || '')}, please confirm your email to activate your Estate Manager account. This link expires in 24 hours.`,
        'Confirm email',
        link,
      ),
    );
  }

  sendPasswordReset(to: { email: string; name?: string }, token: string) {
    const link = this.appUrl(`/reset-password?token=${encodeURIComponent(token)}`);
    if (!this.configured) this.logger.log(`Password reset link for ${to.email}: ${link}`);
    return this.send(
      to,
      'Reset your password – Estate Manager',
      this.layout(
        'Reset your password',
        `Hi ${escapeHtml(to.name || '')}, we got a request to reset your password. This link expires in 1 hour. If you didn't ask for this, you can ignore this email.`,
        'Reset password',
        link,
      ),
    );
  }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );
}
