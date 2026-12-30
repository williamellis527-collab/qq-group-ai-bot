import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { createGrassMp4 } from '../src/grass-video.js';

const execFileAsync = promisify(execFile);

test('converts a GIF into a valid MP4 video container', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'grass-video-test-'));
  let generated;
  try {
    const gifPath = path.join(directory, 'source.gif');
    const gif = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#e45b8a' } }).gif().toBuffer();
    await writeFile(gifPath, gif);
    generated = await createGrassMp4(gifPath);
    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height',
      '-of', 'csv=p=0', generated.outputPath
    ]);
    assert.match(stdout.trim(), /^h264,64,64$/);
  } finally {
    await generated?.cleanup?.();
    await rm(directory, { recursive: true, force: true });
  }
});
