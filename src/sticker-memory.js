import { createHash, randomInt } from 'node:crypto';

const BUCKET = 'bot-stickers';
const MAX_BYTES = 8 * 1024 * 1024;
const DAILY_AUTO_LIMIT = 20;
const MIME_EXT = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'],
  ['image/webp', 'webp'], ['image/gif', 'gif']
]);

function config() {
  const url = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, key } : null;
}
function headers(key, extra = {}) {
  return { apikey: key, Authorization: 'Bearer ' + key, ...extra };
}
function encodePath(value) {
  return String(value).split('/').map(encodeURIComponent).join('/');
}
async function readImage(attachment) {
  const source = String(attachment?.url || attachment?.download_url || '').trim();
  let parsed;
  try { parsed = new URL(source); } catch { throw new Error('图片链接无效'); }
  if (parsed.protocol !== 'https:') throw new Error('只接受 HTTPS 图片链接');
  const response = await fetch(parsed, {
    headers: { Accept: 'image/jpeg,image/png,image/webp,image/gif' },
    redirect: 'follow',
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error('图片下载失败');
  const mimeType = String(response.headers.get('content-type') || attachment?.content_type || '')
    .split(';')[0].trim().toLowerCase();
  if (!MIME_EXT.has(mimeType)) throw new Error('不支持的图片格式');
  const length = Number(response.headers.get('content-length') || 0);
  if (length > MAX_BYTES) throw new Error('图片超过 8 MB');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_BYTES) throw new Error('图片为空或超过 8 MB');
  return { bytes, mimeType, ext: MIME_EXT.get(mimeType) };
}
async function rest(path, options = {}) {
  const cfg = config();
  if (!cfg) throw new Error('Supabase 未配置');
  return fetch(cfg.url + path, {
    ...options,
    headers: headers(cfg.key, options.headers || {}),
    signal: options.signal || AbortSignal.timeout(10000)
  });
}
async function findExisting(groupId, sha256) {
  const query = new URLSearchParams({
    select: 'id,object_path,category,tags,created_at',
    platform: 'eq.qq', group_id: 'eq.' + groupId, sha256: 'eq.' + sha256,
    is_active: 'eq.true', limit: '1'
  });
  const response = await rest('/rest/v1/sticker_memory?' + query);
  if (!response.ok) throw new Error('查询表情包失败：' + response.status);
  const rows = await response.json();
  return rows[0] || null;
}
async function countVisionChecksToday(groupId) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const date = Object.fromEntries(parts.filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
  const start = new Date(Date.UTC(Number(date.year), Number(date.month) - 1, Number(date.day)) - 8 * 60 * 60 * 1000);
  const query = new URLSearchParams({
    select: 'id', platform: 'eq.qq', group_id: 'eq.' + groupId,
    event_type: 'eq.sticker_vision_check', occurred_at: 'gte.' + start.toISOString(), limit: '1000'
  });
  const response = await rest('/rest/v1/interaction_logs?' + query);
  if (!response.ok) throw new Error('读取今日 AI 识别次数失败：' + response.status);
  return (await response.json()).length;
}
async function recordVisionCheck(groupId, memberId, sha256, saved) {
  const response = await rest('/rest/v1/interaction_logs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({
      platform: 'qq', group_id: String(groupId), member_id: memberId ? String(memberId) : null,
      event_type: 'sticker_vision_check', metadata: { sha256, saved: Boolean(saved) }
    })
  });
  if (!response.ok) throw new Error('记录 AI 识别次数失败：' + response.status);
}
async function classify(bytes, mimeType) {
  const key = process.env.AI_API_KEY;
  if (!key) return { save: false, reason: 'AI 未配置，跳过自动识别' };
  const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = process.env.AI_MODEL || 'gpt-4o-mini';
  const dataUrl = 'data:' + mimeType + ';base64,' + bytes.toString('base64');
  const response = await fetch(base + '/chat/completions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 180,
      messages: [
        { role: 'system', content: '你是 QQ 群表情包筛选器。只收藏明显用于聊天反应的梗图、贴纸、卡通表情或反应图。拒绝真实生活照、自拍、证件、聊天截图、二维码、含私人信息图片、疑似隐私/敏感内容、血腥色情暴力内容、普通风景商品照片。仅输出 JSON：{"save":true/false,"category":"笑|哭|无语|震惊|生气|可爱|疑惑|鼓励|其他","tags":["短标签"],"reason":"简短原因"}。不确定时 save=false。' },
        { role: 'user', content: [
          { type: 'text', text: '判断这张图是否适合成为群聊表情包收藏。' },
          { type: 'image_url', image_url: { url: dataUrl, detail: 'low' } }
        ] }
      ]
    }),
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error('AI 图片分类失败：HTTP ' + response.status);
  const data = await response.json();
  const raw = String(data.choices?.[0]?.message?.content || '').replace(/^\`\`\`(?:json)?\s*|\s*\`\`\`$/g, '').trim();
  const parsed = JSON.parse(raw);
  const allowed = new Set(['笑', '哭', '无语', '震惊', '生气', '可爱', '疑惑', '鼓励', '其他']);
  return {
    save: parsed.save === true,
    category: allowed.has(parsed.category) ? parsed.category : '其他',
    tags: Array.isArray(parsed.tags) ? parsed.tags.map(String).map(x => x.slice(0, 24)).slice(0, 8) : [],
    reason: String(parsed.reason || '').slice(0, 100)
  };
}
export async function archiveSticker({ groupId, memberId, attachment, manual = false, logger }) {
  if (!groupId || !attachment) return { saved: false, reason: '缺少群或图片信息' };
  const cfg = config();
  if (!cfg) return { saved: false, reason: 'Supabase 未配置' };
  try {
    const { bytes, mimeType, ext } = await readImage(attachment);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const existing = await findExisting(groupId, sha256);
    if (existing) return { saved: false, duplicate: true, item: existing };
    if (!manual) {
      const count = await countVisionChecksToday(groupId);
      if (count >= DAILY_AUTO_LIMIT) return { saved: false, limitReached: true };
      const result = await classify(bytes, mimeType);
      await recordVisionCheck(groupId, memberId, sha256, result.save);
      if (!result.save) return { saved: false, skipped: true, reason: result.reason || '不是适合收藏的表情包' };
      return await storeClassifiedSticker({ groupId, memberId, bytes, mimeType, ext, sha256, result, logger });
    }
    const result = { save: true, category: '其他', tags: ['群友手动收藏'], reason: '用户主动收藏' };
    return await storeClassifiedSticker({ groupId, memberId, bytes, mimeType, ext, sha256, result, logger });
  } catch (error) {
    logger?.warn({ error: String(error?.message || error).slice(0, 200) }, 'Sticker memory archive failed');
    return { saved: false, reason: String(error?.message || error).slice(0, 120) };
  }
}
async function storeClassifiedSticker({ groupId, memberId, bytes, mimeType, ext, sha256, result, logger }) {
    const safeGroup = createHash('sha256').update(String(groupId)).digest('hex').slice(0, 24);
    const objectPath = safeGroup + '/' + sha256 + '.' + ext;
    const upload = await rest('/storage/v1/object/' + BUCKET + '/' + encodePath(objectPath), {
      method: 'POST',
      headers: { 'Content-Type': mimeType, 'x-upsert': 'false' },
      body: bytes,
      signal: AbortSignal.timeout(15000)
    });
    if (!upload.ok && upload.status !== 409) throw new Error('图片存储失败：HTTP ' + upload.status);
    const insert = await rest('/rest/v1/sticker_memory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({
        platform: 'qq', group_id: String(groupId), object_path: objectPath,
        sha256, mime_type: mimeType, file_size: bytes.length,
        category: result.category, tags: result.tags,
        source_member_id: memberId ? String(memberId) : null
      })
    });
    if (!insert.ok) {
      if (upload.ok) await rest('/storage/v1/object/' + BUCKET + '/' + encodePath(objectPath), { method: 'DELETE' }).catch(() => {});
      const detail = (await insert.text()).slice(0, 250);
      if (insert.status === 409) return { saved: false, duplicate: true };
      throw new Error('收藏索引写入失败：' + insert.status + ' ' + detail);
    }
    const rows = await insert.json();
    logger?.info({ groupId, category: result.category, fileSize: bytes.length }, 'Saved sticker to private group memory');
    return { saved: true, item: rows[0], category: result.category };
}
export async function listStickerMemory(groupId, limit = 30) {
  const query = new URLSearchParams({
    select: 'id,category,tags,created_at,use_count,object_path',
    platform: 'eq.qq', group_id: 'eq.' + groupId, is_active: 'eq.true',
    order: 'created_at.desc', limit: String(Math.min(50, Math.max(1, limit)))
  });
  const response = await rest('/rest/v1/sticker_memory?' + query);
  if (!response.ok) throw new Error('读取表情包收藏夹失败：' + response.status);
  return response.json();
}
export async function getStickerMemoryImage(item) {
  const response = await rest('/storage/v1/object/sign/' + BUCKET + '/' + encodePath(item.object_path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: 3600 })
  });
  if (!response.ok) throw new Error('生成图片访问链接失败：' + response.status);
  const data = await response.json();
  const signed = data.signedURL || data.signedUrl;
  if (!signed) throw new Error('Supabase 没有返回图片链接');
  const cfg = config();
  return signed.startsWith('http') ? signed : cfg.url + (signed.startsWith('/') ? '' : '/') + signed;
}
export async function pickStickerMemory(groupId, category = '') {
  const items = await listStickerMemory(groupId, 50);
  const needle = String(category || '').trim().toLowerCase();
  const matches = needle
    ? items.filter(item => String(item.category || '').toLowerCase().includes(needle) ||
        (item.tags || []).some(tag => String(tag).toLowerCase().includes(needle)))
    : items;
  if (!matches.length) return null;
  return matches[randomInt(matches.length)];
}
export async function deleteStickerMemory(groupId, id) {
  const query = new URLSearchParams({
    id: 'eq.' + id, platform: 'eq.qq', group_id: 'eq.' + groupId,
    select: 'id,object_path'
  });
  const response = await rest('/rest/v1/sticker_memory?' + query, {
    method: 'DELETE', headers: { Prefer: 'return=representation' }
  });
  if (!response.ok) throw new Error('删除收藏记录失败：' + response.status);
  const rows = await response.json();
  if (!rows.length) return false;
  await rest('/storage/v1/object/' + BUCKET + '/' + encodePath(rows[0].object_path), { method: 'DELETE' });
  return true;
}
export async function markStickerUsed(id) {
  const query = new URLSearchParams({ select: 'use_count' });
  const read = await rest('/rest/v1/sticker_memory?id=eq.' + encodeURIComponent(id) + '&' + query);
  if (!read.ok) return;
  const rows = await read.json();
  const next = Number(rows[0]?.use_count || 0) + 1;
  const update = new URLSearchParams({ id: 'eq.' + id });
  await rest('/rest/v1/sticker_memory?' + update, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ use_count: next, last_used_at: new Date().toISOString() })
  });
}
