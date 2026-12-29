import sharp from 'sharp';

const TEMPLATE_URL = 'https://d2ol7oe51mr4n9.cloudfront.net/user_3O29m36i4J05TR02Nf8ODMb6CQN/4da6a761-dcc0-44f5-8e95-938cb309772f.gif';
const TEMPLATE_WIDTH = 303;
const TEMPLATE_HEIGHT = 300;
const TARGET_AVATAR_SIZE = 64;
const TARGET_LEFT = 13;
const TARGET_TOP = 181;
const SENDER_AVATAR_SIZE = 80;
const SENDER_LEFT = 115;
const SENDER_TOP = 17;
let cachedTemplateBytes;

async function downloadImage(url, label) {
  if (typeof url !== 'string' || !(url.startsWith('https://') || url.startsWith('http://'))) {
    throw new Error(label + ' URL is missing or invalid');
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(label + ' download failed: HTTP ' + response.status);
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.startsWith('image/')) throw new Error(label + ' response is not an image');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 8 * 1024 * 1024) throw new Error(label + ' image size is invalid');
  return bytes;
}

async function circularAvatar(url, size) {
  const bytes = await downloadImage(url, 'Avatar');
  const radius = Math.round(size * 0.48);
  const center = size / 2;
  const mask = Buffer.from('<svg width="' + size + '" height="' + size + '"><circle cx="' + center + '" cy="' + center + '" r="' + radius + '" fill="white"/></svg>');
  return sharp(bytes, { limitInputPixels: 20_000_000 })
    .rotate()
    .resize(size, size, { fit: 'cover', position: 'centre' })
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

// Sharp exposes an animated GIF as vertically stacked pages. Build one equally
// sized transparent overlay containing both avatars at every page's offset.
async function buildAllFrameOverlay({ targetAvatar, senderAvatar, width, pageHeight, pages }) {
  const totalHeight = pageHeight * pages;
  const layers = [];
  for (let frame = 0; frame < pages; frame += 1) {
    const frameTop = frame * pageHeight;
    layers.push(
      { input: targetAvatar, left: TARGET_LEFT, top: frameTop + TARGET_TOP },
      { input: senderAvatar, left: SENDER_LEFT, top: frameTop + SENDER_TOP }
    );
  }
  return sharp({
    create: {
      width,
      height: totalHeight,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    },
    limitInputPixels: 20_000_000
  })
    .composite(layers)
    .png()
    .toBuffer();
}

export async function createGrassGif({ targetAvatarUrl, senderAvatarUrl }) {
  const [templateBytes, targetAvatar, senderAvatar] = await Promise.all([
    (async () => cachedTemplateBytes ??= await downloadImage(TEMPLATE_URL, 'Original GIF template'))(),
    circularAvatar(targetAvatarUrl, TARGET_AVATAR_SIZE),
    circularAvatar(senderAvatarUrl, SENDER_AVATAR_SIZE)
  ]);

  const metadata = await sharp(templateBytes, { animated: true, limitInputPixels: 20_000_000 }).metadata();
  if (metadata.format !== 'gif' || !metadata.pages || metadata.pages < 2) {
    throw new Error('Original grass GIF template is not an animated GIF');
  }
  if (metadata.width !== TEMPLATE_WIDTH || metadata.pageHeight !== TEMPLATE_HEIGHT) {
    throw new Error('Original grass GIF template dimensions changed unexpectedly');
  }

  const overlay = await buildAllFrameOverlay({
    targetAvatar,
    senderAvatar,
    width: metadata.width,
    pageHeight: metadata.pageHeight,
    pages: metadata.pages
  });

  const output = await sharp(templateBytes, { animated: true, limitInputPixels: 20_000_000 })
    .composite([{ input: overlay, left: 0, top: 0 }])
    .gif({ loop: 0, effort: 7 })
    .toBuffer();

  if (output.subarray(0, 6).toString('ascii') !== 'GIF89a') {
    throw new Error('Generated reaction is not a GIF');
  }
  const resultMeta = await sharp(output, { animated: true }).metadata();
  if (resultMeta.pages !== metadata.pages) {
    throw new Error('Generated GIF did not preserve all original animation frames');
  }
  if (resultMeta.width !== metadata.width || resultMeta.pageHeight !== metadata.pageHeight) {
    throw new Error('Generated GIF dimensions changed unexpectedly');
  }

  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const os = await import('node:os');
  const path = await import('node:path');
  const directory = await mkdtemp(path.join(os.tmpdir(), 'qq-grass-gif-'));
  const outputPath = path.join(directory, 'grass-reaction.gif');
  await writeFile(outputPath, output);
  return { outputPath, cleanup: () => rm(directory, { recursive: true, force: true }) };
}
