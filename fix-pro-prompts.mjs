import fs from 'fs';
import path from 'path';

const RULES = ``;

function walk(dir, out=[]) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, {withFileTypes:true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && !e.name.startsWith('.') && e.name!=='node_modules') walk(p, out);
    else if (/\.(mjs|js)$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = [...walk('./bin'), ...walk('./lib'), ...walk('.')];
let patched = 0;

for (const f of files) {
  let code;
  try { code = fs.readFileSync(f, 'utf8'); } catch { continue; }
  if (code.includes('STRICT VISUAL RULES')) { continue; }

  const markers = ['visualIntent', 'searchQuery'];
  let idx = -1;
  for (const m of markers) {
    let i = code.indexOf(m);
    while (i !== -1) {
      const before = code.slice(Math.max(0,i-6), i);
      if (!before.includes('shot.') && !before.includes('shot[')) { idx = i; break; }
      i = code.indexOf(m, i+1);
    }
    if (idx !== -1) break;
  }
  if (idx === -1) continue;

  let start = -1;
  for (let j = idx; j >= 0; j--) {
    const c = code[j];
    if ((c === '`' || c === '"' || c === "'") && code[j-1] !== '\\') { start = j; break; }
  }
  if (start === -1) continue;

  code = code.slice(0, start+1) + RULES + code.slice(start+1);
  fs.writeFileSync(f, code);
  console.log(`✅ Patched generator in ${f}`);
  patched++;
}

if (patched === 0) {
  console.log('⚠️ Generator not found. Run this manually: grep -rn "visualIntent" bin/ lib/ | head -5');
}
