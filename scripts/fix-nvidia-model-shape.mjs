import fs from 'node:fs';
const f = 'server/kaipian.mjs';
let s = fs.readFileSync(f, 'utf8');
if (s.includes('const m0 = (s0 &&')) { console.log('ℹ️ already fixed'); process.exit(0); }
const A1 = 'const s0 = v[0]; v.push(';
const B1 = "const s0 = v[0]; const m0 = (s0 && Array.isArray(s0.models) && s0.models[0]) || { id: 'klein4', resolutions: ['720p'], durations: [8] }; v.push(";
const A2 = "models: ['klein4', 'flux']";
const B2 = "models: [Object.assign({}, m0, { id: 'klein4' }), Object.assign({}, m0, { id: 'flux' })]";
if (s.split(A1).length - 1 !== 1 || s.split(A2).length - 1 !== 1) {
  console.error('❌ anchors not found exactly once — ABORTING, file untouched'); process.exit(1);
}
s = s.replace(A1, B1).replace(A2, B2);
fs.writeFileSync(f, s);
console.log('✅ nvidia models now objects: {id, resolutions, durations}');
