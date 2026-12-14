export function isDuplicateEntryError(error: unknown): boolean {
  const candidate = error as {
    code?: string;
    driverError?: { code?: string };
    message?: string;
  };
  const code = candidate?.driverError?.code ?? candidate?.code;
  if (code === "ER_DUP_ENTRY") {
    return true;
  }
  return (
    typeof candidate?.message === "string" &&
    candidate.message.includes("Duplicate entry")
  );
}
