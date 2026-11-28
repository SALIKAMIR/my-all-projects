import { env } from '../config/env.js';

export class EmailDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EmailDeliveryError';
  }
}

export type PasswordResetEmail = {
  to: string;
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
};

export function isEmailConfigured(): boolean {
  return env.emailProvider === 'resend';
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

function passwordResetContent(input: PasswordResetEmail) {
  const name = input.name.trim() || 'there';
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(input.resetUrl);
  const subject = 'Reset your ESSENZIAT password';
  const text = [
    `Hi ${name},`,
    '',
    'We received a request to reset the password for your ESSENZIAT account.',
    '',
    `Reset your password: ${input.resetUrl}`,
    '',
    `This link expires in ${input.expiresInMinutes} minutes and can be used once.`,
    'If you did not request a reset, you can ignore this email; your password will not change.',
    '',
    '— ESSENZIAT',
  ].join('\n');

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:32px 16px;background:#f2f0ec;color:#242220;font-family:Inter,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#fffdf9;border:1px solid #ded9d1;border-radius:16px;">
      <tr>
        <td style="padding:32px;">
          <p style="margin:0 0 20px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#8a8278;">ESSENZIAT</p>
          <h1 style="margin:0 0 16px;font-size:26px;line-height:1.2;font-weight:500;">Reset your password</h1>
          <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">Hi ${safeName},</p>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.6;">We received a request to reset the password for your ESSENZIAT account.</p>
          <p style="margin:0 0 24px;">
            <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#242220;color:#fffdf9;font-size:14px;font-weight:600;text-decoration:none;">Reset your password</a>
          </p>
          <p style="margin:0 0 24px;font-size:13px;line-height:1.6;color:#5f5952;">This link expires in ${input.expiresInMinutes} minutes and can be used once. If the button does not work, paste this URL into your browser:</p>
          <p style="margin:0 0 24px;font-size:12px;line-height:1.6;word-break:break-all;"><a href="${safeUrl}" style="color:#242220;">${safeUrl}</a></p>
          <p style="margin:0;font-size:13px;line-height:1.6;color:#5f5952;">If you did not request a reset, you can ignore this email; your password will not change.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

/**
 * Sends a password-reset email through Resend's HTTP API. No provider SDK is needed;
 * keeping the transport small makes the provider boundary easy to test and audit.
 */
export async function sendPasswordResetEmail(input: PasswordResetEmail): Promise<{ id: string | null }> {
  if (!isEmailConfigured()) {
    throw new EmailDeliveryError('Transactional email is not configured.');
  }

  const { subject, text, html } = passwordResetContent(input);
  let response: Response;
  try {
    response = await fetch(`${env.resendApiUrl}/emails`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.emailFrom,
        to: [input.to],
        subject,
        text,
        html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new EmailDeliveryError(`Resend request failed: ${(error as Error).message}`);
  }

  const raw = await response.text().catch(() => '');
  let payload: { id?: string; message?: string } = {};
  try {
    payload = raw ? (JSON.parse(raw) as { id?: string; message?: string }) : {};
  } catch {
    // Provider error pages are not JSON; keep only the status below.
  }

  if (!response.ok) {
    const detail = payload.message ? `: ${payload.message.slice(0, 200)}` : '';
    throw new EmailDeliveryError(`Resend returned ${response.status}${detail}`);
  }

  return { id: payload.id ?? null };
}
