import { createHash, randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { ServiceUnavailableException, UnsupportedMediaTypeException } from '@nestjs/common';

export const MAX_CHAT_IMAGE_BYTES = 5 * 1024 * 1024;

export interface StoredChatImage {
  id: string;
  objectKey: string;
  mime: 'image/jpeg' | 'image/png';
  size: number;
  sha256: string;
}

export interface IncomingChatFile { buffer: Buffer; size: number }

export function assertLocalChatStorage(): string {
  if (process.env.NODE_ENV === 'production') {
    throw new ServiceUnavailableException('Chat image storage adapter chưa được cấu hình cho production.');
  }
  return resolve(process.env.MEDIA_STORAGE_DIR ?? 'var/private-chat-media');
}

export async function storeChatImage(buffer: Buffer): Promise<StoredChatImage> {
  if (buffer.length === 0 || buffer.length > MAX_CHAT_IMAGE_BYTES) {
    throw new UnsupportedMediaTypeException('Mỗi ảnh phải có kích thước từ 1 byte đến 5 MB.');
  }
  let mime: StoredChatImage['mime']; let extension: string;
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    mime = 'image/jpeg'; extension = '.jpg';
  } else if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    mime = 'image/png'; extension = '.png';
  } else {
    throw new UnsupportedMediaTypeException('Chỉ chấp nhận ảnh JPG/JPEG hoặc PNG hợp lệ.');
  }
  const id = randomUUID(); const objectKey = `${randomUUID()}${extension}`; const root = assertLocalChatStorage();
  await mkdir(root, { recursive: true });
  const fullPath = resolve(root, objectKey);
  if (!fullPath.startsWith(`${root}${sep}`)) throw new Error('Invalid generated media path');
  await writeFile(fullPath, buffer, { flag: 'wx', mode: 0o600 });
  return { id, objectKey, mime, size: buffer.length, sha256: createHash('sha256').update(buffer).digest('hex') };
}

export async function deleteChatImage(objectKey: string): Promise<void> {
  const root = assertLocalChatStorage(); const fullPath = resolve(root, objectKey);
  if (!fullPath.startsWith(`${root}${sep}`)) return;
  await unlink(fullPath).catch(() => undefined);
}

export function chatImagePath(objectKey: string): string {
  const root = assertLocalChatStorage(); const fullPath = resolve(root, objectKey);
  if (!fullPath.startsWith(`${root}${sep}`)) throw new Error('Invalid media object key');
  return fullPath;
}
