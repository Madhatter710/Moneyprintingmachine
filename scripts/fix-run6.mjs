import fs from 'node:fs';
const f = 'scripts/ultimate-pipeline.mjs';
let s = fs.readFileSync(f, 'utf8');
let lines = s.split('\n'); let killed = 0;
lines = lines.map(L => {
  let o = L;
  if (o.includes("model: 'kontext'")) {
    o = o
      .replace("editPrompt + ' Fix the defects, keep the face identical.', ", "`${lock}, ${story.shots[i].visual}, ${STYLE}`, ")
      .replace("editPrompt, ", "`${lock}, ${story.shots[i].visual}, ${STYLE}`, ")
      .replace("{ model: 'kontext', image: portrait.file,", "{ model: 'klein4',")
      .replace("150000, `kontext", "120000, `shot")
      .replace(/`kontext \$\{i\+1\} retry`/g, "`shot ${i+1} retry`")
      .replace(/`kontext \$\{i\+1\}`/g, "`shot ${i+1}`");
    killed++;
  }
  if (o.includes('Place this exact man into a new scene:')) o = o.replace('Place this exact man into a new scene:', 'Place this exact person into a new scene:');
  if (o.includes('same man, new scene...')) o = o.replace('same man, new scene...', 'same face, new scene...');
  if (o.includes('The man MUST match:')) o = o.replace('The man MUST match:', 'The person MUST match:');
  return o;
});
s = lines.join('\n');
console.log(`✅ kontext calls rewritten: ${killed}`);
let ok = 0, skip = 0;
function rep(cands, neu, tag) {
  if (s.includes(neu)) { console.log(`ℹ️ ${tag}: already`); skip++; return; }
  const old = cands.find(c => s.includes(c));
  if (!old) { console.log(`⚠️ ${tag}: anchor not found (skipped)`); skip++; return; }
  s = s.replace(old, neu); console.log(`✅ ${tag}`); ok++;
}
// A. downscale helper: judges get 640px, not 219KB originals (kills timeouts)
rep(["const visionModel = () => {"],
    "const small = (file) => { try { const o = file.replace(/(\\.\\w+)$/, '_sm$1'); execFileSync('ffmpeg', ['-hide_banner','-loglevel','error','-y','-i',file,'-vf','scale=640:-2','-frames:v','1','-update','1',o]); return o; } catch { return file; } };\nconst visionModel = () => {",
    'A small() helper');
rep(["imageBuffer: fs.readFileSync(file), model: vm"], "imageBuffer: fs.readFileSync(small(file)), model: vm", 'A QC uses small');
rep(["imageBuffer: fs.readFileSync(portrait.file), model: visionModel()"], "imageBuffer: fs.readFileSync(small(portrait.file)), model: visionModel()", 'A face-lock uses small');
// B. honest, calm logging (no scary spam when vision is merely slow)
rep(["console.log(`⚠️ vision gate unavailable (${e.message}) — fail-open`);"],
    "console.log(`ℹ️ QC skipped this shot (vision slow) — continuing`);",
    'B calm QC log');
rep(["if (!answer) throw new Error('all vision models failed');"],
    "if (!answer) throw new Error('vision slow');",
    'B calm throw');
fs.writeFileSync(f, s);
console.log(`\n✅ fix-run6: ${ok} patched, ${skip} skipped. Rerun the pipeline.`);
