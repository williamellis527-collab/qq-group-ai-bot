import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { createGrassGif } from '../src/grass-gif.js';

let server;
let avatarUrl;
let avatarPng;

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

test('composites both avatars into the original 39-frame looping GIF template', async () => {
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

    // Assert the two face centers contain the supplied avatar color, not the original template faces.
    const firstFrame = await sharp(bytes, { animated: true, page: 0 }).extract({ left: 66, top: 232, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
    const secondFrame = await sharp(bytes, { animated: true, page: 0 }).extract({ left: 166, top: 67, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
    for (const pixel of [firstFrame, secondFrame]) {
      assert.ok(Math.abs(pixel[0] - 217) < 30, `avatar red channel mismatch: ${pixel[0]}`);
      assert.ok(Math.abs(pixel[1] - 183) < 30, `avatar green channel mismatch: ${pixel[1]}`);
      assert.ok(Math.abs(pixel[2] - 245) < 30, `avatar blue channel mismatch: ${pixel[2]}`);
    }
  } finally {
    await generated.cleanup();
  }
});
