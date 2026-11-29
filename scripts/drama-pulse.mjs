import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync } from 'node:child_process';

const runsRoot = path.join(os.homedir(), 'OpenShorts', '.ao-runs');
const t0 = Date.now();
let lastChange = Date.now(), lastM = 0, verdict = null;

function newestRun() {
  try {
    const dirs = fs.readdirSync(runsRoot).map((n) => path.join(runsRoot, n))
      .filter((p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } });
    dirs.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    return dirs[0] || null;
  } catch { return null; }
}
function freshest(dir) {
  let m = 0, f = '';
  const walk = (d, depth) => {
    let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      const p = path.join(d, e.name);
      let st; try { st = fs.statSync(p); } catch { continue; }
      if (st.mtimeMs > m) { m = st.mtimeMs; f = p; }
      if (e.isDirectory() && depth < 4) walk(p, depth + 1);
    }
  };
  if (dir) walk(dir, 0);
  return { m, f };
}
function hotProcs() {
  try {
    return execSync('ps -eo pcpu,args 2>/dev/null', { encoding: 'utf8' })
      .split('\n').filter((l) => /ffmpeg|node/.test(l) && !/drama-pulse/.test(l))
      .map((l) => l.trim()).filter((l) => parseFloat(l) > 3).slice(0, 3);
  } catch { return []; }
}
function steps(dir) {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, 'metadata.json'), 'utf8'));
    const s = m.steps;
    if (Array.isArray(s)) return s.map((x) => `${x.id}:${x.status}`).join(' ');
    if (s && typeof s === 'object') return Object.entries(s).map(([k, v]) => `${k}:${v?.status ?? v?.state ?? '?'}`).join(' ');
    return '(metadata has no steps yet)';
  } catch { return '(no metadata yet)'; }
}

console.log('🫀 drama-pulse: watching ' + runsRoot);
const tick = () => {
  const dir = newestRun();
  const { m, f } = freshest(dir);
  const hot = hotProcs();
  const now = Date.now();
  if (m > lastM) { lastM = m; lastChange = now; }
  const age = ((now - lastChange) / 1000).toFixed(0);
  const elapsed = ((now - t0) / 1000).toFixed(0);
  console.log(`[${elapsed}s] run=${dir ? path.basename(dir) : 'none'} newestFileAge=${age}s hot=${hot.length ? hot.map((h) => h.split(/\s+/)[0] + '%').join(',') : 'idle'} ${f ? path.basename(f) : ''}`);
  if (!verdict && now - lastChange > 75000 && hot.length === 0 && dir) {
    verdict = 'STALLED';
    console.log('\n🛑 VERDICT: STALLED — no file writes and no CPU for 75s.');
    console.log('   steps: ' + steps(dir));
    console.log('   The last-written file above names the culprit step. That adapter is what we patch next.');
    process.exit(0);
  }
  if (!verdict && now - t0 > 240000) {
    verdict = 'SLOW-BUT-ALIVE-or-finished';
    console.log('\n⏱ 4 min watched. steps: ' + steps(dir));
    console.log('   If files kept advancing above, it is WORKING — phone ffmpeg is slow, not broken. Check Tab 4 / ~/OpenShorts for the mp4.');
    process.exit(0);
  }
  setTimeout(tick, 5000);
};
tick();
