import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads', 'chat_images');

const IMG_PREFIX = '__IMG__:';
const IMG_REGEX = new RegExp(`^${IMG_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^|]+)\\|`);

export function saveChatImage(base64DataUrl, userId) {
  if (!base64DataUrl || typeof base64DataUrl !== 'string') return null;
  try {
    const clean = base64DataUrl.trim();
    const matches = clean.match(/^data:image\/(\w+);base64,(.+)$/);
    if (!matches) {
      console.warn('[saveChatImage] base64格式不匹配');
      return null;
    }
    const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
    const buf = Buffer.from(matches[2], 'base64');
    if (buf.length === 0) return null;
    const filename = `${userId?.slice(0, 8) || 'anon'}_${Date.now()}.${ext}`;
    const filePath = path.join(UPLOAD_DIR, filename);

    if (!fs.existsSync(UPLOAD_DIR)) {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    }

    fs.writeFileSync(filePath, buf);
    return `/uploads/chat_images/${filename}`;
  } catch (e) {
    console.error('[saveChatImage] 保存失败:', e.message);
    return null;
  }
}

export function encodeImageContent(imageUrl, message) {
  if (!imageUrl) return message;
  return `${IMG_PREFIX}${imageUrl}|${message}`;
}

export function decodeImageContent(content) {
  if (!content || typeof content !== 'string') return { content, imageUrl: null };
  const match = content.match(IMG_REGEX);
  if (!match) return { content, imageUrl: null };
  return { content: content.slice(match[0].length), imageUrl: match[1] };
}