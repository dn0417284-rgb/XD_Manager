const STORAGE_PREFIX = "xd-manager:recent-search";
const LIMIT = 8;

// Lưu tách riêng theo khách để mục "Gợi ý dành riêng cho bạn" không lẫn giữa các phiên đăng nhập.
function storageKey(userId: string | null): string {
  return `${STORAGE_PREFIX}:${userId ? `user:${encodeURIComponent(userId)}` : "guest"}`;
}

export function readRecentSearches(userId: string | null): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey(userId)) ?? "[]");
    return Array.isArray(stored)
      ? stored.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function pushRecentSearch(userId: string | null, keyword: string): void {
  const term = keyword.trim();
  if (!term) return;
  const normalized = term.toLocaleLowerCase("vi");
  const next = [
    term,
    ...readRecentSearches(userId).filter((item) => item.toLocaleLowerCase("vi") !== normalized),
  ].slice(0, LIMIT);
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(next));
  } catch {
    // Bỏ qua khi trình duyệt chặn localStorage (chế độ riêng tư).
  }
}
