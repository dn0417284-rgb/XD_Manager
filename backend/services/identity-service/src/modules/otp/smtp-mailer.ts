import { Logger } from "@nestjs/common";
import { createTransport } from "nodemailer";

const logger = new Logger("OtpMailer");
type Message = { to: string; subject: string; text: string; html: string };

export function smtpTransport() {
  const from = process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim();
  const key = process.env.RESEND_API_KEY?.trim();
  if (!from) return null;
  // Prefer HTTPS when configured, avoiding blocked outbound SMTP ports.
  if (key) return {
    async sendMail(message: Message) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...message, from }),
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        logger.error(`Resend HTTP ${response.status}`);
        throw new Error("Resend rejected OTP");
      }
    },
  };
  const host = process.env.SMTP_HOST?.trim();
  if (!host) return null;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  return {
    async sendMail(message: Message) {
      for (const current of port === 465 ? [465, 587] : [port]) {
        try {
          const transport = createTransport({
            host, port: current,
            secure: current === 465 || (current !== 587 && process.env.SMTP_SECURE === "true"),
            requireTLS: true,
            auth: user ? { user, pass: process.env.SMTP_PASS } : undefined,
            connectionTimeout: 8000,
            greetingTimeout: 8000,
            socketTimeout: 10000,
          });
          await transport.sendMail({ ...message, from });
          return;
        } catch (error) {
          const { code, responseCode } = error as { code?: string; responseCode?: number };
          logger.warn(`SMTP port=${current} code=${code ?? "unknown"} status=${responseCode ?? "-"}`);
          if (current !== 465) throw error;
        }
      }
    },
  };
}
