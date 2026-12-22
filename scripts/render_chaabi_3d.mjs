#!/usr/bin/env node
/**
 * Headless Three.js 3D renderer for Chaabi horror reel.
 * Serves the Vite-built dist/ bundle locally, launches Playwright Chromium
 * with SwiftShader WebGL, renders every 3D frame deterministically via
 * window.__chaabiRender, and pipes MJPEG frames straight into ffmpeg to
 * produce a crisp 1080x1920 MP4 with mixed edge-tts audio & Hinglish captions.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
function getArg(name) {
  const idx = args.indexOf(name);
  if (idx === -1 || idx + 1 >= args.length) {
    throw new Error(`Missing required argument: ${name}`);
  }
  return args[idx + 1];
}

const timelinePath = path.resolve(getArg('--timeline'));
const audioPath = path.resolve(getArg('--audio'));
const assPath = path.resolve(getArg('--ass'));
const outMp4 = path.resolve(getArg('--out'));
const distDir = path.resolve(process.cwd(), 'dist');

if (!fs.existsSync(distDir)) {
  throw new Error(`dist/ not found at ${distDir}. Run 'npm run build' first.`);
}

const timeline = JSON.parse(fs.readFileSync(timelinePath, 'utf8'));
const fps = timeline.fps || 24;
const totalDuration = Number(timeline.totalDuration);
const segments = timeline.segments;
const totalFrames = Math.ceil(totalDuration * fps);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let filePath = path.join(rootDir, decodeURIComponent(reqUrl.pathname));
      if (filePath.endsWith(path.sep) || !path.extname(filePath)) {
        filePath = path.join(rootDir, 'index.html');
      }
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath)) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function findSegment(t) {
  for (let i = 0; i < segments.length; i++) {
    if (t < segments[i].shotEnd) return segments[i];
  }
  return segments[segments.length - 1];
}

function writeWithBackpressure(stream, buffer) {
  return new Promise((resolve, reject) => {
    const ok = stream.write(buffer, (err) => {
      if (err) reject(err);
    });
    if (ok) {
      resolve();
    } else {
      stream.once('drain', resolve);
      stream.once('error', reject);
    }
  });
}

async function main() {
  console.log(`Rendering ${totalFrames} 3D frames (${totalDuration.toFixed(2)}s @ ${fps} fps)...`);
  const { server, port } = await startStaticServer(distDir);
  let browser = null;

  const assDir = path.dirname(assPath);
  const assFile = path.basename(assPath);

  // Build ffmpeg command: MJPEG frames from stdin + WAV audio + upscale 1080x1920 + vignette + Hinglish ASS captions
  const vf = [
    'scale=1080:1920:flags=lanczos',
    'eq=contrast=1.06:saturation=0.95',
    'vignette=PI/4.6',
    `ass=${assFile}`,
  ].join(',');

  const ffmpegArgs = [
    '-y',
    '-loglevel', 'error',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(fps),
    '-i', '-',
    '-i', audioPath,
    '-vf', vf,
    '-map', '0:v:0',
    '-map', '1:a:0',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '19',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', '44100',
    '-ac', '2',
    '-shortest',
    '-movflags', '+faststart',
    outMp4,
  ];

  const ffmpeg = spawn('ffmpeg', ffmpegArgs, {
    cwd: assDir,
    stdio: ['pipe', 'ignore', 'pipe'],
  });

  let ffmpegErr = '';
  ffmpeg.stderr.on('data', (chunk) => {
    ffmpegErr += chunk.toString();
  });

  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--use-gl=angle',
        '--use-angle=swiftshader-webgl',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
      ],
    });

    const page = await browser.newPage({
      viewport: { width: 720, height: 1280 },
      deviceScaleFactor: 1,
    });

    page.on('pageerror', (err) => {
      console.error('Browser pageerror:', err.message);
    });

    const url = `http://127.0.0.1:${port}/?render=1`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => Boolean(window.__chaabiRender && window.__chaabiRender.ready), {
      timeout: 60000,
    });

    let lastPct = -1;
    const tStart = Date.now();

    for (let fi = 0; fi < totalFrames; fi++) {
      const t = fi / fps;
      const seg = findSegment(t);
      const span = Math.max(0.1, seg.shotEnd - seg.shotStart);
      const localProgress = Math.max(0, Math.min(1, (t - seg.shotStart) / span));

      // Render exact 3D frame and grab JPEG data URL from the WebGL canvas
      const dataUrl = await page.evaluate(
        ({ shot, lp, gt }) => {
          window.__chaabiRender.renderFrame(shot, lp, gt);
          const canvas = document.querySelector('canvas');
          return canvas.toDataURL('image/jpeg', 0.9);
        },
        { shot: seg.shot, lp: localProgress, gt: t }
      );

      const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      const jpgBuf = Buffer.from(base64, 'base64');
      await writeWithBackpressure(ffmpeg.stdin, jpgBuf);

      const pct = Math.floor(((fi + 1) / totalFrames) * 100);
      if (pct >= lastPct + 10 || fi === totalFrames - 1) {
        lastPct = pct;
        const elapsed = ((Date.now() - tStart) / 1000).toFixed(1);
        console.log(`  [3D Render] ${pct}% (${fi + 1}/${totalFrames} frames, ${elapsed}s elapsed)`);
      }
    }

    ffmpeg.stdin.end();
    const exitCode = await new Promise((resolve) => ffmpeg.on('close', resolve));
    if (exitCode !== 0) {
      throw new Error(`ffmpeg failed (exit ${exitCode}):\n${ffmpegErr}`);
    }
    console.log(`3D MP4 encode complete: ${outMp4}`);
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
