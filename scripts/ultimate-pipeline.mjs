#!/usr/bin/env node
/**
 * ULTIMATE PIPELINE — all 10 retention upgrades in one file.
 * Run from repo root:  node scripts/ultimate-pipeline.mjs "your topic"
 *                      node scripts/ultimate-pipeline.mjs scout
 *                      node scripts/ultimate-pipeline.mjs          (auto-pick from bank)
 * Env knobs: ULTIMATE_SKIP_VISION=1  ULTIMATE_VOICE=en-US-GuyNeural  SERIES_NAME="GHOST FILES"
 * NOTE: adapters still contain hardcoded nvapi keys — rotate them and move to env vars.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const ROOT = process.env.OPENSHORTS_ROOT || process.cwd();
const HOME = os.homedir();
const WORK = path.join(HOME, 'OpenShorts', 'ultimate-run');
const META = path.join(HOME, 'OpenShorts', 'ultimate');
const OUT  = path.join(HOME, 'storage', 'shared', 'Download');
for (const d of [WORK, META, OUT]) fs.mkdirSync(d, { recursive: true });
fs.rmSync(WORK, { recursive: true, force: true }); fs.mkdirSync(WORK, { recursive: true });

const { generateNvidiaText }      = await import('file://' + path.join(ROOT, 'src/sources/nvidia-text.mjs'));
const { generateNvidiaImage }     = await import('file://' + path.join(ROOT, 'src/sources/nvidia-image.mjs'));
const { generateNvidiaStillVideo }= await import('file://' + path.join(ROOT, 'src/sources/nvidia-still-video.mjs'));
const { nvidiaVision }            = await import('file://' + path.join(ROOT, 'src/sources/nvidia-vision.mjs'));

const VOICE = process.env.ULTIMATE_VOICE || 'en-US-GuyNeural';
const SERIES = process.env.SERIES_NAME || 'GHOST FILES';
let visionOn = process.env.ULTIMATE_SKIP_VISION !== '1';
const MUSIC_URL = 'https://files.freemusicarchive.org/storage-freemusicarchive-org/music/no_curator/Tours/Enthusiast/Tours_-_01_-_Enthusiast.mp3';

// ── safe exec (no shell injection) ─────────────────────────────────────────
const ff  = (args) => execFileSync('ffmpeg', ['-hide_banner','-loglevel','error','-y',...args], { stdio: ['ignore','pipe','pipe'], maxBuffer: 64*1024*1024 });
const probe = (f) => parseFloat(execFileSync('ffprobe', ['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1', f], { encoding: 'utf8' }).trim());
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function withTimeout(p, ms, label) {
  let t; const guard = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${label} timeout ${ms/1000}s`)), ms); });
  return Promise.race([p, guard]).finally(() => clearTimeout(t));
}
async function retry(fn, n, label) {
  let last;
  for (let i = 1; i <= n; i++) {
    try { return await fn(i); }
    catch (e) { last = e; console.log(`   ⚠️ ${label} ${i}/${n}: ${e.message}`); if (i < n) await sleep(4000 * i); }
  }
  throw last;
}
const jread = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const jwrite = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2));
const VMODEL_F = path.join(META, 'vision-model.txt');
const small = (file) => { try { const o = file.replace(/(\.\w+)$/, '_sm$1'); execFileSync('ffmpeg', ['-hide_banner','-loglevel','error','-y','-i',file,'-vf','scale=640:-2','-frames:v','1','-update','1',o]); return o; } catch { return file; } };
const visionModel = () => { try { const m = fs.readFileSync(VMODEL_F,'utf8').trim(); if (m) return m; } catch {} return 'mistralai/mistral-large-4-1t-a52b'; };
function extractJson(text) {
  const s = String(text).replace(/```json|```/g, '').trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  const arrA = s.indexOf('['), arrB = s.lastIndexOf(']');
  if (a >= 0 && b > a && (arrA < 0 || a < arrA)) return JSON.parse(s.slice(a, b + 1));
  if (arrA >= 0 && arrB > arrA) return JSON.parse(s.slice(arrA, arrB + 1));
  throw new Error('no JSON in model output');
}

// ── shared identity + style blocks (verbatim across ALL shots = no drift) ──
const IDENTITY = process.env.ULTIMATE_IDENTITY || 'a 45-year-old man, short dark hair, clean-shaven, square jaw, weathered face, olive-green jacket with cream shearling collar (he never removes this jacket, never a t-shirt)';
const STYLE = process.env.ULTIMATE_STYLE || 'overcast winter dusk, desaturated teal-grey color grade, cold mist, 35mm film grain, muted palette, cinematic photorealistic, no text, no watermark';
const DEFAULT_TOPIC = 'The last lighthouse keeper who guides ships that sank forty years ago';

const FALLBACK_STORY = {
  title: 'The Last Keeper',
  hooks: [
    'This light warns ships that sank forty years ago.',
    'He has lit this lamp every night for a dead fleet.',
    'Nobody told the keeper the war ended.',
    'The ships he saves do not exist anymore.',
    'Every night he guides ghosts home.'
  ],
  beats: [
    { text: 'This light warns ships that sank forty years ago.', kind: 'hook', sfx: 'boom' },
    { text: 'Every storm, he climbs the tower and logs each vessel he guides past the rocks.', kind: 'build', sfx: 'riser' },
    { text: 'But the harbour master\'s records show the last ship passed here in nineteen eighty-four.', kind: 'reveal', sfx: 'boom' },
    { text: 'Tomorrow: why the logbook\'s final entry is dated next week.', kind: 'twist', sfx: 'ping' }
  ],
  shots: [
    { visual: `medium close-up of ${IDENTITY} standing on black volcanic rocks, snow on his shoulders, clenched fists, a stone lighthouse glowing behind him`, intent: 'lonely keeper in storm, lighthouse beam behind' },
    { visual: `the same man inside the lamp room, standing over an open handwritten logbook on a wooden desk, frosted windows, pale light`, intent: 'keeper and his logbook evidence' },
    { visual: `the same man on the lighthouse gallery walkway holding a brass lantern, looking out at a completely empty black sea, no ships anywhere`, intent: 'empty sea reveal, no ships' }
  ],
  cliffhanger: 'the logbook entry dated next week'
};

// ── #10 TOPIC SCOUT ────────────────────────────────────────────────────────
const BANK_F = path.join(META, 'topic-bank.json');
const HOOKS_F = path.join(META, 'hooks-that-worked.json');
const SERIES_F = path.join(META, 'series.json');
async function scout() {
  console.log('🔭 scouting 20 topics...');
  const prompt = `Generate 20 short-video topics in these proven lanes: ghost infrastructure, cosmic dread, deep sea horror, time anomalies. Each must be visually renderable by an AI image model (concrete objects, strong contrast, one human max). Output ONLY a JSON array: [{"topic":"...","lane":"...","renderability":0-10,"dread":0-10,"universality":0-10}]`;
  const { text } = await withTimeout(generateNvidiaText(prompt, { log: () => {} }), 200000, 'scout');
  const list = extractJson(text);
  const bank = list.map(t => ({ ...t, total: (t.renderability||0)+(t.dread||0)+(t.universality||0), used: false }))
                   .sort((a,b) => b.total - a.total);
  jwrite(BANK_F, bank);
  console.log(`✅ bank saved: ${BANK_F}\nTop 5:`);
  bank.slice(0,5).forEach((t,i) => console.log(`  ${i+1}. [${t.total}] ${t.topic}`));
}

// ── #1 HOOK ENGINE + #3 BEAT MAP (story generation) ───────────────────────
async function writeStory(topic) {
  const winners = jread(HOOKS_F, []).slice(-3).map(h => h.hook);
  const prompt = `You are a short-form retention writer. Topic: "${topic}".
${winners.length ? `Hooks that worked before (match their style): ${JSON.stringify(winners)}` : ''}
Write a 3-shot mini drama, ~15 seconds total. Rules:
- 5 hook variants, each <= 10 words, first clause <= 6 words, instant curiosity gap, no greeting.
- 4 beats: hook / build / reveal / twist. Beat 4 is a cliffhanger teaser starting with "Tomorrow:".
- 3 shots star ONE man: ${IDENTITY}. Every shot MUST open with its ENVIRONMENT and name its LIGHT SOURCE (neon sign, lantern, beam, screen glow). NEVER a plain/studio background. Close-ups must state what is BEHIND the subject. Describe each scene concretely; no blood, wounds, falling rain, brand names, or text in image.
- NO legible text, signs, logos or words anywhere in image (models misspell); use symbols, shapes, light patterns instead. Each beat <= 14 words.
- Shared style for every shot: ${STYLE}.
Output ONLY JSON: {"title":"...","hooks":["...x5"],"beats":[{"text":"...","kind":"hook|build|reveal|twist","sfx":"boom|riser|boom|ping"}x4],"shots":[{"visual":"...","intent":"..."}x3],"cliffhanger":"..."}`;
  let story;
  try {
    const { text } = await withTimeout(generateNvidiaText(prompt, { log: () => {} }), 200000, 'story');
    story = extractJson(text);
  } catch (e) { console.log(`⚠️ story gen failed (${e.message}) — using built-in lighthouse story`); return { ...FALLBACK_STORY, chosenHook: FALLBACK_STORY.hooks[0] }; }
  // validate / repair schema — never trust LLM JSON
  if (!Array.isArray(story.hooks) || !story.hooks.length) story.hooks = FALLBACK_STORY.hooks;
  if (!Array.isArray(story.beats) || story.beats.length !== 4) story.beats = FALLBACK_STORY.beats;
  if (!Array.isArray(story.shots) || story.shots.length !== 3) story.shots = FALLBACK_STORY.shots;
  story.beats = story.beats.map((b,i) => ({ text: String(b.text||'').slice(0,220) || FALLBACK_STORY.beats[i].text, kind: ['hook','build','reveal','twist'][i], sfx: ['boom','riser','boom','ping'][i] }));
  // judge the hooks (second call; fallback = first hook)
  let best = 0, score = 0;
  try {
    const jp = `Rate these 5 hooks for scroll-stop power, curiosity gap, and first-clause <= 6 words. Past winners: ${JSON.stringify(winners)}. Hooks: ${JSON.stringify(story.hooks)}. Output ONLY JSON {"best_index":0-4,"score":0-10}`;
    const { text } = await withTimeout(generateNvidiaText(jp, { model: 'nvidia/nemotron-3.5-bolt-e4b', log: () => {} }), 60000, 'judge');
    const j = extractJson(text);
    if (Number.isInteger(j.best_index) && j.best_index >= 0 && j.best_index < story.hooks.length) { best = j.best_index; score = j.score || 0; }
  } catch { console.log('⚠️ judge failed — using hook #1'); }
  story.chosenHook = story.hooks[best];
  story.beats[0].text = story.chosenHook;
  console.log(`🪝 HOOK [${score}/10]: "${story.chosenHook}"`);
  const mem = jread(HOOKS_F, []); mem.push({ hook: story.chosenHook, score, topic, at: Date.now() }); jwrite(HOOKS_F, mem.slice(-50));
  return story;
}

// ── #7 VISION QC GATE ──────────────────────────────────────────────────────
async function visionGate(file, intent, shotNo, lock) {
  if (!visionOn) return 10;
  try {
    const prompt = `You are a strict film QC judge. This frame must show: "${intent}". The person MUST match: ${lock || IDENTITY}. Check: face/hands anatomy, garbled text artifacts, weather/grade consistency (cold overcast, NOT sunny). Any legible text in frame must be spelled correctly; misspelled signs score max 4. Reply with a line "SCORE: <0-10>" then one line listing the worst defect.`;
    let answer = '';
    for (const vm of [...new Set([visionModel(), 'mistralai/mistral-large-4-1t-a52b'])]) {
      try { answer = (await withTimeout(nvidiaVision({ prompt, imageBuffer: fs.readFileSync(small(file)), model: vm }), 100000, 'vision')).answer; break; }
      catch (e) { console.log(`   🔍 vision ${vm}: ${e.message}`); }
    }
    if (!answer) throw new Error('vision slow');
    const m = String(answer).match(/SCORE:\s*(\d+(?:\.\d+)?)/i) || String(answer).match(/\b(\d+(?:\.\d+)?)\s*\/\s*10/);
    const s = m ? Math.min(10, parseFloat(m[1])) : 7;
    console.log(`   🔍 QC shot ${shotNo}: ${s}/10 ${s < 6 ? '— REJECT' : '— pass'} | ${String(answer).split('\n').slice(-1)[0]?.slice(0,90) || ''}`);
    return s;
  } catch (e) { console.log(`   ⚠️ vision gate unavailable (${e.message}) — fail-open`); return 7; }
}

// ── #2 CHARACTER LOCK: portrait once → kontext edits → keyframe reuse ─────
async function makeStills(story) {
  const stills = [];
  console.log('🎨 shot 1: locking the face (portrait)...');
  let portrait = await retry(() => withTimeout(
    generateNvidiaImage(`${story.shots[0].visual}. The man in it: ${IDENTITY}. ${STYLE}`, { model: 'klein4', outDir: WORK, log: m => console.log('   '+m) }),
    120000, 'portrait'), 2, 'portrait');
  let s = await visionGate(portrait.file, story.shots[0].intent, 1);
  if (s < 6) {
    try {
      const again = await withTimeout(generateNvidiaImage(`${story.shots[0].visual}. The man in it: ${IDENTITY}. ${STYLE}`, { model: 'klein4', outDir: WORK, log: () => {} }), 120000, 'portrait-retry');
      const s2 = await visionGate(again.file, story.shots[0].intent, 1);
      if (s2 >= s) { portrait = again; s = s2; }
    } catch {}
  }
  stills.push(portrait.file);
  let lock = IDENTITY;
  try {
    const { answer } = await withTimeout(nvidiaVision({ prompt: 'Describe this exact man for an image-generation prompt: age, hair length/color/style, facial hair, jaw shape, skin tone, jacket color and collar fabric. One dense comma-separated line, max 50 words. No fluff.', imageBuffer: fs.readFileSync(small(portrait.file)), model: visionModel() }), 60000, 'lock');
    if (answer && answer.length > 40) { lock = answer.trim(); console.log(`🔒 face-lock caption: ${lock.slice(0,110)}...`); }
  } catch (e) { console.log('⚠️ face-lock failed — using default IDENTITY'); }
  for (let i = 1; i < 3; i++) {
    console.log(`🎨 shot ${i+1}: lock-txt2img — same face, new scene...`);
    const editPrompt = `Place this exact person into a new scene: ${story.shots[i].visual}. Keep his face, short dark hair, clean-shaven skin, square jaw and olive shearling-collar jacket IDENTICAL. ${STYLE}`;
    let edit;
    try {
      edit = await retry(() => withTimeout(
        generateNvidiaImage(`${lock}, ${story.shots[i].visual}, ${STYLE}`, { model: 'klein4', outDir: WORK, log: m => console.log('   '+m) }),
        120000, `shot ${i+1}`), 1, `kontext ${i+1}`);
    } catch (e) {
      console.log(`   ⚠️ kontext failed — fallback txt2img with identity block (drift risk): ${e.message}`);
      edit = await retry(() => withTimeout(generateNvidiaImage(`${story.shots[i].visual}. The man in it: ${lock}. ${STYLE}`, { model: 'klein4', outDir: WORK, log: () => {} }), 120000, `fallback ${i+1}`), 2, `fallback ${i+1}`);
    }
    let sc = await visionGate(edit.file, story.shots[i].intent, i+1, lock);
    if (sc < 6) {
      try {
        const again = await withTimeout(generateNvidiaImage(`${story.shots[i].visual}. The man in it: ${lock}. ${STYLE}`, { model: 'klein4', outDir: WORK, log: () => {} }), 120000, `shot ${i+1} retry`);
        const sc2 = await visionGate(again.file, story.shots[i].intent, i+1, lock);
        if (sc2 >= sc) { edit = again; sc = sc2; }
      } catch {}
    }
    stills.push(edit.file);
    await sleep(2000);
  }
  return stills;
}

// ── motion via YOUR keyframe-reuse path (no extra image calls) ────────────
async function makeClips(story, stills, beatDur) {
  const want = [beatDur[0], beatDur[1], beatDur[2] + beatDur[3]]; // hook→s1 build→s2 reveal+twist→s3
  const clips = [];
  for (let i = 0; i < 3; i++) {
    const D = Math.min(9, Math.max(2, Math.ceil(want[i])));
    console.log(`🎞 clip ${i+1}: ${D}s motion (pan ${i === 1 ? 'reverse' : 'forward'})...`);
    const r = await retry(() => withTimeout(
      generateNvidiaStillVideo(story.shots[i].visual, {
        image_bytes: fs.readFileSync(stills[i]), image_name: `shot${i+1}_keyframe`,
        duration: D, resolution: '720p', fps: 30, panReverse: i === 1, outDir: WORK,
      }, m => console.log('   '+m)), 180000, `clip ${i+1}`), 2, `clip ${i+1}`);
    const f = path.join(WORK, `clip_${i}.mp4`);
    fs.writeFileSync(f, r.buffer);
    clips.push(f);
  }
  return clips;
}

// ── #3/#4 TTS per beat + word cues ─────────────────────────────────────────
let edgeFlags = null;
function detectEdge() {
  if (edgeFlags !== null) return edgeFlags;
  try {
    const h = execFileSync('edge-tts', ['--help'], { encoding: 'utf8' });
    edgeFlags = { subs: h.includes('--write-subtitles'), wic: h.includes('--words-in-cue') };
  } catch { edgeFlags = { subs: false, wic: false }; }
  return edgeFlags;
}
function parseSrt(f) {
  const txt = fs.readFileSync(f, 'utf8'); const cues = [];
  for (const block of txt.split(/\n\s*\n/)) {
    const m = block.match(/(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)\s*\n([\s\S]+)/);
    if (!m) continue;
    const t = (a,b,c,d) => +a*3600 + +b*60 + +c + +d/1000;
    cues.push({ start: t(m[1],m[2],m[3],m[4]), end: t(m[5],m[6],m[7],m[8]), text: m[9].replace(/\n/g,' ').trim() });
  }
  return cues;
}
async function ttsBeats(beats) {
  const flags = detectEdge(); const out = [];
  for (let i = 0; i < beats.length; i++) {
    const mp3 = path.join(WORK, `beat_${i}.mp3`), srt = path.join(WORK, `beat_${i}.srt`);
    const args = ['--text', beats[i].text, '--voice', VOICE, '--write-media', mp3];
    if (flags.subs) args.push('--write-subtitles', srt);
    if (flags.wic) args.push('--words-in-cue', '3');
    await retry(async () => { execFileSync('edge-tts', args, { stdio: ['ignore','pipe','pipe'] }); }, 3, `tts ${i+1}`);
    const d = probe(mp3);
    let cues = [];
    if (flags.subs && fs.existsSync(srt)) cues = parseSrt(srt);
    if (!cues.length) { // fallback: distribute words evenly
      const words = beats[i].text.split(/\s+/); const per = d / words.length; let t = 0;
      for (let w = 0; w < words.length; w += 3) {
        const chunk = words.slice(w, w+3).join(' ');
        cues.push({ start: t, end: Math.min(d, t + per*Math.min(3, words.length-w)), text: chunk });
        t += per*Math.min(3, words.length-w);
      }
    }
    out.push({ mp3, dur: d, cues });
    console.log(`🗣 beat ${i+1} (${beats[i].kind}): ${d.toFixed(2)}s — "${beats[i].text.slice(0,50)}..."`);
  }
  return out;
}

// ── #4 ASS captions (pop-in, yellow keywords) + #9 series tag ─────────────
const assTime = (s) => { const h = Math.floor(s/3600), m = Math.floor(s%3600/60), sec = s%60; return `${h}:${String(m).padStart(2,'0')}:${sec.toFixed(2).padStart(5,'0')}`; };
const assEsc = (s) => s.replace(/\\/g,'\\\\').replace(/[{}]/g,'').replace(/\n/g,' ');
function buildAss(tts, starts, total, episode) {
  const KW = /\b(never|always|dead|ghost|secret|last|empty|gone|forty|vanished|warning|hungry|tomorrow|neon|chrome|memory|grid|signal)\b|[0-9]/i;
  let ass = `[Script Info]
ScriptType: v4.00+
PlayResX: 720
PlayResY: 1280

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Sans,54,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,3,0,2,24,24,260,1
Style: Tag,Sans,26,&H80FFFFFF,&H000000FF,&H00000000,&H80000000,-1,0,0,0,100,100,1,0,1,2,0,7,24,24,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,${assTime(0)},${assTime(total)},Tag,,0,0,0,,${assEsc(SERIES + ' · EP.' + episode)}
`;
  tts.forEach((b, i) => {
    const cs = [];
    for (const c of b.cues) {
      const w = c.text.split(/\s+/);
      if (w.length > 4) { const per = (c.end - c.start) / w.length;
        for (let k = 0; k < w.length; k += 4) cs.push({ start: c.start + per*k, end: c.start + per*Math.min(w.length, k+4), text: w.slice(k, k+4).join(' ') });
      } else cs.push(c);
    }
    for (let k = 0; k < cs.length; k++) {
      const end = k+1 < cs.length ? Math.min(cs[k].end, cs[k+1].start) : Math.min(cs[k].end, b.dur);
      if (end - cs[k].start < 0.15) continue;
      const words = cs[k].text.split(/\s+/).map(w2 => KW.test(w2) ? `{\\c&H00FFFF&}${assEsc(w2)}{\\c&HFFFFFF&}` : assEsc(w2)).join(' ');
      ass += `Dialogue: 0,${assTime(starts[i]+cs[k].start)},${assTime(starts[i]+end)},Cap,,0,0,0,,{\\fscx85\\fscy85\\t(0,110,\\fscx100\\fscy100)}${words}\n`;
    }
  });
  const f = path.join(WORK, 'subs.ass'); fs.writeFileSync(f, ass); return f;
}

// ── SFX synth (#3) ─────────────────────────────────────────────────────────
function makeSfx() {
  const boom = path.join(WORK,'boom.mp3'), riser = path.join(WORK,'riser.mp3'), ping = path.join(WORK,'ping.mp3');
  ff(['-f','lavfi','-i','sine=frequency=45:duration=1.2:sample_rate=44100','-af','volume=1.4,afade=t=out:st=0.9:d=0.3', boom]);
  ff(['-f','lavfi','-i','aevalsrc=0.6*sin(2*PI*(80*t+160*t*t)):d=1.6:s=44100','-af','afade=t=in:st=0:d=0.3,afade=t=out:st=1.3:d=0.3', riser]);
  ff(['-f','lavfi','-i','sine=frequency=880:duration=0.25:sample_rate=44100','-af','volume=0.5,afade=t=out:st=0.1:d=0.4', ping]);
  return { boom, riser, ping };
}

// ── MAIN ───────────────────────────────────────────────────────────────────
async function main() {
  const arg = process.argv[2];
  if (arg === 'scout') return scout();
  const bank = jread(BANK_F, []);
  let topic = arg, bankIdx = -1;
  if (!topic) { bankIdx = bank.findIndex(t => !t.used); topic = bankIdx >= 0 ? bank[bankIdx].topic : DEFAULT_TOPIC; }
  const series = jread(SERIES_F, { episode: 0 }); series.episode += 1;
  console.log(`\n🚀 ULTIMATE PIPELINE — ${SERIES} EP.${series.episode}\n📌 topic: ${topic}\n`);
  if (visionOn) { console.log('☕ warming vision endpoint (30s max)...'); try { await withTimeout(nvidiaVision({ prompt: 'Reply with one word: awake', imageBuffer: (() => { const w = path.join(WORK,'warm.png'); try { execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=0x223344:s=768x1344','-frames:v','1','-update','1',w]); } catch {} return fs.readFileSync(w); })(), model: visionModel() }), 30000, 'warm'); console.log('☕ vision warm — QC + face-lock ON'); } catch (e) { visionOn = false; console.log('😴 vision cold (' + e.message + ') — QC auto-skipped this run'); } }

  const story = await writeStory(topic);
  const tts = await ttsBeats(story.beats);
  const stills = await makeStills(story);
  const clips = await makeClips(story, stills, tts.map(b => b.dur));
  const D = clips.map(probe);

  // beat starts aligned to shot boundaries (cold-open = 0.8s)
  const COLD = 0.8, TAIL = 0.6;
  const starts = [COLD, COLD + D[0], COLD + D[0] + D[1], COLD + D[0] + D[1] + tts[2].dur];
  const revealAt = starts[2];
  const vcat = COLD + D[0] + D[1] + D[2] + TAIL;
  const needed = starts[3] + tts[3].dur + TAIL;
  const PAD = Math.max(0, needed - vcat);
  const V = Math.max(vcat, needed);

  // ── #6 cold-open + #5 punch-in & flashes + #9 end-loop, one stitch encode ──
  console.log('🧵 stitching: cold-open flash-forward + punch-in + act-break flashes + end-loop...');
  const base = path.join(WORK, 'base.mp4');
  const s3bLen = Math.max(0.5, D[2] - 1);
  const stretch = Math.min(1.6, Math.max(1, (needed - (COLD + D[0] + D[1] + 1)) / s3bLen));
  const s3bPts = stretch > 1.02 ? `,setpts=PTS*${stretch.toFixed(3)}` : '';
  const PAD2 = Math.max(0, needed - (COLD + D[0] + D[1] + 1 + s3bLen*stretch));
  const stitchFc = [
    `[1:v]trim=0:${COLD},setpts=PTS-STARTPTS,setsar=1[cold]`,
    `[0:v]trim=0:${D[0]},setpts=PTS-STARTPTS,setsar=1[s1]`,
    `[1:v]trim=0:${D[1]},setpts=PTS-STARTPTS,setsar=1[s2]`,
    `[2:v]trim=0:1.0,setpts=PTS-STARTPTS,scale=764:1358,crop=720:1280,setsar=1[s3a]`,
    `[2:v]trim=1.0:${D[2]},setpts=PTS-STARTPTS${s3bPts},setsar=1[s3b]`,
    `[0:v]trim=0:${TAIL},setpts=PTS-STARTPTS,setsar=1[tail]`,
    `[cold][s1][s2][s3a][s3b][tail]concat=n=6:v=1:a=0[cat]`,
    `[cat]tpad=stop_mode=clone:stop_duration=${PAD2.toFixed(2)},drawbox=x=0:y=0:w=720:h=1280:color=white@0.85:t=fill:enable='between(t,${COLD},${COLD+0.06})',drawbox=x=0:y=0:w=720:h=1280:color=white@0.85:t=fill:enable='between(t,${revealAt.toFixed(2)},${(revealAt+0.06).toFixed(2)})'[vbase]`
  ].join(';');
  ff(['-i',clips[0],'-i',clips[1],'-i',clips[2],'-filter_complex',stitchFc,'-map','[vbase]','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-r','30', base]);

  // ── music + sfx ──
  const music = path.join(WORK,'music.mp3');
  try { execFileSync('curl', ['-sL','-o',music,MUSIC_URL], { stdio: ['ignore','pipe','pipe'] }); if (probe(music) < 5) throw new Error('bad download'); }
  catch { ff(['-f','lavfi','-i',`anullsrc=r=44100:cl=stereo`,'-t',String(V),'-c:a','libmp3lame', music]); }
  const sfx = makeSfx();

  // ── #4 captions + #3 ducking + #8 loudnorm, final encode ──
  const ass = buildAss(tts, starts, V, series.episode);
  const assPath = ass.replace(/\\/g,'\\\\').replace(/:/g,'\\:').replace(/'/g,"\\'");
  const ms = (s) => Math.max(0, Math.round(s*1000));
  const AF = 'aformat=sample_rates=44100:channel_layouts=stereo';
  const beatInputs = tts.map(b => ['-i', b.mp3]).flat();
  const fc = [
    `[1:a]${AF},aloop=loop=-1:size=2000000,atrim=0:${V.toFixed(2)},asetpts=PTS-STARTPTS,volume=0.22[mraw]`,
    ...tts.map((b,i) => `[${5+i}:a]${AF},adelay=${ms(starts[i])}|${ms(starts[i])}[b${i}]`),
    tts.map((_,i) => `[b${i}]`).join('') + `amix=inputs=${tts.length}:duration=longest:normalize=0,apad=whole_dur=${V.toFixed(2)}[voice]`,
    `[voice]asplit=2[vmain][sc]`,
    `[mraw][sc]sidechaincompress=threshold=0.03:ratio=10:attack=15:release=350[duck]`,
    `[vmain][duck]amix=inputs=2:duration=first:normalize=0[m1]`,
    `[2:a]${AF},adelay=50|50[boom0]`,
    `[m1][boom0]amix=inputs=2:duration=first:normalize=0[m2]`,
    `[3:a]${AF},adelay=${ms(revealAt-1.6)}|${ms(revealAt-1.6)}[riser]`,
    `[m2][riser]amix=inputs=2:duration=first:normalize=0[m3]`,
    `[2:a]${AF},adelay=${ms(revealAt)}|${ms(revealAt)}[boom1]`,
    `[m3][boom1]amix=inputs=2:duration=first:normalize=0[m4]`,
    `[4:a]${AF},adelay=${ms(starts[3])}|${ms(starts[3])}[ping]`,
    `[m4][ping]amix=inputs=2:duration=first:normalize=0[m5]`,
    `[m5]loudnorm=I=-14:TP=-1.5:LRA=11,alimiter=limit=0.98,aresample=44100[aout]`,
    `[0:v]ass='${assPath}'[vout]`
  ].join(';');
  const final = path.join(OUT, `ultimate_${SERIES.replace(/\s+/g,'').toLowerCase()}_ep${series.episode}_${Date.now()}.mp4`);
  console.log('🎚 final mix: captions + ducking + boom/riser/ping + loudnorm -14 LUFS...');
  ff(['-i',base,'-i',music,'-i',sfx.boom,'-i',sfx.riser,'-i',sfx.ping, ...beatInputs,
      '-filter_complex',fc,'-map','[vout]','-map','[aout]','-t',V.toFixed(2),
      '-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-r','30',
      '-c:a','aac','-b:a','192k','-movflags','+faststart', final]);

  fs.chmodSync(final, 0o666);
  try { execFileSync('termux-media-scan', [final], { stdio: 'ignore' }); } catch {}
  jwrite(SERIES_F, series);
  if (bankIdx >= 0) { bank[bankIdx].used = true; jwrite(BANK_F, bank); }
  const epDir = path.join(META, `ep${series.episode}`); fs.mkdirSync(epDir, { recursive: true });
  jwrite(path.join(epDir,'story.json'), { topic, ...story, durations: D, beatStarts: starts });
  fs.copyFileSync(ass, path.join(epDir,'subs.ass'));
  console.log(`\n🎉 DONE — ${SERIES} EP.${series.episode} (${V.toFixed(1)}s)`);
  console.log(`   🪝 "${story.chosenHook}"`);
  console.log(`   📁 ${final}`);
  console.log(`   ▶️  termux-open "${final}"`);
}
main().catch(e => { console.error('💥 PIPELINE FAILED:', e.message); process.exit(1); });
