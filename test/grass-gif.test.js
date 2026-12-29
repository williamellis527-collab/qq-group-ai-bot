import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { copyFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { createGrassGif } from '../src/grass-gif.js';

const TEMPLATE_URL = 'https://d2ol7oe51mr4n9.cloudfront.net/user_3O29m36i4J05TR02Nf8ODMb6CQN/4da6a761-dcc0-44f5-8e95-938cb309772f.gif';
const expectedDelays = [50,110,110,110,130,100,130,90,130,90,130,100,130,100,110,110,110,150,140,40,100,110,110,230,140,100,90,130,100,110,110,230,110,230,110,110,110,150,120];
const senderLeftByFrame = [112,134,112,134,112,121,112,121,112,121,134,112,134,112,134,112,121,134,112,121,112,134,112,134,121,134,121,134,121,134,112,134,121,112,134,121,134,112,121];
const targetTrack = [
  { frame: 0, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 1, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 2, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 3, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 4, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 5, left: 23, top: 172, width: 124, height: 90, angle: 0 },
  { frame: 6, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 7, left: 23, top: 172, width: 124, height: 90, angle: 0 },
  { frame: 8, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 9, left: 23, top: 172, width: 124, height: 90, angle: 0 },
  { frame: 10, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 11, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 12, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 13, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 14, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 15, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 16, left: 23, top: 172, width: 124, height: 90, angle: 0 },
  { frame: 17, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 18, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 19, left: 23, top: 172, width: 124, height: 90, angle: 0 },
  { frame: 20, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 21, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 22, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 23, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 24, left: 23, top: 172, width: 124, height: 90, angle: 0 },
  { frame: 25, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 26, left: 23, top: 172, width: 124, height: 90, angle: 0 },
  { frame: 27, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 28, left: 23, top: 172, width: 124, height: 90, angle: 0 },
  { frame: 29, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 30, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 31, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 32, left: 23, top: 172, width: 124, height: 90, angle: 0 },
  { frame: 33, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 34, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 35, left: 23, top: 172, width: 124, height: 90, angle: 0 },
  { frame: 36, left: 23, top: 179, width: 124, height: 90, angle: 0 },
  { frame: 37, left: 23, top: 183, width: 124, height: 90, angle: 0 },
  { frame: 38, left: 23, top: 172, width: 124, height: 90, angle: 0 }
];

let server;
let targetUrl;
let senderUrl;
let targetPng;
let senderPng;

function trackAt(frame) {
  const right = targetTrack.findIndex(point => point.frame >= frame);
  if (right <= 0) return targetTrack[Math.max(0, right)];
  const a = targetTrack[right - 1];
  const b = targetTrack[right];
  const t = (frame - a.frame) / (b.frame - a.frame);
  const mix = key => a[key] + (b[key] - a[key]) * t;
  return {
    left: Math.round(mix('left')), top: Math.round(mix('top')),
    width: Math.round(mix('width')), height: Math.round(mix('height')),
    angle: mix('angle')
  };
}

function nearColor(pixel, expected, tolerance = 28) {
  return pixel.every((channel, index) => Math.abs(channel - expected[index]) <= tolerance);
}

function insideRoundedRect(x, y, left, top, width, height, radius = 18, inset = 0) {
  const halfWidth = width / 2 - inset;
  const halfHeight = height / 2 - inset;
  const cornerRadius = Math.max(0, radius - inset);
  const dx = Math.max(Math.abs(x - (left + width / 2)) - (halfWidth - cornerRadius), 0);
  const dy = Math.max(Math.abs(y - (top + height / 2)) - (halfHeight - cornerRadius), 0);
  return dx * dx + dy * dy <= cornerRadius * cornerRadius;
}

function rawPixel(raw, width, frame, x, y) {
  const offset = ((frame * 300 + y) * width + x) * 3;
  return raw.subarray(offset, offset + 3);
}

before(async () => {
  targetPng = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#19d36b' } }).png().toBuffer();
  senderPng = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#ff8a24' } }).png().toBuffer();
  server = createServer((request, response) => {
    const isSender = request.url === '/sender.png';
    response.writeHead(200, { 'content-type': 'image/png' });
    response.end(isSender ? senderPng : targetPng);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  targetUrl = origin + '/target.png';
  senderUrl = origin + '/sender.png';
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
});

test('replaces both portrait interiors on every frame and preserves the original animation structure', async () => {
  const generated = await createGrassGif({ targetAvatarUrl: targetUrl, senderAvatarUrl: senderUrl });
  try {
    const outputBytes = await readFile(generated.outputPath);
    assert.equal(outputBytes.subarray(0, 6).toString('ascii'), 'GIF89a');
    const outputMeta = await sharp(outputBytes, { animated: true }).metadata();
    assert.equal(outputMeta.format, 'gif');
    assert.equal(outputMeta.pages, 39);
    assert.equal(outputMeta.width, 303);
    assert.equal(outputMeta.pageHeight, 300);
    assert.equal(outputMeta.loop, 0);
    assert.deepEqual(outputMeta.delay, expectedDelays, 'the original per-frame delays must be retained');

    const templateResponse = await fetch(TEMPLATE_URL, { signal: AbortSignal.timeout(15000) });
    assert.equal(templateResponse.ok, true, 'the original template must remain fetchable for regression comparison');
    const templateBytes = Buffer.from(await templateResponse.arrayBuffer());
    if (process.env.RUNNER_TEMP) {
      await copyFile(generated.outputPath, path.join(process.env.RUNNER_TEMP, 'grass-gif-output.gif'));
      const sourcePath = path.join(process.env.RUNNER_TEMP, 'grass-gif-source.gif');
      await import('node:fs/promises').then(fs => fs.writeFile(sourcePath, templateBytes));
    }
    const [sourceRaw, outputRaw] = await Promise.all([
      sharp(templateBytes, { animated: true }).removeAlpha().raw().toBuffer(),
      sharp(outputBytes, { animated: true }).removeAlpha().raw().toBuffer()
    ]);

    const targetCenters = [];
    let outsideDifference = 0;
    let outsideSamples = 0;
    let outsideChanged = 0;

    for (let frame = 0; frame < 39; frame += 1) {
      const point = trackAt(frame);
      const senderCenter = { x: senderLeftByFrame[frame] + 62, y: 76 };
      const cx = point.left + point.width / 2;
      const cy = point.top + point.height / 2;
      targetCenters.push(Math.round(cy));

      // Verify the whole opaque interior of both masks, not a few selected pixels.
      // The normalized inner ellipse/circle avoids only the antialiased outer edge.
      const senderRadius = 61;
      const radians = point.angle * Math.PI / 180;
      const cos = Math.cos(radians);
      const sin = Math.sin(radians);
      for (let y = 0; y < 300; y += 1) {
        for (let x = 0; x < 303; x += 1) {
          const sdx = x - senderCenter.x;
          const sdy = y - senderCenter.y;
          const inSenderCore = (sdx * sdx + sdy * sdy) / (senderRadius * senderRadius) <= 0.62;
          if (inSenderCore) {
            const sender = rawPixel(outputRaw, 303, frame, x, y);
            assert.ok(nearColor(sender, [255,138,36]), `sender portrait residual at frame ${frame}, pixel ${x},${y}: ${[...sender]}`);
          }

          const inTargetCore = insideRoundedRect(x, y, point.left, point.top, point.width, point.height, 18, 2);
          if (inTargetCore) {
            const target = rawPixel(outputRaw, 303, frame, x, y);
            assert.ok(nearColor(target, [25,211,107]), `target portrait residual at frame ${frame}, pixel ${x},${y}: ${[...target]}`);
          }

          // Only pixels covered by an actual opaque avatar mask are allowed to change.
          const inSenderMask = (sdx * sdx + sdy * sdy) / (senderRadius * senderRadius) <= 1;
          const inTargetMask = insideRoundedRect(x, y, point.left, point.top, point.width, point.height, 18, 0);
          if (inSenderMask || inTargetMask) continue;
          const source = rawPixel(sourceRaw, 303, frame, x, y);
          const output = rawPixel(outputRaw, 303, frame, x, y);
          const difference = Math.abs(source[0] - output[0]) + Math.abs(source[1] - output[1]) + Math.abs(source[2] - output[2]);
          outsideDifference += difference;
          outsideSamples += 1;
          if (difference > 18) outsideChanged += 1;
        }
      }
    }

    const meanOutsideRgbDifference = outsideDifference / Math.max(1, outsideSamples);
    const materiallyChangedOutsidePercent = outsideChanged / Math.max(1, outsideSamples) * 100;
    console.log(`Outside portrait regions: mean RGB difference=${meanOutsideRgbDifference.toFixed(3)}, pixels >18 delta=${materiallyChangedOutsidePercent.toFixed(4)}%`);
    assert.ok(new Set(targetCenters).size > 1, 'lower portrait position must change over the animation');
    assert.ok(meanOutsideRgbDifference <= 8, `pixels outside portrait regions changed too much (mean RGB delta ${meanOutsideRgbDifference.toFixed(3)})`);
    assert.ok(materiallyChangedOutsidePercent <= 1.0, `too many pixels outside portrait regions changed (${materiallyChangedOutsidePercent.toFixed(4)}%)`);
  } finally {
    await generated.cleanup();
  }
});
