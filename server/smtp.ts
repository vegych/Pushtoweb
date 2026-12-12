import nodemailer from 'nodemailer';
import type { ForwardingSettings } from '../src/types/index.js';

export async function sendSmtpMessage(
  settings: ForwardingSettings,
  subject: string,
  html: string
): Promise<{ success: boolean; error?: string }> {
  if (!settings.smtpEnabled) return { success: false, error: 'SMTP disabled' };

  const host = (settings.smtpHost || '').trim();
  const to = (settings.smtpTo || '').trim();
  const from = (settings.smtpFrom || settings.smtpUsername || '').trim();

  if (!host) return { success: false, error: 'SMTP host is empty' };
  if (!to) return { success: false, error: 'SMTP recipient is empty' };
  if (!from) return { success: false, error: 'SMTP sender is empty' };

  try {
    const transporter = nodemailer.createTransport({
      host,
      port: settings.smtpPort || 465,
      secure: settings.smtpSecurity === 'ssl',
      requireTLS: settings.smtpSecurity === 'starttls',
      ignoreTLS: settings.smtpSecurity === 'none',
      auth: settings.smtpUsername
        ? { user: settings.smtpUsername, pass: settings.smtpPassword }
        : undefined,
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });

    await transporter.sendMail({
      from,
      to,
      subject,
      html,
    });

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'SMTP error',
    };
  }
}
