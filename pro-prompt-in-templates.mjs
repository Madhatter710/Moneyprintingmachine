import fs from 'node:fs';
import path from 'node:path';
const RULES = `

## VISUAL PROMPT RULES (obey for EVERY shot)
1. MATCH THE LINE: visualIntent must depict THIS shot's specific idea (text says "faces in clouds" → clouds with hidden faces, NOT a generic eye).
2. NEVER REPEAT: no visualIntent or searchQuery may reuse an earlier shot's subject.
3. LENGTH: visualIntent = 40-70 words (subject + setting + mood + concrete visual metaphor).
4. HOOK = bold metaphor; BODY = literal scene from the example; OUTRO = wide cinematic closing, no action.
5. searchQuery = 6-12 comma-separated concrete keywords (no sentences).
`;
const dir = 'templates';
if (!fs.existsSync(dir)) { console.log('❌ no templates/ dir — paste: ls ~/openshorts'); process.exit(1); }
let n = 0;
for (const e of fs.readdirSync(dir)) {
  if (!e.endsWith('.md')) continue;
  const f = path.join(dir, e);
  let c = fs.readFileSync(f,'utf8');
  if (c.includes('VISUAL PROMPT RULES')) { console.log('⏭  already patched', f); continue; }
  if (!/visualIntent|Visual intent/i.test(c)) { console.log('⏭  no visualIntent mention, skip', f); continue; }
  fs.writeFileSync(f, c + RULES);
  console.log('✅ rules appended to', f); n++;
}
console.log(n ? `✅ Patched ${n} template(s) — safe (markdown only).` : 'ℹ️  No matching template found. Paste: ls templates/');
