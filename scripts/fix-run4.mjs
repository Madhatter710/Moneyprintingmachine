import fs from 'node:fs';
const f = 'scripts/ultimate-pipeline.mjs';
let s = fs.readFileSync(f, 'utf8');
let ok = 0, skip = 0;
function rep(cands, neu, tag) {
  if (s.includes(neu)) { console.log(`ℹ️ ${tag}: already`); skip++; return; }
  const old = cands.find(c => s.includes(c));
  if (!old) { console.log(`⚠️ ${tag}: anchor not found (skipped)`); skip++; return; }
  s = s.replace(old, neu); console.log(`✅ ${tag}`); ok++;
}
// A. QC finally judges against the LOCK caption (kills false rejects)
rep(["function visionGate(file, intent, shotNo) {"], "function visionGate(file, intent, shotNo, lock) {", 'A visionGate lock param');
rep(["The man MUST match: ${IDENTITY}."], "The man MUST match: ${lock || IDENTITY}.", 'A QC vs lock');
rep(["visionGate(edit.file, story.shots[i].intent, i+1)"], "visionGate(edit.file, story.shots[i].intent, i+1, lock)", 'A sc passes lock');
rep(["visionGate(again.file, story.shots[i].intent, i+1)"], "visionGate(again.file, story.shots[i].intent, i+1, lock)", 'A sc2 passes lock');
// B. last kontext caller (reject-retry) retired
rep(["editPrompt + ' Fix the defects, keep the face identical.', { model: 'kontext', image: portrait.file,"], "`${lock}, ${story.shots[i].visual}, ${STYLE}`, { model: 'klein4',", 'B retry uses klein4');
// C. vision resilience: dedupe model list + sane timeouts
rep(["for (const vm of [visionModel(), 'mistralai/mistral-large-4-1t-a52b']) {"], "for (const vm of [...new Set([visionModel(), 'mistralai/mistral-large-4-1t-a52b'])]) {", 'C dedupe models');
rep(["model: vm }), 120000, 'vision')).answer; break; }"], "model: vm }), 60000, 'vision')).answer; break; }", 'C QC 60s');
rep(["model: visionModel() }), 90000, 'lock');"], "model: visionModel() }), 45000, 'lock');", 'C lock 45s');
// D. preflight warmup: cold endpoint => QC auto-skips TONIGHT instead of stalling 6 min
rep(["const SKIP_VISION = process.env.ULTIMATE_SKIP_VISION === '1';"], "let visionOn = process.env.ULTIMATE_SKIP_VISION !== '1';", 'D visionOn flag');
rep(["if (SKIP_VISION) return 10;"], "if (!visionOn) return 10;", 'D gate check');
rep(["📌 topic: ${topic}\\n`);"], "📌 topic: ${topic}\\n`);\n  if (visionOn) { console.log('☕ warming vision endpoint (30s max)...'); try { await withTimeout(nvidiaVision({ prompt: 'Reply with one word: awake', imageBuffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64'), model: visionModel() }), 30000, 'warm'); console.log('☕ vision warm — QC + face-lock ON'); } catch (e) { visionOn = false; console.log('😴 vision cold (' + e.message + ') — QC auto-skipped this run'); } }", 'D preflight warmup');
fs.writeFileSync(f, s);
console.log(`\n✅ fix-run4: ${ok} patched, ${skip} skipped/already.`);
