const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGES_PER_MESSAGE = 3;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function isImageAttachment(attachment) {
  const type = String(attachment?.content_type || attachment?.contentType || attachment?.mime_type || '').toLowerCase();
  const filename = String(attachment?.filename || attachment?.name || '').toLowerCase();
  const url = String(attachment?.url || attachment?.download_url || '');
  return type.startsWith('image/') || /\.(png|jpe?g|webp|gif)(?:[?#]|$)/i.test(filename) || /\.(png|jpe?g|webp|gif)(?:[?#]|$)/i.test(url);
}

function collectMessageElementAttachments(elements, depth = 0) {
  if (!Array.isArray(elements) || depth > 3) return [];
  return elements.flatMap(element => [
    ...(Array.isArray(element?.attachments) ? element.attachments : []),
    ...collectMessageElementAttachments(element?.msg_elements, depth + 1)
  ]);
}

export function getImageAttachments(message, raw = {}) {
  const all = [
    ...(Array.isArray(message?.attachments) ? message.attachments : []),
    ...(Array.isArray(raw?.attachments) ? raw.attachments : []),
    ...collectMessageElementAttachments(message?.msg_elements),
    ...collectMessageElementAttachments(raw?.msg_elements),
    ...collectMessageElementAttachments(raw?.message?.msg_elements)
  ];
  const seen = new Set();
  return all.filter(item => {
    const url = String(item?.url || item?.download_url || '').trim();
    if (!url || seen.has(url) || !isImageAttachment(item)) return false;
    seen.add(url);
    return true;
  }).slice(0, MAX_IMAGES_PER_MESSAGE);
}

export async function downloadImageAsDataUrl(attachment, fetchImpl = fetch) {
  const source = String(attachment?.url || attachment?.download_url || '').trim();
  let parsed;
  try { parsed = new URL(source); } catch { throw new Error('Invalid image URL'); }
  if (parsed.protocol !== 'https:') throw new Error('Image URL must use HTTPS');

  const response = await fetchImpl(parsed, {
    method: 'GET',
    redirect: 'follow',
    signal: AbortSignal.timeout(8000),
    headers: { Accept: 'image/jpeg,image/png,image/webp,image/gif' }
  });
  if (!response.ok) throw new Error(`Image download returned HTTP ${response.status}`);

  const declaredType = String(attachment?.content_type || attachment?.contentType || attachment?.mime_type || '').split(';')[0].trim().toLowerCase();
  const responseType = String(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const mimeType = ALLOWED_IMAGE_TYPES.has(responseType) ? responseType : declaredType;
  if (!ALLOWED_IMAGE_TYPES.has(mimeType)) throw new Error('Unsupported image format');

  const length = Number(response.headers.get('content-length') || 0);
  if (length > MAX_IMAGE_BYTES) throw new Error('Image exceeds 8 MB limit');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) throw new Error('Image is empty or exceeds 8 MB limit');

  return `data:${mimeType};base64,${bytes.toString('base64')}`;
}

export async function prepareMessageImages(message, raw = {}, logger, fetchImpl = fetch) {
  const attachments = getImageAttachments(message, raw);
  const images = [];
  let failed = 0;
  for (const attachment of attachments) {
    try {
      const dataUrl = await downloadImageAsDataUrl(attachment, fetchImpl);
      images.push({ type: 'image_url', image_url: { url: dataUrl } });
    } catch (error) {
      failed += 1;
      logger?.warn({ error, filename: attachment?.filename || null }, 'Could not download inbound QQ image attachment');
    }
  }
  return { images, detected: attachments.length, failed };
}
