export interface EmailEnvConfig {
  BREVO_API_KEY?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  ADMIN_NOTIFICATION_EMAIL?: string;
}

export interface RegistrationEmailInput {
  userName: string;
  userEmail: string;
  userId: string;
  registeredAt: string;
  siteOrigin: string;
  siteName?: string;
  contactEmail?: string;
}

export interface EmailSendResult {
  configured: boolean;
  provider?: 'brevo' | 'resend';
  adminSent: boolean;
  userSent: boolean;
  errors: string[];
}

export interface TestEmailResult {
  ok: boolean;
  configured: boolean;
  provider?: 'brevo' | 'resend';
  sentTo?: string;
  from?: string;
  error?: string;
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanEnvValue(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeOrigin(raw: string): string {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // ignore malformed URL
  }
  return 'https://kegafilms.net';
}

function formatReadableDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toUTCString();
}

function parseFromHeader(rawFrom: string, fallbackName: string): { name: string; email: string } | null {
  const clean = cleanEnvValue(rawFrom);
  if (!clean) return null;
  const angleMatch = /^([^<]+)<([^>]+)>$/.exec(clean);
  if (angleMatch) {
    const name = angleMatch[1].trim() || fallbackName;
    const email = angleMatch[2].trim().toLowerCase();
    return SIMPLE_EMAIL_RE.test(email) ? { name, email } : null;
  }
  const lower = clean.toLowerCase();
  if (SIMPLE_EMAIL_RE.test(lower)) {
    return { name: fallbackName, email: lower };
  }
  return null;
}

function resolveAdminRecipient(env: EmailEnvConfig, fallbackContact?: string): string {
  const envAdminEmail = cleanEnvValue(env.ADMIN_NOTIFICATION_EMAIL).toLowerCase();
  if (SIMPLE_EMAIL_RE.test(envAdminEmail)) return envAdminEmail;
  const fallback = cleanEnvValue(fallbackContact).toLowerCase();
  if (SIMPLE_EMAIL_RE.test(fallback)) return fallback;
  return '';
}

function resolveProvider(env: EmailEnvConfig): { provider: 'brevo' | 'resend'; apiKey: string } | null {
  const brevoKey = cleanEnvValue(env.BREVO_API_KEY);
  if (brevoKey) return { provider: 'brevo', apiKey: brevoKey };
  const resendKey = cleanEnvValue(env.RESEND_API_KEY);
  if (resendKey) return { provider: 'resend', apiKey: resendKey };
  return null;
}

function resolveSender(
  env: EmailEnvConfig,
  provider: 'brevo' | 'resend',
  brandName: string,
  fallbackContact?: string
): { name: string; email: string; formatted: string } {
  const parsed = parseFromHeader(env.EMAIL_FROM || '', brandName);
  if (parsed) {
    return { ...parsed, formatted: `${parsed.name} <${parsed.email}>` };
  }
  if (provider === 'brevo') {
    const adminEmail = resolveAdminRecipient(env, fallbackContact);
    if (adminEmail) {
      return { name: brandName, email: adminEmail, formatted: `${brandName} <${adminEmail}>` };
    }
  }
  return {
    name: brandName,
    email: 'onboarding@resend.dev',
    formatted: `${brandName} <onboarding@resend.dev>`,
  };
}

async function sendViaBrevo(params: {
  apiKey: string;
  senderName: string;
  senderEmail: string;
  toEmail: string;
  toName?: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const payload: Record<string, unknown> = {
      sender: { name: params.senderName, email: params.senderEmail },
      to: [
        params.toName
          ? { email: params.toEmail, name: params.toName }
          : { email: params.toEmail },
      ],
      subject: params.subject,
      htmlContent: params.html,
      textContent: params.text,
    };
    if (params.replyTo && SIMPLE_EMAIL_RE.test(params.replyTo)) {
      payload.replyTo = { email: params.replyTo };
    }

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': params.apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        ok: false,
        error: `Brevo ${res.status}: ${errText.slice(0, 260)}`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Brevo network error.',
    };
  }
}

async function sendViaResend(params: {
  apiKey: string;
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const payload: Record<string, unknown> = {
      from: params.from,
      to: [params.to],
      subject: params.subject,
      html: params.html,
      text: params.text,
    };
    if (params.replyTo && SIMPLE_EMAIL_RE.test(params.replyTo)) {
      payload.reply_to = params.replyTo;
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        ok: false,
        error: `Resend ${res.status}: ${errText.slice(0, 260)}`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Resend network error.',
    };
  }
}

async function dispatchEmail(params: {
  provider: 'brevo' | 'resend';
  apiKey: string;
  sender: { name: string; email: string; formatted: string };
  toEmail: string;
  toName?: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (params.provider === 'brevo') {
    return sendViaBrevo({
      apiKey: params.apiKey,
      senderName: params.sender.name,
      senderEmail: params.sender.email,
      toEmail: params.toEmail,
      toName: params.toName,
      replyTo: params.replyTo,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });
  }
  return sendViaResend({
    apiKey: params.apiKey,
    from: params.sender.formatted,
    to: params.toEmail,
    replyTo: params.replyTo,
    subject: params.subject,
    html: params.html,
    text: params.text,
  });
}

export function getEmailConfigStatus(env: EmailEnvConfig): {
  configured: boolean;
  provider?: 'brevo' | 'resend';
  hasFrom: boolean;
  hasAdminEmail: boolean;
} {
  const active = resolveProvider(env);
  return {
    configured: Boolean(active),
    provider: active?.provider,
    hasFrom: Boolean(cleanEnvValue(env.EMAIL_FROM)),
    hasAdminEmail: Boolean(cleanEnvValue(env.ADMIN_NOTIFICATION_EMAIL)),
  };
}

export async function sendTestEmail(
  env: EmailEnvConfig,
  opts: { siteName?: string; contactEmail?: string; siteOrigin: string }
): Promise<TestEmailResult> {
  const active = resolveProvider(env);
  if (!active) {
    return {
      ok: false,
      configured: false,
      error:
        'Neither BREVO_API_KEY nor RESEND_API_KEY is configured on the server. Add BREVO_API_KEY in Cloudflare Worker Settings -> Variables and Secrets (as a Secret) and redeploy.',
    };
  }
  const brandName = (opts.siteName || 'KEGAFILMS').trim() || 'KEGAFILMS';
  const sender = resolveSender(env, active.provider, brandName, opts.contactEmail);
  const to = resolveAdminRecipient(env, opts.contactEmail);
  if (!to) {
    return {
      ok: false,
      configured: true,
      provider: active.provider,
      from: sender.formatted,
      error: 'No valid ADMIN_NOTIFICATION_EMAIL or Contact Email found.',
    };
  }

  const origin = safeOrigin(opts.siteOrigin);
  const safeBrand = escapeHtml(brandName);
  const providerLabel = active.provider === 'brevo' ? 'Brevo' : 'Resend';

  const res = await dispatchEmail({
    provider: active.provider,
    apiKey: active.apiKey,
    sender,
    toEmail: to,
    subject: `${brandName} — Test Email Works (${providerLabel})`,
    html: `<div style="font-family:Arial,sans-serif;background:#0D131D;color:#E2E8F0;padding:24px;border-radius:12px;">
      <h2 style="margin:0 0 10px;color:#22C3E6;">${safeBrand} Email Test Successful</h2>
      <p style="margin:0;font-size:14px;line-height:1.6;">Your signup notification email setup via <strong>${providerLabel}</strong> on <strong>${safeBrand}</strong> is working properly.</p>
      <p style="margin:14px 0 0;font-size:12px;color:#94A3B8;">Sent from: ${escapeHtml(sender.formatted)}<br/>Site: ${escapeHtml(origin)}</p>
    </div>`,
    text: `${brandName} email test successful via ${providerLabel}! Site: ${origin}`,
  });

  return {
    ok: res.ok,
    configured: true,
    provider: active.provider,
    sentTo: to,
    from: sender.formatted,
    error: res.error,
  };
}

export async function sendRegistrationEmails(
  env: EmailEnvConfig,
  input: RegistrationEmailInput
): Promise<EmailSendResult> {
  const active = resolveProvider(env);
  if (!active) {
    return {
      configured: false,
      adminSent: false,
      userSent: false,
      errors: ['Neither BREVO_API_KEY nor RESEND_API_KEY is configured.'],
    };
  }

  const brandName = (input.siteName || 'KEGAFILMS').trim() || 'KEGAFILMS';
  const sender = resolveSender(env, active.provider, brandName, input.contactEmail);
  const adminTo = resolveAdminRecipient(env, input.contactEmail);
  const fallbackContact = cleanEnvValue(input.contactEmail).toLowerCase();

  const origin = safeOrigin(input.siteOrigin);
  const safeName = escapeHtml(input.userName);
  const safeEmail = escapeHtml(input.userEmail);
  const safeId = escapeHtml(input.userId);
  const safeBrand = escapeHtml(brandName);
  const safeOriginHtml = escapeHtml(origin);
  const formattedDate = formatReadableDate(input.registeredAt);
  const safeDate = escapeHtml(formattedDate);
  const replyTo = SIMPLE_EMAIL_RE.test(adminTo)
    ? adminTo
    : SIMPLE_EMAIL_RE.test(fallbackContact)
      ? fallbackContact
      : undefined;

  const userHtml = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#0D131D;font-family:Arial,Helvetica,sans-serif;color:#E2E8F0;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0D131D;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#141C2A;border:1px solid rgba(255,255,255,0.08);border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:24px 28px;border-bottom:1px solid rgba(255,255,255,0.08);">
                <span style="font-size:22px;font-weight:800;letter-spacing:-0.5px;color:#22C3E6;">KEGA</span><span style="font-size:22px;font-weight:800;letter-spacing:-0.5px;color:#F5C518;">FILMS</span>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px;font-size:22px;font-weight:800;color:#FFFFFF;">Welcome, ${safeName}!</h1>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#CBD5E1;">
                  Your account on <strong style="color:#FFFFFF;">${safeBrand}</strong> has been created successfully.
                </p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0D131D;border:1px solid rgba(255,255,255,0.08);border-radius:10px;margin:0 0 22px;">
                  <tr>
                    <td style="padding:14px 16px;font-size:13px;line-height:1.7;color:#CBD5E1;">
                      <div><strong style="color:#94A3B8;">Platform:</strong> ${safeBrand}</div>
                      <div><strong style="color:#94A3B8;">Name:</strong> ${safeName}</div>
                      <div><strong style="color:#94A3B8;">Email:</strong> ${safeEmail}</div>
                    </td>
                  </tr>
                </table>
                <a href="${safeOriginHtml}" style="display:inline-block;background-color:#22C3E6;color:#090E16;text-decoration:none;font-size:14px;font-weight:800;padding:12px 24px;border-radius:10px;">
                  Start Watching Now
                </a>
                <p style="margin:22px 0 0;font-size:12px;line-height:1.5;color:#64748B;">
                  If you did not create this account on ${safeBrand}, you can safely ignore this email.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;background-color:#090E16;font-size:11px;color:#64748B;">
                &copy; ${new Date().getUTCFullYear()} ${safeBrand}. All rights reserved.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const userText = [
    `Welcome to ${brandName}, ${input.userName}!`,
    '',
    `Your account on ${brandName} has been created successfully.`,
    `Name: ${input.userName}`,
    `Email: ${input.userEmail}`,
    '',
    `Start watching now: ${origin}`,
    '',
    `If you did not create this account, you can safely ignore this email.`,
  ].join('\n');

  const adminHtml = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#0D131D;font-family:Arial,Helvetica,sans-serif;color:#E2E8F0;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0D131D;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#141C2A;border:1px solid rgba(34,195,230,0.3);border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:20px 28px;border-bottom:1px solid rgba(255,255,255,0.08);">
                <span style="font-size:18px;font-weight:800;color:#22C3E6;">KEGA</span><span style="font-size:18px;font-weight:800;color:#F5C518;">FILMS</span>
                <span style="margin-left:10px;font-size:12px;font-weight:700;color:#22C55E;text-transform:uppercase;letter-spacing:0.6px;">New Signup</span>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 28px;">
                <h1 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#FFFFFF;">A new user just signed up!</h1>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0D131D;border:1px solid rgba(255,255,255,0.08);border-radius:10px;margin:0 0 18px;">
                  <tr>
                    <td style="padding:14px 16px;font-size:13px;line-height:1.8;color:#CBD5E1;">
                      <div><strong style="color:#94A3B8;">Name:</strong> ${safeName}</div>
                      <div><strong style="color:#94A3B8;">Email:</strong> ${safeEmail}</div>
                      <div><strong style="color:#94A3B8;">User ID:</strong> ${safeId}</div>
                      <div><strong style="color:#94A3B8;">Registered At:</strong> ${safeDate}</div>
                    </td>
                  </tr>
                </table>
                <a href="${safeOriginHtml}" style="display:inline-block;background-color:#22C3E6;color:#090E16;text-decoration:none;font-size:13px;font-weight:800;padding:10px 20px;border-radius:8px;">
                  Open ${safeBrand}
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const adminText = [
    `New user registered on ${brandName}!`,
    '',
    `Name: ${input.userName}`,
    `Email: ${input.userEmail}`,
    `User ID: ${input.userId}`,
    `Registered At: ${formattedDate}`,
    '',
    `Website: ${origin}`,
  ].join('\n');

  const errors: string[] = [];

  let adminSent = false;
  if (adminTo) {
    const adminRes = await dispatchEmail({
      provider: active.provider,
      apiKey: active.apiKey,
      sender,
      toEmail: adminTo,
      replyTo: input.userEmail,
      subject: `New User Registered on ${brandName}: ${input.userName}`,
      html: adminHtml,
      text: adminText,
    });
    adminSent = adminRes.ok;
    if (!adminRes.ok && adminRes.error) errors.push(`Admin email: ${adminRes.error}`);
  } else {
    errors.push('No valid ADMIN_NOTIFICATION_EMAIL or site contactEmail set.');
  }

  const userRes = await dispatchEmail({
    provider: active.provider,
    apiKey: active.apiKey,
    sender,
    toEmail: input.userEmail,
    toName: input.userName,
    replyTo,
    subject: `Welcome to ${brandName} — Your Account Is Ready`,
    html: userHtml,
    text: userText,
  });
  if (!userRes.ok && userRes.error) errors.push(`User email: ${userRes.error}`);

  return {
    configured: true,
    provider: active.provider,
    adminSent,
    userSent: userRes.ok,
    errors,
  };
}
