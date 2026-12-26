import { connect as netConnect, type Socket } from "node:net";
import { connect as tlsConnect } from "node:tls";

export interface SmtpSettings {
  host: string;
  port: number;
  secure: boolean;
  user: string | null;
  pass: string | null;
  from: string;
}

// Đọc cấu hình SMTP từ biến môi trường. Trả null khi chưa cấu hình SMTP_HOST
// để tầng OTP tự động chuyển sang chế độ demo (in mã ra log).
export function smtpSettings(): SmtpSettings | null {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) return null;
  const rawPort = Number(process.env.SMTP_PORT ?? 587);
  const port =
    Number.isInteger(rawPort) && rawPort > 0 && rawPort < 65536 ? rawPort : 587;
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = process.env.SMTP_USER?.trim() || null;
  return {
    host,
    port,
    secure,
    user,
    pass: process.env.SMTP_PASS ?? null,
    from:
      process.env.SMTP_FROM?.trim() ||
      user ||
      "no-reply@xd-manager.local",
  };
}

function statusOf(reply: string): number {
  return Number.parseInt(reply.slice(0, 3), 10);
}

function encodeSubject(subject: string): string {
  // eslint-disable-next-line no-control-regex
  return /^[\x20-\x7E]*$/.test(subject)
    ? subject
    : `=?UTF-8?B?${Buffer.from(subject, "utf8").toString("base64")}?=`;
}

function dotStuff(body: string): string {
  return body
    .replace(/\r?\n/g, "\r\n")
    .split("\r\n")
    .map((line) => (line.startsWith(".") ? `.${line}` : line))
    .join("\r\n");
}

async function openSocket(settings: SmtpSettings): Promise<Socket> {
  return new Promise<Socket>((resolve, reject) => {
    const onError = (error: Error) => reject(error);
    if (settings.secure) {
      const socket = tlsConnect({
        host: settings.host,
        port: settings.port,
        servername: settings.host,
      });
      socket.once("secureConnect", () => {
        socket.off("error", onError);
        resolve(socket);
      });
      socket.once("error", onError);
    } else {
      const socket = netConnect({ host: settings.host, port: settings.port });
      socket.once("connect", () => {
        socket.off("error", onError);
        resolve(socket);
      });
      socket.once("error", onError);
    }
  });
}

class SmtpSession {
  private buffer = "";
  private readonly transcript: string[] = [];
  private readonly queue: Array<{
    resolve: (value: string) => void;
    reject: (error: Error) => void;
  }> = [];
  private closed = false;

  constructor(private socket: Socket) {
    this.attach(socket);
  }

  private attach(socket: Socket): void {
    this.socket = socket;
    socket.setEncoding("utf8");
    socket.setTimeout(15_000);
    socket.on("data", (chunk: string | Buffer) =>
      this.onData(typeof chunk === "string" ? chunk : chunk.toString("utf8")),
    );
    socket.on("error", (error: Error) => this.fail(error));
    socket.on("timeout", () => {
      this.fail(new Error("SMTP timeout"));
      socket.destroy();
    });
    socket.on("close", () => {
      if (!this.closed) this.fail(new Error("SMTP connection closed"));
    });
  }

  private onData(chunk: string): void {
    this.buffer += chunk;
    for (;;) {
      const index = this.buffer.indexOf("\r\n");
      if (index < 0) break;
      const line = this.buffer.slice(0, index);
      this.buffer = this.buffer.slice(index + 2);
      this.transcript.push(line);
      if (/^\d{3} /.test(line)) {
        const waiter = this.queue.shift();
        if (waiter) {
          const reply = this.transcript.join("\n");
          this.transcript.length = 0;
          waiter.resolve(reply);
        }
      }
    }
  }

  private fail(error: Error): void {
    if (this.closed) return;
    this.closed = true;
    while (this.queue.length) this.queue.shift()!.reject(error);
  }

  read(): Promise<string> {
    if (this.closed)
      return Promise.reject(new Error("SMTP connection closed"));
    return new Promise<string>((resolve, reject) =>
      this.queue.push({ resolve, reject }),
    );
  }

  async command(text: string): Promise<string> {
    this.socket.write(`${text}\r\n`);
    return this.read();
  }

  async startTls(host: string): Promise<void> {
    const raw = this.socket;
    raw.removeAllListeners("data");
    raw.removeAllListeners("error");
    raw.removeAllListeners("timeout");
    raw.removeAllListeners("close");
    const tls = tlsConnect({
      socket: raw,
      servername: host,
      rejectUnauthorized: process.env.SMTP_ALLOW_SELF_SIGNED !== "true",
    });
    await new Promise<void>((resolve, reject) => {
      tls.once("secureConnect", () => resolve());
      tls.once("error", (error) => reject(error));
    });
    this.attach(tls);
  }

  close(): void {
    this.closed = true;
    this.socket.destroy();
  }
}

// Gửi email văn bản thuần qua SMTP thủ công (hỗ trợ TLS trực tiếp và STARTTLS).
export async function sendSmtpMail(
  settings: SmtpSettings,
  to: string,
  subject: string,
  body: string,
): Promise<void> {
  const socket = await openSocket(settings);
  const session = new SmtpSession(socket);
  try {
    if (statusOf(await session.read()) !== 220)
      throw new Error("SMTP server không chào đúng giao thức.");

    let ehlo = await session.command("EHLO xd-manager.local");
    if (statusOf(ehlo) !== 250)
      throw new Error(`EHLO thất bại: ${ehlo.split("\n")[0]}`);
    if (
      !settings.secure &&
      process.env.SMTP_STARTTLS !== "false" &&
      /STARTTLS/i.test(ehlo)
    ) {
      const startTlsReply = await session.command("STARTTLS");
      if (statusOf(startTlsReply) !== 220)
        throw new Error(`STARTTLS thất bại: ${startTlsReply.split("\n")[0]}`);
      await session.startTls(settings.host);
      ehlo = await session.command("EHLO xd-manager.local");
      if (statusOf(ehlo) !== 250)
        throw new Error(`EHLO sau STARTTLS thất bại: ${ehlo.split("\n")[0]}`);
    }

    if (settings.user && settings.pass) {
      if (statusOf(await session.command("AUTH LOGIN")) !== 334)
        throw new Error("Máy chủ SMTP từ chối AUTH LOGIN.");
      if (
        statusOf(
          await session.command(Buffer.from(settings.user).toString("base64")),
        ) !== 334
      )
        throw new Error("SMTP từ chối tên đăng nhập.");
      if (
        statusOf(
          await session.command(Buffer.from(settings.pass).toString("base64")),
        ) !== 235
      )
        throw new Error("SMTP từ chối mật khẩu.");
    }

    if (statusOf(await session.command(`MAIL FROM:<${settings.from}>`)) !== 250)
      throw new Error("SMTP từ chối địa chỉ gửi.");
    if (statusOf(await session.command(`RCPT TO:<${to}>`)) !== 250)
      throw new Error("SMTP từ chối địa chỉ nhận.");
    if (statusOf(await session.command("DATA")) !== 354)
      throw new Error("SMTP từ chối lệnh DATA.");

    const message = [
      `From: ${settings.from}`,
      `To: ${to}`,
      `Subject: ${encodeSubject(subject)}`,
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="utf-8"',
      "Content-Transfer-Encoding: 8bit",
      "",
      dotStuff(body),
      ".",
    ].join("\r\n");
    if (statusOf(await session.command(message)) !== 250)
      throw new Error("SMTP không xác nhận thư đã gửi.");
    await session.command("QUIT").catch(() => undefined);
  } finally {
    session.close();
  }
}
