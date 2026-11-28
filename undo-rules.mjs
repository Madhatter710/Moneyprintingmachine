import fs from 'node:fs';
import path from 'node:path';
// The exact block my bad patch inserted. Removing it restores original bytes.
const RX = /\nSTRICT VISUAL RULES \(obey for EVERY shot\):[\s\S]*?\(no sentences\)\.\n/g;
function walk(dir, out=[]) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, {withFileTypes:true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && e.name !== 'node_modules' && !e.name.startsWith('.')) walk(p, out);
    else if (/\.(mjs|js)$/.test(e.name)) out.push(p);
  }
  return out;
}
let n = 0;
for (const f of walk('.')) {
  let c; try { c = fs.readFileSync(f,'utf8'); } catch { continue; }
  if (!RX.test(c)) continue;
  fs.writeFileSync(f, c.replace(RX, ''));
  console.log('↩️  reverted', f); n++;
}
console.log(n ? `✅ Reverted ${n} file(s). Syntax restored.` : 'ℹ️  Nothing to revert (already clean).');
