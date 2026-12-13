export const INTERNAL_SECRET_HEADER = "x-internal-secret";
export function internalAuthHeaders(): Record<string, string> {
  const secret = process.env.INTERNAL_SHARED_SECRET;
  return secret ? { [INTERNAL_SECRET_HEADER]: secret } : {};
}
