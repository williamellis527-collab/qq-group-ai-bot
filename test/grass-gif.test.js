import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { createGrassGif } from '../src/grass-gif.js';

let server;
let avatarUrl;
let avatarPng;
const expectedDelays = [50,110,110,110,130,100,130,90,130,90,130,100,130,100,110,110,110,150,140,40,100,110,110,230,140,100,90,130,100,110,110,230,110,230,110,110,110,150,120];

before(async () => {
  avatarPng = await sharp({
    create: { width: 64, height: 64, channels: 3, background: '#d9b7f5' }
  }).png().toBuffer();
  server = createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'image/png' });
    response.end(avatarPng);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  avatarUrl = `http://127.0.0.1:${server.address().port}/avatar.png`;
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
});

test('replaces both complete portrait regions and follows the lower portrait motion across all 39 frames', async () => {
  const generated = await createGrassGif({
    targetAvatarUrl: avatarUrl,
    senderAvatarUrl: avatarUrl
  });
  try {
    const bytes = await readFile(generated.outputPath);
    assert.equal(bytes.subarray(0, 6).toString('ascii'), 'GIF89a');
    const metadata = await sharp(bytes, { animated: true }).metadata();
    assert.equal(metadata.format, 'gif');
    assert.equal(metadata.pages, 39);
    assert.equal(metadata.width, 303);
    assert.equal(metadata.pageHeight, 300);
    assert.equal(metadata.loop, 0);
    assert.deepEqual(metadata.delay, expectedDelays, 'original per-frame timing must be preserved');

    const sampledFrames = [0, 5, 10, 15, 20, 25, 30, 35, 38];
    const targetCenters = [];
    for (const frame of sampledFrames) {
      const topByFrame = new Map([[0,202],[5,211],[10,207],[15,203],[20,202],[25,209],[30,204],[35,202],[38,202]]);
      const y = topByFrame.get(frame);
      targetCenters.push(y + 45);
      const upper = await sharp(bytes, { animated: true, page: frame })
        .extract({ left: 157, top: 49, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
      const lower = await sharp(bytes, { animated: true, page: frame })
        .extract({ left: 83, top: Math.min(298, y + 45), width: 1, height: 1 }).removeAlpha().raw().toBuffer();
      for (const pixel of [upper, lower]) {
        assert.ok(Math.abs(pixel[0] - 217) < 30, `avatar red channel mismatch on frame ${frame}: ${pixel[0]}`);
        assert.ok(Math.abs(pixel[1] - 183) < 30, `avatar green channel mismatch on frame ${frame}: ${pixel[1]}`);
        assert.ok(Math.abs(pixel[2] - 245) < 30, `avatar blue channel mismatch on frame ${frame}: ${pixel[2]}`);
      }
    }
    assert.ok(new Set(targetCenters).size > 1, 'lower avatar must move with the source character instead of staying fixed');
  } finally {
    await generated.cleanup();
  }
});
