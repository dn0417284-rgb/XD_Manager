import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { PaymentDatabase } from "../../database/database.module";

export interface RelaySettings {
  proxyUrl: string;
  active: boolean;
}

function validProxy(value: string) {
  if (!/^https?:\/\/[^/\s]/i.test(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password && !url.hash;
}

export function environmentRelay(): RelaySettings {
  const proxyUrl = process.env.MOMO_PROXY_URL?.trim().replace(/^"([^"]+)"$|^'([^']+)'$/, "$1$2") ?? "";
  if (proxyUrl && !validProxy(proxyUrl)) {
    console.warn("Invalid MOMO_PROXY_URL, using MoMo Sandbox directly. Expected an HTTP or HTTPS URL.");
    return { active: false, proxyUrl: "" };
  }
  return { active: !!proxyUrl, proxyUrl };
}

@Injectable()
export class PaymentRelayService {
  constructor(private readonly db: PaymentDatabase) {}

  // No row means inherit the environment. An explicit off switch survives redeploys.
  stored(): Promise<RelaySettings | undefined> {
    return this.db.read(async m => {
      const [row] = await m.query("SELECT proxyUrl, active FROM payment_relay WHERE id = 1");
      return row ? { proxyUrl: row.proxyUrl, active: Number(row.active) === 1 } : undefined;
    });
  }

  async current() {
    return (await this.stored()) ?? environmentRelay();
  }

  private verify(message: string, signature: unknown) {
    const secret = process.env.INTERNAL_SHARED_SECRET;
    if (!secret || secret.startsWith("CHANGE_ME") || typeof signature !== "string" ||
        !/^[0-9a-f]{64}$/.test(signature)) return false;
    const expected = createHmac("sha256", secret).update(message).digest();
    return timingSafeEqual(expected, Buffer.from(signature, "hex"));
  }

  private async ready(proxyUrl: string) {
    if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(proxyUrl)) return false;
    const nonce = randomUUID();
    try {
      const reply = await fetch(`${proxyUrl}/health?nonce=${nonce}`, {
        redirect: "error", signal: AbortSignal.timeout(3000), cache: "no-store",
      });
      if (!reply.ok) return false;
      const data = await reply.json() as { signature?: string };
      return this.verify(`momo-relay-health:${nonce}`, data.signature);
    } catch {
      return false;
    }
  }

  async status() {
    const settings = await this.current();
    return { ...settings, ready: await this.ready(settings.proxyUrl) };
  }

  async register(input: { proxyUrl: string; timestamp: number; signature: string }) {
    if (typeof input?.proxyUrl !== "string" || !Number.isSafeInteger(input.timestamp) ||
        Math.abs(Date.now() - input.timestamp) > 120_000 ||
        !this.verify(`momo-relay-register:${input.timestamp}:${input.proxyUrl}`, input.signature))
      throw new UnauthorizedException();
    if (!(await this.ready(input.proxyUrl))) throw new ConflictException("Cầu nối chưa sẵn sàng.");
    await this.write({ proxyUrl: input.proxyUrl }, input.timestamp);
    return { registered: true };
  }

  async update(input: Partial<RelaySettings>) {
    if (typeof input?.active !== "boolean") throw new BadRequestException("Thiếu trạng thái kích hoạt.");
    // A one-click toggle must not overwrite a newer registration with the browser's old URL.
    if (input.proxyUrl === undefined) {
      const { proxyUrl } = await this.current();
      if (input.active && !(await this.ready(proxyUrl)))
        throw new ConflictException("Cầu nối chưa sẵn sàng. Vui lòng thử lại.");
      return this.write({ active: input.active }, undefined, proxyUrl);
    }
    return this.save({ active: input.active, proxyUrl: input.proxyUrl });
  }

  async save(input: RelaySettings) {
    if (typeof input?.active !== "boolean" || typeof input.proxyUrl !== "string")
      throw new BadRequestException("Cần nhập đường dẫn và trạng thái kích hoạt.");
    const proxyUrl = input.proxyUrl.trim();
    if ((proxyUrl && (!validProxy(proxyUrl) || proxyUrl.length > 4096)) || (input.active && !proxyUrl))
      throw new BadRequestException("Vui lòng nhập URL HTTP hoặc HTTPS hợp lệ.");
    return this.write({ proxyUrl, active: input.active });
  }

  private write(change: Partial<RelaySettings>, timestamp?: number, expectedUrl?: string) {
    return this.db.write(async m => {
      const [row] = await m.query("SELECT * FROM payment_relay WHERE id = 1");
      const previous = row ?? environmentRelay();
      if (expectedUrl !== undefined && previous.proxyUrl !== expectedUrl)
        throw new ConflictException("Đường dẫn vừa thay đổi. Hãy tải lại trạng thái.");
      if (timestamp && Number(row?.registeredAt) >= timestamp)
        throw new ConflictException("Đã có đăng ký mới hơn.");
      const proxyUrl = change.proxyUrl ?? previous.proxyUrl;
      const active = change.active ?? Boolean(Number(previous.active));
      const registeredAt = timestamp ? String(timestamp) : row?.registeredAt ?? null;
      await m.query(row
        ? "UPDATE payment_relay SET proxyUrl = ?, active = ?, registeredAt = ? WHERE id = 1"
        : "INSERT INTO payment_relay (proxyUrl, active, registeredAt, id) VALUES (?, ?, ?, 1)",
        [proxyUrl, active ? 1 : 0, registeredAt]);
      return { proxyUrl, active };
    });
  }
}
