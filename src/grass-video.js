import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const execFileAsync = promisify(execFile);

/** Convert a generated reaction GIF into an MP4 for an opt-in QQ video-message test. */
export async function createGrassMp4(gifPath) {
  if (typeof gifPath !== 'string' || !gifPath.endsWith('.gif')) {
    throw new Error('A generated GIF path is required for video conversion');
  }
  const directory = await mkdtemp(path.join(os.tmpdir(), 'qq-grass-video-'));
  const outputPath = path.join(directory, 'grass-reaction.mp4');
  try {
    await execFileAsync('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y', '-i', gifPath,
      '-an', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-fps_mode', 'vfr', '-c:v', 'libx264', '-preset', 'ultrafast',
      '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outputPath
    ], { timeout: 120000, maxBuffer: 1024 * 1024 });
    const info = await stat(outputPath);
    const bytes = await readFile(outputPath);
    if (info.size < 1024 || bytes.subarray(4, 8).toString('ascii') !== 'ftyp') {
      throw new Error('FFmpeg did not produce a valid MP4 container');
    }
    return { outputPath, cleanup: () => rm(directory, { recursive: true, force: true }) };
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}
