import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync } from 'node:child_process';

const ROOT = process.env.OPENSHORTS_ROOT || process.cwd();
const TEST_DIR = path.join(os.homedir(), 'OpenShorts', 'test-nvidia');
const OUT_DIR  = path.join(os.homedir(), 'storage', 'shared', 'Download');
fs.mkdirSync(TEST_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const { generateNvidiaStillVideo } = await import(
  'file://' + path.join(ROOT, 'src', 'sources', 'nvidia-still-video.mjs'));

const prompts = [
  'A majestic phoenix made of fire and light rising from a pile of ashes in a dark volcanic crater, embers floating, epic fantasy, cinematic lighting',
  'Close-up of the phoenix\'s fiery eye, intense and wise, detailed feathers glowing with inner heat, macro shot, dramatic lighting',
  'The phoenix spreading its massive wings wide, unleashing a wave of golden fire, soaring into a stormy sky, epic scale, dynamic pose',
];

const withTimeout = (p, ms, label) => Promise.race([
  p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${label} timed out ${ms / 1000}s`)), ms))]);

const clips = [];
try {
  for (let i = 0; i < prompts.length; i++) {
    if (i > 0) { console.log('    12s cooldown (rate-limit guard)...'); await new Promise((r) => setTimeout(r, 12000)); }
    console.log(`\n🎬 Clip ${i + 1}/${prompts.length}: ${prompts[i].slice(0, 52)}...`);
    let captured = null;
    const log = (m) => { console.log('   ' + m); const mm = String(m).match(/→\s*([^\s]+\.mp4)/); if (mm) captured = mm[1]; };
    const r = await withTimeout(
      generateNvidiaStillVideo(prompts[i], { outDir: TEST_DIR, model: 'klein4', duration: 5, resolution: '720p' }, log),
      90000, `clip ${i + 1}`);
    
    let clipPath = null;
    if (r && r.buffer) {
      clipPath = path.join(TEST_DIR, `clip_phoenix_${i}.mp4`);
      fs.writeFileSync(clipPath, r.buffer);
      console.log(`   ✅ Wrote buffer to disk: ${path.basename(clipPath)} (${(r.buffer.length / 1024).toFixed(0)} KB)`);
    } else {
      console.error(`   ❌ No buffer returned. Keys: ${JSON.stringify(Object.keys(r || {}))}`);
      continue;
    }
    clips.push(clipPath);
  }

  if (!clips.length) throw new Error('no clips resolved');

  console.log('\n Stitching ' + clips.length + ' clip(s)...');
  const finalOut = path.join(OUT_DIR, `phoenix-video-${Date.now()}.mp4`);
  const list = path.join(TEST_DIR, 'concat.txt');
  fs.writeFileSync(list, clips.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n') + '\n');
  
  execSync(`ffmpeg -y -f concat -safe 0 -i "${list}" -vf "scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1" -c:v libx264 -preset ultrafast -pix_fmt yuv420p -r 30 "${finalOut}"`, { stdio: 'inherit' });
  
  fs.chmodSync(finalOut, 0o666);
  try { execSync(`termux-media-scan "${finalOut}"`, { stdio: 'ignore' }); } catch {}
  console.log(`\n🎉 PASS — Silent video created: ${finalOut}`);
  console.log(`   Next step: Add audio to this file.`);
} catch (e) {
  console.error(`\n💥 FAIL: ${e.message}`);
}
