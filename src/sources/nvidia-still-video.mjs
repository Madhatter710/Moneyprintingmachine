import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ffmpegPath } from '../media/ffmpeg.mjs';
const run = promisify(execFile);

/** "Video" from a still — same composition rules as compose/koubo.mjs renderSegment:
 *  full frame centred (subject never cropped) + 1.12x blurred backdrop drifting slowly. */
function dims(opts) {
  const ratio = String(opts.ratio || '9:16');
  const r = String(opts.resolution || '720p').toLowerCase();
  const short = r.includes('1080') ? 1080 : r.includes('2k') ? 1440 : 720;
  const even = (n) => Math.round(n / 2) * 2;
  if (ratio === '1:1') return { W: short, H: short };
  if (ratio === '16:9') return { W: even(short * 16 / 9), H: short };
  return { W: short, H: even(short * 16 / 9) };
}

/** Motion rules are meaningless for a still, and brand names trip the image guardrail. */
function stillPrompt(p) {
  let s = String(p || '');
  s = s.replace(/【[^】]*(Camera Movement|运镜|相机)[^】]*】[\s\S]*?(?=【|$)/gi, ' ');
  s = s.replace(/\[[^\]]*Camera Movement[^\]]*\][\s\S]*?(?=\[|$)/gi, ' ');
  s = s.replace(/[【\[][^】\]]*[】\]]/g, ' ');
  s = s.replace(/Panavision|Panaflex|Kodak\s*\d*|Arri\s*Alexa\s*\d*|C-series/gi, 'cinema');
  const keep = s.split(/[\n;.;。；]+/)
    .map((x) => x.trim()).filter(Boolean)
    .filter((x) => !/camera|handheld|pull(?:s|ing)? back|pan(?:s|ning)?|rotat|micro-shake|seconds? later|zoom/i.test(x));
  const out = keep.join(', ').replace(/\s+/g, ' ').trim();
  return (out || String(p || '')).slice(0, 1200);
}

export async function generateNvidiaStillVideo(prompt, opts = {}, onNotice = () => {}) {
  const { W, H } = dims(opts);
  const D = Math.min(15, Math.max(2, Number(opts.duration) || 4));
  const fps = Number(opts.fps) || 30;
  const dir = path.join(os.tmpdir(), 'openshorts-stillvideo');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = Date.now();

  const isKeyframe = /keyframe/i.test(String(opts.image_name || ''));
  const reuse = opts.image_bytes?.length && (isKeyframe || process.env.OPENSHORTS_STILL_REUSE === '1');
  let img;
  if (reuse) {
    const b = opts.image_bytes;
    img = path.join(dir, `frame_${stamp}.${b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : 'png'}`);
    fs.writeFileSync(img, b);
    onNotice(`🖼 reusing keyframe ${opts.image_name || ''} (${(b.length / 1024).toFixed(0)}KB) — no image call`);
  } else {
    if (opts.image_bytes?.length) onNotice('ℹ️ supplied frame is the character portrait — generating a scene still instead so the 3 shots differ');
    const { generateNvidiaImage } = await import('./nvidia-image.mjs');
    const r = await generateNvidiaImage(stillPrompt(prompt), { outDir: dir, log: onNotice });
    img = r.file;
  }

  const out = path.join(dir, `clip_${stamp}.mp4`);
  const bgW = Math.round(W * 1.12), bgH = Math.round(H * 1.12);
  const smW = Math.max(8, Math.round(bgW / 6)), smH = Math.max(8, Math.round(bgH / 6));
  const dx = (0.06 * W).toFixed(2), dy = (0.03 * H).toFixed(2);
  const sign = opts.panReverse ? -1 : 1;
  const fc = [
    `[0:v]scale=${smW}:${smH}:force_original_aspect_ratio=increase,crop=${smW}:${smH},` +
      `scale=${bgW}:${bgH}:flags=bilinear,` +
      `crop=${W}:${H}:x='(iw-ow)/2+${sign}*${dx}*(t/${D})':y='(ih-oh)/2+${sign}*${dy}*(t/${D})'[bg]`,
    `[0:v]scale=${W}:${H}:force_original_aspect_ratio=decrease[fg]`,
    `[bg][fg]overlay=(W-w)/2:(H-h)/2,format=yuv420p[v]`,
  ].join(';');

  onNotice(`🎞 still→motion ${W}x${H} · ${D}s · ${fps}fps (local ffmpeg, free)`);
  await run(ffmpegPath(), [
    '-hide_banner', '-loglevel', 'error', '-y', '-loop', '1', '-i', img,
    '-filter_complex', fc, '-map', '[v]', '-t', String(D), '-r', String(fps),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out,
  ], { maxBuffer: 32 * 1024 * 1024 });

  const buffer = fs.readFileSync(out);
  onNotice(`✅ clip ${(buffer.length / 1048576).toFixed(2)}MB → ${path.basename(out)}`);
  return { buffer, url: out, file: out, path: out, mime: 'video/mp4', taskId: `nvidia-still-${stamp.toString(36)}`, seconds: D };
}
