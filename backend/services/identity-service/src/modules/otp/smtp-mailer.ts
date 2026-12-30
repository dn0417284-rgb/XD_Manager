import { createTransport } from "nodemailer";

export function smtpTransport() {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) return null;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  return createTransport({
    host,
    port,
    secure: port === 465 || (port !== 587 && process.env.SMTP_SECURE === "true"),
    requireTLS: true,
    auth: user ? { user, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 15000,
  });
}
