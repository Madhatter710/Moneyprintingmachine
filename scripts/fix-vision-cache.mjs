import fs from 'node:fs';
const f = 'scripts/ultimate-pipeline.mjs';
let s = fs.readFileSync(f, 'utf8');
function rep(old, neu, tag) {
  if (s.includes(neu)) { console.log(`ℹ️ ${tag} already patched`); return; }
  if (s.split(old).length - 1 !== 1) { console.error(`❌ anchor "${tag}" not found once — ABORT`); process.exit(1); }
  s = s.replace(old, neu); console.log(`✅ ${tag}`);
}
// 1. helper after jwrite
rep("const jwrite = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2));",
    "const jwrite = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2));\nconst VMODEL_F = path.join(META, 'vision-model.txt');\nconst visionModel = () => { try { const m = fs.readFileSync(VMODEL_F,'utf8').trim(); if (m) return m; } catch {} return 'mistralai/mistral-large-4-1t-a52b'; };",
    'visionModel helper');
// 2. QC gate loop uses cached model first
rep("for (const vm of ['meta/llama-3.2-11b-vision-instruct', 'mistralai/mistral-large-4-1t-a52b']) {",
    "for (const vm of [visionModel(), 'mistralai/mistral-large-4-1t-a52b']) {",
    'QC gate uses cache');
// 3. face-lock uses cached model
rep("imageBuffer: fs.readFileSync(portrait.file), model: 'meta/llama-3.2-11b-vision-instruct' }), 70000, 'lock');",
    "imageBuffer: fs.readFileSync(portrait.file), model: visionModel() }), 90000, 'lock');",
    'face-lock uses cache');
fs.writeFileSync(f, s);
console.log('\n✅ Done. Rerun: node scripts/ultimate-pipeline.mjs "The last lighthouse keeper"');
