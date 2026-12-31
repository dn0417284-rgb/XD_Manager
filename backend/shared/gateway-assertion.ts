import { createHmac, timingSafeEqual } from "node:crypto";

export interface GatewayIdentity {
  userId: string;
  sessionId: string;
  roles: string[];
  displayName?: string;
  issuedAt: number;
  expiresAt: number;
}

function secret(): string {
  const value = process.env.GATEWAY_ASSERTION_SECRET;
  if (
    !value ||
    value.startsWith("CHANGE_ME") ||
    Buffer.byteLength(value) < 32
  ) {
    throw new Error(
      "GATEWAY_ASSERTION_SECRET must be configured with at least 32 random bytes.",
    );
  }
  return value;
}

export function signGatewayIdentity(
  identity: Omit<GatewayIdentity, "issuedAt" | "expiresAt">,
): string {
  const issuedAt = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({ ...identity, issuedAt, expiresAt: issuedAt + 30 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyGatewayIdentity(
  assertion: string,
): GatewayIdentity | null {
  const [payload, signature, ...extra] = assertion.split(".");
  if (!payload || !signature || extra.length) return null;
  try {
    const expected = createHmac("sha256", secret()).update(payload).digest();
    const actual = Buffer.from(signature, "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      return null;
    const identity = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as Partial<GatewayIdentity>;
    const now = Math.floor(Date.now() / 1000);
    if (
      typeof identity.userId !== "string" ||
      typeof identity.sessionId !== "string" ||
      !Array.isArray(identity.roles) ||
      identity.roles.some((role) => typeof role !== "string") ||
      !Number.isInteger(identity.issuedAt) ||
      !Number.isInteger(identity.expiresAt) ||
      identity.issuedAt! > now + 5 ||
      identity.expiresAt! <= now ||
      identity.expiresAt! - identity.issuedAt! > 30
    )
      return null;
    return identity as GatewayIdentity;
  } catch {
    return null;
  }
}
