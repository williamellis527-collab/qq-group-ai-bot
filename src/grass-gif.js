import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import gifenc from 'gifenc';
const { GIFEncoder, quantize, applyPalette } = gifenc;

const WIDTH = 480;
const HEIGHT = 480;
const FRAME_COUNT = 6;

async function fetchAvatar(url) {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
    throw new Error('Avatar URL is missing or invalid');
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Avatar download failed: HTTP ' + response.status);
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.startsWith('image/')) throw new Error('Avatar response is not an image');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 5 * 1024 * 1024) throw new Error('Avatar image size is invalid');
  const circleMask = Buffer.from('<svg width="128" height="128"><circle cx="64" cy="64" r="62" fill="white"/></svg>');
  const png = await sharp(bytes, { limitInputPixels: 20_000_000 })
    .rotate()
    .resize(128, 128, { fit: 'cover', position: 'centre' })
    .composite([{ input: circleMask, blend: 'dest-in' }])
    .png()
    .toBuffer();
  return 'data:image/png;base64,' + png.toString('base64');
}

function frameSvg(targetAvatar, senderAvatar, frame) {
  const bob = [0, -3, -7, -3, 2, 0][frame];
  const paw = [0, 5, 12, 8, 3, 0][frame];
  const tilt = [0, -2, -4, -2, 1, 0][frame];
  const marks = frame === 1 || frame === 2 || frame === 3
    ? '<path d="M352 266l12 -13m-2 25l17 -7" stroke="#76635D" stroke-width="5" stroke-linecap="round" fill="none"/>'
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 480 480">
    <defs>
      <clipPath id="leftAvatar"><circle cx="91" cy="91" r="52"/></clipPath>
      <clipPath id="rightAvatar"><circle cx="389" cy="91" r="52"/></clipPath>
      <filter id="soft"><feGaussianBlur stdDeviation="1.2"/></filter>
    </defs>
    <rect width="480" height="480" rx="24" fill="#fff"/>
    <circle cx="91" cy="91" r="57" fill="#fff" stroke="#9D9692" stroke-width="3"/>
    <image href="${targetAvatar}" x="39" y="39" width="104" height="104" clip-path="url(#leftAvatar)" preserveAspectRatio="xMidYMid slice"/>
    <circle cx="389" cy="91" r="57" fill="#fff" stroke="#9D9692" stroke-width="3"/>
    <image href="${senderAvatar}" x="337" y="39" width="104" height="104" clip-path="url(#rightAvatar)" preserveAspectRatio="xMidYMid slice"/>
    <text x="91" y="169" font-size="20" font-family="sans-serif" font-weight="700" text-anchor="middle" fill="#766B65">被草</text>
    <text x="389" y="169" font-size="20" font-family="sans-serif" font-weight="700" text-anchor="middle" fill="#766B65">草人</text>
    <ellipse cx="246" cy="414" rx="180" ry="20" fill="#EDEBE8"/>
    <g transform="translate(0 ${bob})">
      <path d="M330 336 C392 294 410 234 370 222 C344 214 340 254 319 267" fill="none" stroke="#D8D5D2" stroke-width="35" stroke-linecap="round"/>
      <path d="M330 336 C392 294 410 234 370 222 C344 214 340 254 319 267" fill="none" stroke="#F8F7F5" stroke-width="27" stroke-linecap="round"/>
      <ellipse cx="277" cy="354" rx="118" ry="74" fill="#F8F7F5" stroke="#8C8580" stroke-width="7"/>
      <ellipse cx="275" cy="365" rx="95" ry="51" fill="#fff" opacity=".8"/>
      <path d="M210 337 C174 314 135 324 120 356 C105 389 132 407 167 401 L239 389" fill="#F8F7F5" stroke="#8C8580" stroke-width="7" stroke-linejoin="round"/>
      <ellipse cx="343" cy="387" rx="39" ry="19" fill="#F7F5F2" stroke="#8C8580" stroke-width="6"/>
      <ellipse cx="235" cy="386" rx="35" ry="18" fill="#F7F5F2" stroke="#8C8580" stroke-width="6"/>
      <path d="M140 344 Q132 292 174 272 Q194 231 237 251 Q273 226 310 260 Q352 277 350 333 Q337 373 293 377 L181 376 Q145 370 140 344Z" fill="#F9F8F6" stroke="#8C8580" stroke-width="7"/>
      <path d="M156 296 Q116 266 143 244 Q163 229 187 253 Q207 273 194 298" fill="#FAF9F7" stroke="#8C8580" stroke-width="7"/>
      <path d="M151 314 Q177 297 199 318" fill="none" stroke="#C7C1BC" stroke-width="6" stroke-linecap="round"/>
      <ellipse cx="178" cy="334" rx="8" ry="6" fill="#554D49"/>
      <path d="M215 374 Q235 380 249 369" fill="none" stroke="#C6C0BA" stroke-width="5" stroke-linecap="round"/>
      <path d="M278 390 Q${300 + paw} 404 ${321 + paw} 390" fill="none" stroke="#8C8580" stroke-width="7" stroke-linecap="round"/>
    </g>
    <g transform="translate(0 ${tilt})">
      <path d="M30 390 Q25 350 51 331 Q65 311 100 319 Q131 313 153 342 Q165 367 151 410 L42 414Z" fill="#F3DFAF" stroke="#655B55" stroke-width="5"/>
      <path d="M47 356 Q50 315 91 317 Q132 314 145 353 L139 388 Q111 405 63 390Z" fill="#FFE9B8" stroke="#655B55" stroke-width="4"/>
      <path d="M55 351 Q73 335 86 350 M103 350 Q121 334 137 350" fill="none" stroke="#C6A978" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="76" cy="370" rx="15" ry="18" fill="#B79AE7" stroke="#51445B" stroke-width="4"/>
      <ellipse cx="121" cy="370" rx="15" ry="18" fill="#B79AE7" stroke="#51445B" stroke-width="4"/>
      <circle cx="80" cy="365" r="5" fill="#fff"/><circle cx="125" cy="365" r="5" fill="#fff"/>
      <ellipse cx="99" cy="389" rx="8" ry="6" fill="#EFA8A0"/>
      <path d="M90 401 Q100 392 110 401" fill="none" stroke="#745A60" stroke-width="4" stroke-linecap="round"/>
      <path d="M44 405 L25 425 L65 427 L79 414 M139 405 L157 427 L117 427 L108 413" fill="#6D8FC8" stroke="#4E5360" stroke-width="4" stroke-linejoin="round"/>
      <path d="M137 333 l8 -13 l8 13 l-8 10Z" fill="#6F9CEB" stroke="#4F5870" stroke-width="3"/>
      <path d="M18 296l-9 -20m27 17l2 -23" stroke="#E2B34F" stroke-width="7" stroke-linecap="round"/>
    </g>
    ${marks}
    <text x="240" y="463" font-size="18" font-family="sans-serif" fill="#A59B95" text-anchor="middle">草！</text>
  </svg>`;
}

export async function createGrassGif({ targetAvatarUrl, senderAvatarUrl }) {
  const [targetAvatar, senderAvatar] = await Promise.all([
    fetchAvatar(targetAvatarUrl),
    fetchAvatar(senderAvatarUrl)
  ]);
  const rawFrames = [];
  for (let frame = 0; frame < FRAME_COUNT; frame++) {
    const svg = Buffer.from(frameSvg(targetAvatar, senderAvatar, frame));
    const { data, info } = await sharp(svg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== WIDTH || info.height !== HEIGHT || info.channels !== 4) {
      throw new Error('Unexpected rendered GIF frame dimensions');
    }
    rawFrames.push(new Uint8Array(data));
  }
  const combined = new Uint8Array(rawFrames.reduce((sum, frame) => sum + frame.length, 0));
  let offset = 0;
  for (const frame of rawFrames) {
    combined.set(frame, offset);
    offset += frame.length;
  }
  const palette = quantize(combined, 256);
  const encoder = GIFEncoder();
  for (const frame of rawFrames) {
    const indexed = applyPalette(frame, palette);
    encoder.writeFrame(indexed, WIDTH, HEIGHT, {
      palette,
      delay: 150,
      repeat: 0,
      transparent: false
    });
  }
  encoder.finish();
  const directory = await mkdtemp(path.join(os.tmpdir(), 'qq-grass-gif-'));
  const outputPath = path.join(directory, randomUUID() + '.gif');
  await writeFile(outputPath, Buffer.from(encoder.bytes()));
  return { outputPath, cleanup: () => rm(directory, { recursive: true, force: true }) };
}
