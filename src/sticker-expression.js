const ALLOWED_CATEGORIES = new Set(['笑', '哭', '无语', '震惊', '生气', '可爱', '疑惑', '鼓励']);

export function parseStickerExpression(output) {
  const raw = String(output || '');
  const match = raw.match(/\s*\[\[STICKER:(笑|哭|无语|震惊|生气|可爱|疑惑|鼓励|NONE)\]\]\s*$/u);
  if (!match) return { text: raw.trim(), category: null };
  const category = match[1] === 'NONE' || !ALLOWED_CATEGORIES.has(match[1]) ? null : match[1];
  return { text: raw.slice(0, match.index).trim(), category };
}
