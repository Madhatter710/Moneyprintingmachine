import fs from 'node:fs';
const f = 'scripts/ultimate-pipeline.mjs';
let s = fs.readFileSync(f, 'utf8');

// 1. Replace dead 90b model with fast 11b model
const old1 = "meta/llama-3.2-90b-vision-instruct";
const new1 = "meta/llama-3.2-11b-vision-instruct";
if (s.includes(old1)) {
  s = s.replaceAll(old1, new1);
  console.log('✅ Replaced dead llama-3.2-90b with fast llama-3.2-11b');
} else {
  console.log('ℹ️  llama-3.2-90b not found (already patched?)');
}

// 2. Give Mistral more time (70s -> 120s)
const old2 = "await withTimeout(nvidiaVision({ prompt, imageBuffer: fs.readFileSync(file), model: vm }), 70000, 'vision')";
const new2 = "await withTimeout(nvidiaVision({ prompt, imageBuffer: fs.readFileSync(file), model: vm }), 120000, 'vision')";
if (s.includes(old2)) {
  s = s.replace(old2, new2);
  console.log('✅ Increased Mistral timeout to 120s');
} else {
  console.log('ℹ️  Mistral timeout not found (already patched?)');
}

fs.writeFileSync(f, s);
console.log('\n✅ Vision fixed. Rerun: node scripts/ultimate-pipeline.mjs "The last lighthouse keeper"');
