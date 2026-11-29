import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
const { nvidiaVision } = await import('file://' + path.join(process.cwd(), 'src/sources/nvidia-vision.mjs'));
function withTimeout(p, ms, label) {
  let t; const g = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${label} timeout ${ms/1000}s`)), ms); });
  return Promise.race([p, g]).finally(() => clearTimeout(t));
}
// extract key from adapter (hardcoded there — we flagged this; probe just needs it for /v1/models)
const src = fs.readFileSync(path.join(process.cwd(), 'src/sources/nvidia-vision.mjs'), 'utf8');
const KEY = (src.match(/nvapi-[A-Za-z0-9_-]+/) || [process.env.NVIDIA_API_KEY])[0];
if (!KEY) { console.error('💀 no NVIDIA key found'); process.exit(1); }
// 1) ENUMERATE live vision-capable models from the catalog — stop guessing
let catalog = [];
try {
  const res = await fetch('https://integrate.api.nvidia.com/v1/models', { headers: { Authorization: `Bearer ${KEY}` } });
  if (res.ok) {
    const j = await res.json();
    const ids = (j.data || j.models || []).map(m => m.id || m);
    catalog = ids.filter(id => /vision|pixtral|vlm|multimodal|gemma-3|llama-4|neva/i.test(String(id)));
    console.log(`📚 catalog: ${catalog.length} vision-capable model(s) live for this key`);
    catalog.slice(0, 10).forEach(c => console.log(`   • ${c}`));
  } else console.log(`⚠️ catalog ${res.status} — using manual list only`);
} catch (e) { console.log(`⚠️ catalog fetch failed (${String(e.message).slice(0,80)}) — manual list only`); }
// 2) test image — FIXED: ffmpeg 8.x needs -update 1 for single-frame image2 output
const t = path.join(os.tmpdir(), 'vision-test.png');
execFileSync('ffmpeg', ['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=red:s=64x64','-frames:v','1','-update','1', t]);
const buf = fs.readFileSync(t);
// 3) probe: catalog hits first, then manual fallbacks
const manual = ['mistralai/pixtral-12b','google/gemma-3-27b-it','microsoft/phi-4-multimodal-instruct','meta/llama-4-maverick-17b-128e-instruct','mistralai/mistral-large-4-1t-a52b'];
const candidates = [...new Set([...catalog, ...manual])];
let winner = null;
console.log(`\n🧪 probing ${candidates.length} models (60s each max)...\n`);
for (const m of candidates) {
  const t0 = Date.now();
  try {
    const { answer } = await withTimeout(nvidiaVision({ prompt: 'What is the primary color of this image? One word only.', imageBuffer: buf, model: m }), 60000, m);
    const ok = /red/i.test(String(answer));
    console.log(`${ok ? '✅' : '⚠️'} ${m} — ${((Date.now()-t0)/1000).toFixed(1)}s — "${String(answer).trim().slice(0,40)}"`);
    if (ok && !winner) winner = m;
  } catch (e) { console.log(`❌ ${m} — ${String(e.message).slice(0,140)}`); }
}
if (winner) {
  const dir = path.join(process.env.HOME, 'OpenShorts', 'ultimate');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'vision-model.txt'), winner);
  console.log(`\n🏆 WINNER: ${winner} — cached to vision-model.txt`);
} else console.log('\n💀 No working vision model found — report to your architect');
