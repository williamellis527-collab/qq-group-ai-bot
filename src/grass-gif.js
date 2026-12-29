import sharp from 'sharp';

const TEMPLATE_URL = 'https://d2ol7oe51mr4n9.cloudfront.net/user_3O29m36i4J05TR02Nf8ODMb6CQN/4da6a761-dcc0-44f5-8e95-938cb309772f.gif';
const TEMPLATE_WIDTH = 303;
const TEMPLATE_HEIGHT = 300;

// The upper portrait in the source is stationary. The lower chibi head bobs
// with the body, so its replacement follows measured keyframes from the source.
const SENDER = { left: 113, top: 5, width: 88, height: 88, radius: 44 };
const TARGET_TRACK = [
  { frame: 0, left: 25, top: 202, width: 116, height: 91, angle: -1.0 },
  { frame: 5, left: 25, top: 211, width: 116, height: 89, angle: 0.5 },
  { frame: 10, left: 26, top: 207, width: 115, height: 90, angle: 1.0 },
  { frame: 15, left: 25, top: 203, width: 116, height: 91, angle: 0.0 },
  { frame: 20, left: 25, top: 202, width: 116, height: 91, angle: -0.5 },
  { frame: 25, left: 26, top: 209, width: 115, height: 89, angle: 0.8 },
  { frame: 30, left: 25, top: 204, width: 116, height: 91, angle: 0.0 },
  { frame: 35, left: 25, top: 202, width: 116, height: 91, angle: -0.8 },
  { frame: 38, left: 25, top: 202, width: 116, height: 91, angle: -1.0 }
];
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

async function maskedAvatar(url, width, height, shape) {
  const bytes = await downloadImage(url, 'Avatar');
  const radius = shape === 'circle' ? Math.min(width, height) / 2 - 1 : Math.min(width, height) * 0.46;
  const mask = shape === 'circle'
    ? '<circle cx="' + width / 2 + '" cy="' + height / 2 + '" r="' + radius + '" fill="white"/>'
    : '<ellipse cx="' + width / 2 + '" cy="' + height / 2 + '" rx="' + radius + '" ry="' + (height / 2 - 1) + '" fill="white"/>';
  return sharp(bytes, { limitInputPixels: 20_000_000 })
    .rotate()
    .resize(width, height, { fit: 'cover', position: 'centre' })
    .composite([{ input: Buffer.from('<svg width="' + width + '" height="' + height + '">' + mask + '</svg>'), blend: 'dest-in' }])
    .png()
    .toBuffer();
}

function interpolateTrack(frame, pages) {
  const sourceFrame = pages <= 1 ? 0 : frame * 38 / (pages - 1);
  let right = TARGET_TRACK.findIndex(point => point.frame >= sourceFrame);
  if (right <= 0) return TARGET_TRACK[Math.max(0, right)];
  const a = TARGET_TRACK[right - 1];
  const b = TARGET_TRACK[right];
  const t = (sourceFrame - a.frame) / (b.frame - a.frame);
  const mix = key => a[key] + (b[key] - a[key]) * t;
  return {
    left: Math.round(mix('left')),
    top: Math.round(mix('top')),
    width: Math.round(mix('width')),
    height: Math.round(mix('height')),
    angle: mix('angle')
  };
}

async function buildAllFrameOverlay({ targetAvatar, senderAvatar, width, pageHeight, pages }) {
  const layers = [];
  for (let frame = 0; frame < pages; frame += 1) {
    const frameTop = frame * pageHeight;
    const target = interpolateTrack(frame, pages);
    const centerX = target.left + target.width / 2;
    const centerY = target.top + target.height / 2;
    const targetSvg = Buffer.from(
      '<svg width="' + width + '" height="' + pageHeight + '" xmlns="http://www.w3.org/2000/svg">' +
      '<image href="data:image/png;base64,' + targetAvatar.toString('base64') + '" x="' + target.left + '" y="' + target.top +
      '" width="' + target.width + '" height="' + target.height + '" preserveAspectRatio="none" transform="rotate(' +
      target.angle + ' ' + centerX + ' ' + centerY + ')"/>' +
      '</svg>'
    );
    layers.push({ input: senderAvatar, left: SENDER.left, top: frameTop + SENDER.top });
    layers.push({ input: targetSvg, left: 0, top: frameTop });
  }
  return sharp({
    create: {
      width,
      height: pageHeight * pages,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    },
    limitInputPixels: 20_000_000
  }).composite(layers).png().toBuffer();
}

export async function createGrassGif({ targetAvatarUrl, senderAvatarUrl }) {
  const [templateBytes, targetAvatar, senderAvatar] = await Promise.all([
    (async () => cachedTemplateBytes ??= await downloadImage(TEMPLATE_URL, 'Original GIF template'))(),
    maskedAvatar(targetAvatarUrl, 116, 91, 'oval'),
    maskedAvatar(senderAvatarUrl, SENDER.width, SENDER.height, 'circle')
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
    .gif({ loop: 0, delay: metadata.delay, effort: 7 })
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
  if (metadata.delay && resultMeta.delay && metadata.delay.some((delay, index) => resultMeta.delay[index] !== delay)) {
    throw new Error('Generated GIF did not preserve the original per-frame timing');
  }

  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const os = await import('node:os');
  const path = await import('node:path');
  const directory = await mkdtemp(path.join(os.tmpdir(), 'qq-grass-gif-'));
  const outputPath = path.join(directory, 'grass-reaction.gif');
  await writeFile(outputPath, output);
  return { outputPath, cleanup: () => rm(directory, { recursive: true, force: true }) };
}
