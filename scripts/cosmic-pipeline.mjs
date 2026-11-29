import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync } from 'node:child_process';

const ROOT = process.env.OPENSHORTS_ROOT || process.cwd();
const WORK = path.join(os.homedir(), 'OpenShorts', 'cosmic-run');
const OUT  = path.join(os.homedir(), 'storage', 'shared', 'Download');
fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(WORK, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const { generateNvidiaStillVideo } = await import(
  'file://' + path.join(ROOT, 'src', 'sources', 'nvidia-still-video.mjs'));

// VIRAL PROMPTS: Cosmic scale, high contrast, existential dread.
const PROMPTS = [
  'A view from space showing Earth, but a massive dark shadow is slowly creeping over the Pacific ocean, ominous, cinematic, 8k, photorealistic',
  'A colossal rogue planet made of dark rock and fire looming in space, eclipsing the bright sun, terrifying scale, cosmic horror, hyper-detailed, lens flare',
  'People in a modern city street looking up in terror at a sky filled with falling meteors and red fire, chaotic, cinematic lighting, masterpiece, 9:16 aspect ratio',
];

// VIRAL SCRIPT: Urgent, mysterious, high retention.
const SCRIPT_TEXT = "NASA just found something hiding in the dark. A rogue planet, three times the size of Earth, is heading straight for us. And it will be here... sooner than you think.";
const VOICE = "en-US-GuyNeural"; 

const run = (cmd, silent = false) => {
  try { return execSync(cmd, silent ? { stdio: ['ignore','pipe','pipe'] } : { stdio: 'inherit' }); }
  catch (e) { if (!silent) console.error('cmd fail:', cmd); throw e; }
};
const dur = (f) => parseFloat(run(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${f}"`, true).toString().trim());

// ── 1. Generate clips WITH retry ──
const clips = [];
for (let i = 0; i < PROMPTS.length; i++) {
  if (i > 0) { console.log('   ⏳ 12s cooldown...'); await new Promise(r => setTimeout(r, 12000)); }
  let got = null;
  for (let attempt = 1; attempt <= 3 && !got; attempt++) {
    console.log(`\n🎬 Shot ${i+1} attempt ${attempt}/3`);
    try {
      const r = await Promise.race([
        generateNvidiaStillVideo(PROMPTS[i], { outDir: WORK, model: 'klein4', duration: 5, resolution: '720p' }, m => console.log('   '+m)),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout 90s')), 90000)),
      ]);
      if (r && r.buffer) {
        got = path.join(WORK, `shot_${i}.mp4`);
        fs.writeFileSync(got, r.buffer);
        console.log(`   ✅ ${path.basename(got)} (${(r.buffer.length/1024).toFixed(0)}KB)`);
      }
    } catch (e) { console.warn(`   ⚠️ attempt failed: ${e.message}`); await new Promise(r => setTimeout(r, 8000)); }
  }
  if (!got) throw new Error(`Shot ${i+1} failed after 3 retries — aborting.`);
  clips.push(got);
}
if (clips.length !== 3) throw new Error(`expected 3 clips, have ${clips.length}`);

// ── 2. Stitch silent base ──
console.log('\n🧵 Stitching 3 clips...');
const silent = path.join(WORK, 'silent.mp4');
fs.writeFileSync(path.join(WORK,'list.txt'), clips.map(f=>`file '${f}'`).join('\n')+'\n');
run(`ffmpeg -y -f concat -safe 0 -i "${path.join(WORK,'list.txt')}" -vf "scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1" -c:v libx264 -preset ultrafast -pix_fmt yuv420p -r 30 "${silent}"`);

// ── 3. Audio: voice + music + sfx (Deep Space Rumble SFX) ──
console.log('🎙️ Voiceover...');
const voice = path.join(WORK,'voice.mp3');
run(`edge-tts --text "${SCRIPT_TEXT}" --voice ${VOICE} --write-media "${voice}"`);

const music = path.join(WORK,'music.mp3');
try { run(`curl -L -o "${music}" "https://files.freemusicarchive.org/storage-freemusicarchive-org/music/no_curator/Tours/Enthusiast/Tours_-_01_-_Enthusiast.mp3"`, true); }
catch { run(`ffmpeg -y -f lavfi -i anullsrc=r=44100:cl=mono -t 15 -c:a libmp3lame "${music}"`); }

// Deep Space Rumble SFX: Very low frequency (30Hz) sine wave, long duration
const sfx = path.join(WORK,'rumble.mp3');
run(`ffmpeg -y -f lavfi -i "sine=frequency=30:duration=2.0" -af "volume=1.2,afade=t=in:st=0:d=0.5,afade=t=out:st=1.5:d=0.5" "${sfx}"`);

const vd = dur(voice), t = (vd/2.2).toFixed(2); // Rumble hits when the rogue planet appears
const fc = `[1:a]volume=1.2[voice];[2:a]aloop=loop=-1:size=2M[ml];[ml]atrim=0:${vd},asetpts=PTS-STARTPTS[mt];[mt]volume=0.12[mm];[voice][mm]amix=inputs=2:duration=first:dropout_transition=2[mx];[3:a]adelay=${t*1000}|${t*1000}[sd];[mx][sd]amix=inputs=2:duration=first[aout]`;

const final = path.join(OUT, `cosmic_dread_${Date.now()}.mp4`);
run(`ffmpeg -y -i "${silent}" -i "${voice}" -i "${music}" -i "${sfx}" -filter_complex "${fc}" -map 0:v -map "[aout]" -c:v copy -c:a aac -b:a 192k "${final}"`);
fs.chmodSync(final, 0o666);
try { run(`termux-media-scan "${final}"`, true); } catch {}

console.log(`\n🎉 DONE — 3 shots + urgent voice + ominous music + deep rumble`);
console.log(`   ${final}`);
console.log(`   Play: termux-open "${final}"`);
