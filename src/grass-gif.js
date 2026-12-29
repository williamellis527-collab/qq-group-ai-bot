import sharp from 'sharp';

const TEMPLATE_URL = 'https://d2ol7oe51mr4n9.cloudfront.net/user_3O29m36i4J05TR02Nf8ODMb6CQN/4da6a761-dcc0-44f5-8e95-938cb309772f.gif';
const TEMPLATE_WIDTH = 303;
const TEMPLATE_HEIGHT = 300;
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

async function circularAvatar(url) {
  const bytes = await downloadImage(url, 'Avatar');
  const mask = Buffer.from('<svg width="104" height="104"><circle cx="52" cy="52" r="50" fill="white"/></svg>');
  return sharp(bytes, { limitInputPixels: 20_000_000 })
    .rotate()
    .resize(104, 104, { fit: 'cover', position: 'centre' })
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

export async function createGrassGif({ targetAvatarUrl, senderAvatarUrl }) {
  const [templateBytes, targetAvatar, senderAvatar] = await Promise.all([
    (async () => cachedTemplateBytes ??= await downloadImage(TEMPLATE_URL, 'Original GIF template'))(),
    circularAvatar(targetAvatarUrl),
    circularAvatar(senderAvatarUrl)
  ]);

  const template = sharp(templateBytes, { animated: true, limitInputPixels: 20_000_000 });
  const metadata = await template.metadata();
  if (metadata.format !== 'gif' || !metadata.pages || metadata.pages < 2) {
    throw new Error('Original grass GIF template is not an animated GIF');
  }
  if (metadata.width !== TEMPLATE_WIDTH || metadata.pageHeight !== TEMPLATE_HEIGHT) {
    throw new Error('Original grass GIF template dimensions changed unexpectedly');
  }

  // Preserve the original animation, timing, cat artwork and sticker lettering.
  // Replace only the two face locations: the upper/right person and lower/left chibi.
  const output = await sharp(templateBytes, { animated: true, limitInputPixels: 20_000_000 })
    .composite([
      { input: targetAvatar, left: 28, top: 180 },
      { input: senderAvatar, left: 114, top: 15 }
    ])
    .gif({ loop: 0, effort: 7 })
    .toBuffer();

  if (output.subarray(0, 6).toString('ascii') !== 'GIF89a') {
    throw new Error('Generated reaction is not a GIF');
  }
  const resultMeta = await sharp(output, { animated: true }).metadata();
  if (resultMeta.pages !== metadata.pages) {
    throw new Error('Generated GIF did not preserve all original animation frames');
  }

  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const os = await import('node:os');
  const path = await import('node:path');
  const directory = await mkdtemp(path.join(os.tmpdir(), 'qq-grass-gif-'));
  const outputPath = path.join(directory, 'grass-reaction.gif');
  await writeFile(outputPath, output);
  return { outputPath, cleanup: () => rm(directory, { recursive: true, force: true }) };
}
