import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { BadRequestException } from "@nestjs/common";

const scrypt = (
  password: string,
  salt: Buffer,
  length: number,
  cost: number,
  blockSize: number,
  parallelization: number,
) =>
  new Promise<Buffer>((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      length,
      { N: cost, r: blockSize, p: parallelization, maxmem: 64 * 1024 * 1024 },
      (error, derived) => (error ? reject(error) : resolve(derived)),
    );
  });

export function validatePassword(value: unknown): asserts value is string {
  if (typeof value !== "string" || value.length < 8 || value.length > 128) {
    throw new BadRequestException("Mật khẩu phải có từ 8 đến 128 ký tự.");
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64, 32768, 8, 1);
  return `scrypt$32768$8$1$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

export async function verifyPassword(
  password: string,
  encoded: string,
): Promise<boolean> {
  const [algorithm, costText, blockText, parallelText, saltText, expectedText] =
    encoded.split("$");
  if (algorithm !== "scrypt" || !saltText || !expectedText) return false;
  const cost = Number(costText);
  const blockSize = Number(blockText);
  const parallelization = Number(parallelText);
  if (cost !== 32768 || blockSize !== 8 || parallelization !== 1) return false;
  try {
    const salt = Buffer.from(saltText, "base64url");
    const expected = Buffer.from(expectedText, "base64url");
    const actual = await scrypt(
      password,
      salt,
      expected.length,
      cost,
      blockSize,
      parallelization,
    );
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  } catch {
    return false;
  }
}
