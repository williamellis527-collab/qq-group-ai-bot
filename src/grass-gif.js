import sharp from 'sharp';

const TEMPLATE_URL = 'https://d2ol7oe51mr4n9.cloudfront.net/user_3O29m36i4J05TR02Nf8ODMb6CQN/4da6a761-dcc0-44f5-8e95-938cb309772f.gif';
const TEMPLATE_WIDTH = 303;
const TEMPLATE_HEIGHT = 300;

// The upper portrait in the source is stationary. The lower chibi head bobs
// with the body, so its replacement follows measured keyframes from the source.
const SENDER = { top: 16, width: 120, height: 120, radius: 59 };
const SENDER_TRACK = [
  { frame: 0, left: 115 },
  { frame: 1, left: 137 },
  { frame: 2, left: 115 },
  { frame: 3, left: 137 },
  { frame: 4, left: 115 },
  { frame: 5, left: 124 },
  { frame: 6, left: 115 },
  { frame: 7, left: 124 },
  { frame: 8, left: 115 },
  { frame: 9, left: 124 },
  { frame: 10, left: 137 },
  { frame: 11, left: 115 },
  { frame: 12, left: 137 },
  { frame: 13, left: 115 },
  { frame: 14, left: 137 },
  { frame: 15, left: 115 },
  { frame: 16, left: 124 },
  { frame: 17, left: 137 },
  { frame: 18, left: 115 },
  { frame: 19, left: 124 },
  { frame: 20, left: 115 },
  { frame: 21, left: 137 },
  { frame: 22, left: 115 },
  { frame: 23, left: 137 },
  { frame: 24, left: 124 },
  { frame: 25, left: 137 },
  { frame: 26, left: 124 },
  { frame: 27, left: 137 },
  { frame: 28, left: 124 },
  { frame: 29, left: 137 },
  { frame: 30, left: 115 },
  { frame: 31, left: 137 },
  { frame: 32, left: 124 },
  { frame: 33, left: 115 },
  { frame: 34, left: 137 },
  { frame: 35, left: 124 },
  { frame: 36, left: 137 },
  { frame: 37, left: 115 },
  { frame: 38, left: 124 }
];
const TARGET_TRACK = [
  { frame: 0, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 1, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 2, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 3, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 4, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 5, left: 25, top: 172, width: 120, height: 90, angle: 0 },
  { frame: 6, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 7, left: 25, top: 172, width: 120, height: 90, angle: 0 },
  { frame: 8, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 9, left: 25, top: 172, width: 120, height: 90, angle: 0 },
  { frame: 10, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 11, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 12, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 13, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 14, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 15, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 16, left: 25, top: 172, width: 120, height: 90, angle: 0 },
  { frame: 17, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 18, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 19, left: 25, top: 172, width: 120, height: 90, angle: 0 },
  { frame: 20, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 21, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 22, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 23, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 24, left: 25, top: 172, width: 120, height: 90, angle: 0 },
  { frame: 25, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 26, left: 25, top: 172, width: 120, height: 90, angle: 0 },
  { frame: 27, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 28, left: 25, top: 172, width: 120, height: 90, angle: 0 },
  { frame: 29, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 30, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 31, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 32, left: 25, top: 172, width: 120, height: 90, angle: 0 },
  { frame: 33, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 34, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 35, left: 25, top: 172, width: 120, height: 90, angle: 0 },
  { frame: 36, left: 25, top: 179, width: 120, height: 90, angle: 0 },
  { frame: 37, left: 25, top: 183, width: 120, height: 90, angle: 0 },
  { frame: 38, left: 25, top: 172, width: 120, height: 90, angle: 0 }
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
  const radius = shape === 'circle' ? Math.min(width, height) / 2 - 1 : width / 2 - 1;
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
    const sender = SENDER_TRACK[frame] ?? SENDER_TRACK[SENDER_TRACK.length - 1];
    layers.push({ input: senderAvatar, left: sender.left, top: frameTop + SENDER.top });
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
