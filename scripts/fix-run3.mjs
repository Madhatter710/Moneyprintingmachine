import fs from 'node:fs';
const f = 'scripts/ultimate-pipeline.mjs';
let s = fs.readFileSync(f, 'utf8');

const reps = [
  // 1. Fix log label
  ["console.log(`🎨 shot ${i+1}: kontext edit — same man, new scene...`);",
   "console.log(`🎨 shot ${i+1}: lock-txt2img — same man, new scene...`);"],
  
  // 2. Replace kontext attempt 1 with klein4 + lock
  ["generateNvidiaImage(editPrompt, { model: 'kontext', image: portrait.file,",
   "generateNvidiaImage(`${lock}, ${story.shots[i].visual}, ${STYLE}`, { model: 'klein4',"],
  ["150000, `kontext ${i+1}`)",
   "120000, `shot ${i+1}`)"],

  // 3. Replace kontext retry with klein4 + lock
  ["generateNvidiaImage(editPrompt + ' Fix the defects, keep the face identical.', { model: 'kontext', image: portrait.file,",
   "generateNvidiaImage(`${lock}, ${story.shots[i].visual}, ${STYLE}`, { model: 'klein4',"],
  ["150000, `kontext ${i+1} retry`)",
   "120000, `shot ${i+1} retry`)"],

  // 4. Fix the original fallback to use lock instead of IDENTITY
  ["generateNvidiaImage(`${IDENTITY}, ${story.shots[i].visual}, ${STYLE}`, { model: 'klein4', outDir: WORK, log: () => {} }), 120000, `fallback ${i+1}`)",
   "generateNvidiaImage(`${lock}, ${story.shots[i].visual}, ${STYLE}`, { model: 'klein4', outDir: WORK, log: () => {} }), 120000, `fallback ${i+1}`)"],

  // 5. Bolt judges hooks
  ["generateNvidiaText(jp, { log: () => {} }), 120000, 'judge')",
   "generateNvidiaText(jp, { model: 'nvidia/nemotron-3.5-bolt-e4b', log: () => {} }), 60000, 'judge')"]
];

for (const [oldS, newS] of reps) {
  if (s.includes(newS)) {
    console.log(`ℹ️ already patched: ${newS.slice(0, 50)}...`);
  } else if (s.includes(oldS)) {
    s = s.replace(oldS, newS);
    console.log(`✅ patched: ${oldS.slice(0, 50)}...`);
  } else {
    console.log(`⚠️ anchor skipped (not found): ${oldS.slice(0, 50)}...`);
  }
}

fs.writeFileSync(f, s);
console.log('\n✅ Done. Rerun: node scripts/ultimate-pipeline.mjs "The last lighthouse keeper"');
