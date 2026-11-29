import fs from 'node:fs';
const f = 'server/kaipian.mjs';
let s = fs.readFileSync(f, 'utf8');
const OLD = `kaipian.get('/drama/providers', async (_req, res, next) => { try { res.json(await aoProviders()); } catch (e) { next(e); } });`;
const NEW = `kaipian.get('/drama/providers', async (_req, res, next) => { try { const p = await aoProviders(); try { const v = p.video; const idOf = (x) => (typeof x === 'string' ? x : (x && (x.id || x.provider))); if (Array.isArray(v)) { if (!v.some((x) => idOf(x) === 'nvidia')) { const s0 = v[0]; v.push(s0 && typeof s0 === 'object' ? { ...s0, id: 'nvidia', provider: 'nvidia', name: 'nvidia', hasKey: true, models: ['klein4', 'flux'] } : 'nvidia'); } } else { p.video = ['nvidia']; } } catch (e2) {} res.json(p); } catch (e) { next(e); } });`;
if (s.includes(`idOf(x) === 'nvidia'`)) {
  console.log('ℹ️ already patched — nothing to do');
} else if (s.split(OLD).length - 1 !== 1) {
  console.error('❌ exact line 526 anchor not found once — ABORTING, file untouched');
  process.exit(1);
} else {
  fs.writeFileSync(f, s.replace(OLD, NEW));
  console.log('✅ /drama/providers now injects nvidia into the video list');
}
