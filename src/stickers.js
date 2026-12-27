import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const stickerDirectory = fileURLToPath(new URL('../stickers/', import.meta.url));
const supportedExtensions = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']);

async function listStickers() {
  let names;
  try {
    names = await readdir(stickerDirectory);
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw error;
  }
  return names
    .filter(name => supportedExtensions.has(path.extname(name).toLowerCase()))
    .map(name => ({ name, path: path.join(stickerDirectory, name) }));
}

export async function randomSticker() {
  const stickers = await listStickers();
  if (!stickers.length) return null;
  return stickers[Math.floor(Math.random() * stickers.length)];
}

export async function findSticker(keyword) {
  const stickers = await listStickers();
  if (!stickers.length) return null;
  const normalized = String(keyword || '').trim().toLowerCase();
  if (!normalized) return randomSticker();
  const matches = stickers.filter(sticker => sticker.name.toLowerCase().includes(normalized));
  if (!matches.length) return null;
  return matches[Math.floor(Math.random() * matches.length)];
}
