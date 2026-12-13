import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../scripts/browser.mjs';

const W = 960, H = 600;
const out = fileURLToPath(new URL('../preview/clip.mp4', import.meta.url));
const scratch = await mkdtemp(path.join(tmpdir(), 'bit-by-bit-clip-'));
const SCENES = [
  { id: '1-3', pace: 700, hold: 1600 },
  { id: '2-1', pace: 420, hold: 1400 },
  { id: '8-3', pace: 650, hold: 1600 },
];

const browser = await launchBrowser({ headless: true });
let video;
try {
  const context = await browser.newContext({ viewport: { width: W, height: H }, colorScheme: 'light', recordVideo: { dir: scratch, size: { width: W, height: H } } });
  const started = Date.now();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(new URL('../index.html?test', import.meta.url).href);
  await page.waitForFunction(() => window.BB && BB.app);
  let begin = null;
  for (const { id, pace, hold } of SCENES) {
    await page.evaluate((id) => BB.app.api.open(id, { quiet: true }), id);
    await page.waitForTimeout(500);
    begin ??= (Date.now() - started) / 1000;
    for (let n = 0; n < 60; n++) {
      const playing = await page.evaluate(() => {
        const api = BB.app.api;
        if (api.state().status !== 'play') return false;
        api.act(api.hint().a);
        return true;
      });
      if (!playing) break;
      await page.waitForTimeout(pace);
    }
    await page.waitForSelector('#modal .card.win');
    await page.waitForTimeout(hold);
    await page.evaluate(() => BB.app.api.closeModal());
  }
  const end = (Date.now() - started) / 1000;
  video = page.video();
  await context.close();
  if (errors.length) throw new Error(`page errors while recording: ${errors.join('; ')}`);
  const raw = await video.path();
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', begin.toFixed(2), '-to', end.toFixed(2), '-i', raw,
    '-vf', 'fps=24', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '30', '-preset', 'slow',
    '-movflags', '+faststart', '-an', out], { stdio: 'inherit' });
  const { size } = await stat(out);
  console.log(`clip: ${path.relative(process.cwd(), out)}, ${(end - begin).toFixed(1)} s, ${Math.round(size / 1024)} KiB`);
} finally {
  await browser.close();
  await rm(scratch, { recursive: true, force: true });
}
