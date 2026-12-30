const storageKey = 'xd.storefront.login';

// Keep the non-exportable key separate from the encrypted credentials.
async function loginKey(create: boolean): Promise<CryptoKey | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(storageKey, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('keys');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    const key = create ? await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) : undefined;
    return await new Promise<CryptoKey | undefined>((resolve, reject) => {
      const tx = db.transaction('keys', create ? 'readwrite' : 'readonly');
      const store = tx.objectStore('keys');
      const request = key ? store.put(key, 'login') : store.get('login');
      tx.oncomplete = () => resolve(key ?? request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function forgetLogin() {
  localStorage.removeItem(storageKey);
  indexedDB.deleteDatabase(storageKey);
}

export async function rememberLogin(email: string, password: string) {
  const key = await loginKey(true);
  if (!key) throw new Error('Missing key');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new TextEncoder().encode(JSON.stringify({ email, password }));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  localStorage.setItem(storageKey, JSON.stringify({ iv: [...iv], data: [...new Uint8Array(encrypted)] }));
}

export async function recalledLogin(): Promise<{ email: string; password: string } | undefined> {
  const saved = localStorage.getItem(storageKey);
  if (!saved) return;
  const key = await loginKey(false);
  if (!key) return;
  const { iv, data } = JSON.parse(saved);
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(iv) }, key, new Uint8Array(data));
  return JSON.parse(new TextDecoder().decode(bytes));
}
