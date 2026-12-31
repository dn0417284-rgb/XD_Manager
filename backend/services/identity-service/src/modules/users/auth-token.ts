import { createHmac, timingSafeEqual } from "node:crypto";
import type { AccessClaims } from "./auth.types";

function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

export function accessTokenSecret(): string {
  const secret = process.env.ACCESS_TOKEN_SECRET;
  if (
    !secret ||
    secret.startsWith("CHANGE_ME") ||
    Buffer.byteLength(secret) < 32
  ) {
    throw new Error(
      "ACCESS_TOKEN_SECRET must be configured with at least 32 random bytes.",
    );
  }
  return secret;
}

export function signAccessToken(claims: AccessClaims): string {
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify(claims));
  const unsigned = `${header}.${payload}`;
  const signature = createHmac("sha256", accessTokenSecret())
    .update(unsigned)
    .digest("base64url");
  return `${unsigned}.${signature}`;
}

export function verifyAccessToken(token: string): AccessClaims | null {
  const pieces = token.split(".");
  if (pieces.length !== 3) return null;
  try {
    const [headerPart, payloadPart, signaturePart] = pieces;
    const header = JSON.parse(
      Buffer.from(headerPart, "base64url").toString("utf8"),
    ) as { alg?: string; typ?: string };
    if (header.alg !== "HS256" || header.typ !== "JWT") return null;
    const unsigned = `${headerPart}.${payloadPart}`;
    const expected = createHmac("sha256", accessTokenSecret())
      .update(unsigned)
      .digest();
    const actual = Buffer.from(signaturePart, "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      return null;
    const claims = JSON.parse(
      Buffer.from(payloadPart, "base64url").toString("utf8"),
    ) as Partial<AccessClaims>;
    const now = Math.floor(Date.now() / 1000);
    if (
      typeof claims.sub !== "string" ||
      typeof claims.sid !== "string" ||
      !Number.isInteger(claims.ver) ||
      !Number.isInteger(claims.iat) ||
      !Number.isInteger(claims.exp) ||
      claims.exp! <= now ||
      claims.iat! > now + 30
    )
      return null;
    return claims as AccessClaims;
  } catch {
    return null;
  }
}
