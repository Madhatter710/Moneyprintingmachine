import fs from 'node:fs';
function patch(file, pairs) {
  let s = fs.readFileSync(file, 'utf8');
  for (const [oldS, newS, tag] of pairs) {
    if (s.includes(newS)) { console.log(`ℹ️ ${tag} already patched`); continue; }
    if (s.split(oldS).length - 1 !== 1) { console.error(`❌ anchor "${tag}" not found exactly once — ABORT, file untouched`); process.exit(1); }
    s = s.replace(oldS, newS); console.log(`✅ ${tag}`);
  }
  fs.writeFileSync(file, s);
}

// 1) ADAPTER: kontext gets RAW base64 (strip the data: prefix)
patch('src/sources/nvidia-image.mjs', [
  ["    else { body.image = url; delete body.width; delete body.height; }",
   "    else { body.image = url.replace(/^data:[^;]+;base64,/, ''); delete body.width; delete body.height; }",
   'kontext raw base64']
]);

// 2) PIPELINE: vision gate tries a FAST model first, 70s each, no 2-min stalls
patch('scripts/ultimate-pipeline.mjs', [
  ["    const { answer } = await withTimeout(nvidiaVision({ prompt, imageBuffer: fs.readFileSync(file) }), 130000, 'vision');",
   "    let answer = '';\n    for (const vm of ['meta/llama-3.2-90b-vision-instruct', 'mistralai/mistral-large-4-1t-a52b']) {\n      try { answer = (await withTimeout(nvidiaVision({ prompt, imageBuffer: fs.readFileSync(file), model: vm }), 70000, 'vision')).answer; break; }\n      catch (e) { console.log(`   🔍 vision ${vm}: ${e.message}`); }\n    }\n    if (!answer) throw new Error('all vision models failed');",
   'vision fast-model fallback'],

  // 3) PIPELINE: kontext gets ONE attempt only (stop the 4-min waste)
  ["), 2, `kontext ${i+1}`);",
   "), 1, `kontext ${i+1}`);",
   'kontext single attempt'],

  // 4) PIPELINE: FACE-LOCK CAPTION — after the portrait, ask vision to describe
  //    the exact face, then inject THAT caption into the txt2img fallback.
  //    This is the pro trick when edit endpoints are broken: lock identity via words.
  ["  stills.push(portrait.file);\n  for (let i = 1; i < 3; i++) {",
   "  stills.push(portrait.file);\n  let lock = IDENTITY;\n  try {\n    const { answer } = await withTimeout(nvidiaVision({ prompt: 'Describe this exact man for an image-generation prompt: age, hair length/color/style, facial hair, jaw shape, skin tone, jacket color and collar fabric. One dense comma-separated line, max 50 words. No fluff.', imageBuffer: fs.readFileSync(portrait.file), model: 'meta/llama-3.2-90b-vision-instruct' }), 70000, 'lock');\n    if (answer && answer.length > 40) { lock = answer.trim(); console.log(`🔒 face-lock caption: ${lock.slice(0,110)}...`); }\n  } catch (e) { console.log('⚠️ face-lock failed — using default IDENTITY'); }\n  for (let i = 1; i < 3; i++) {",
   'face-lock caption'],

  ["      edit = await retry(() => withTimeout(generateNvidiaImage(`${IDENTITY}, ${story.shots[i].visual}, ${STYLE}`, { model: 'klein4', outDir: WORK, log: () => {} }), 120000, `fallback ${i+1}`), 2, `fallback ${i+1}`);",
   "      edit = await retry(() => withTimeout(generateNvidiaImage(`${lock}, ${story.shots[i].visual}, ${STYLE}`, { model: 'klein4', outDir: WORK, log: () => {} }), 120000, `fallback ${i+1}`), 2, `fallback ${i+1}`);",
   'fallback uses face-lock']
]);
console.log('\n✅ ALL PATCHED — rerun: node scripts/ultimate-pipeline.mjs "your topic"');
