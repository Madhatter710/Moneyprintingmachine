import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync } from 'node:child_process';

const OUT = path.join(os.homedir(), 'storage', 'shared', 'Download');
const WORK = path.join(os.homedir(), 'OpenShorts', 'viral-edit');
fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(WORK, { recursive: true });

// Find the latest ocean video
const files = fs.readdirSync(OUT).filter(f => f.startsWith('ocean_horror_')).sort().reverse();
if (files.length === 0) throw new Error('No ocean_horror video found in Download folder.');
const INPUT = path.join(OUT, files[0]);
console.log(`🎬 Editing: ${files[0]}`);

const run = (cmd) => execSync(cmd, { stdio: 'inherit' });

// 1. Generate Bass Boom SFX (Low frequency sine wave)
console.log('🔊 Generating Bass Boom...');
const boom = path.join(WORK, 'boom.mp3');
run(`ffmpeg -y -f lavfi -i "sine=frequency=50:duration=1.0" -af "volume=1.5,afade=t=out:st=0.8:d=0.2" "${boom}"`);

// 2. Generate Captions (Simple burned-in text for now)
// We will create a simple ASS subtitle file
const subs = path.join(WORK, 'subs.ass');
const assContent = `[Script Info]
ScriptType: v4.00+
PlayResX: 720
PlayResY: 1280

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,40,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,3,0,2,10,10,100,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.50,0:00:02.50,Default,,0,0,0,,They say we know more about Mars...
Dialogue: 0,0:00:02.50,0:00:05.50,Default,,0,0,0,,...than our own ocean floor.
Dialogue: 0,0:00:05.50,0:00:08.50,Default,,0,0,0,,But something is waking up.
Dialogue: 0,0:00:08.50,0:00:11.00,Default,,0,0,0,,AND IT IS HUNGRY.`;
fs.writeFileSync(subs, assContent);

// 3. The Viral Edit (Trim + Bass Boom + Captions)
console.log('✂️  Trimming and adding impact...');
const FINAL = path.join(OUT, `ocean_viral_${Date.now()}.mp4`);

// Complex filter:
// - Trim video to 3 segments (2.5s, 3s, 3.5s)
// - Add subtitles
// - Add bass boom at 2.5s (when creature appears)
const filter = `
[0:v]trim=0:2.5,setpts=PTS-STARTPTS[v1];
[0:v]trim=2.5:5.5,setpts=PTS-STARTPTS[v2];
[0:v]trim=5.5:9.0,setpts=PTS-STARTPTS[v3];
[v1][v2][v3]concat=n=3:v=1:a=0[video];
[video]ass=${subs}[outv];
[1:a]adelay=2500|2500[boom];
[0:a][boom]amix=inputs=2:duration=first[outa]
`;

run(`ffmpeg -y -i "${INPUT}" -i "${boom}" -filter_complex "${filter}" -map "[outv]" -map "[outa]" -c:v libx264 -preset ultrafast -c:a aac "${FINAL}"`);

fs.chmodSync(FINAL, 0o666);
try { execSync(`termux-media-scan "${FINAL}"`, { stdio: 'ignore' }); } catch {}

console.log(`\n🔥 VIRAL EDIT COMPLETE: ${FINAL}`);
console.log(`   Play: termux-open "${FINAL}"`);
