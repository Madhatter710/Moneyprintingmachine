import fs from 'node:fs';
const f = 'scripts/ultimate-pipeline.mjs';
let s = fs.readFileSync(f, 'utf8');
let ok = 0, skip = 0;
function rep(cands, neu, tag) {
  if (s.includes(neu)) { console.log(`ℹ️ ${tag}: already`); skip++; return; }
  const old = cands.find(c => s.includes(c));
  if (!old) { console.log(`⚠️ ${tag}: anchor not found (skipped)`); skip++; return; }
  s = s.replace(old, neu); console.log(`✅ ${tag}`); ok++;
}
function rx(re, neu, tag) {
  if (!re.test(s)) { console.log(`⚠️ ${tag}: no match (skipped)`); skip++; return; }
  s = s.replace(re, neu); console.log(`✅ ${tag}`); ok++;
}
// 1. CAPTION SURGERY: split >4-word cues, clamp overlaps (kills double-text + walls)
rx(/tts\.forEach\(\(b, i\) => \{[\s\S]*?\n  \}\);/,
`tts.forEach((b, i) => {
    const cs = [];
    for (const c of b.cues) {
      const w = c.text.split(/\\s+/);
      if (w.length > 4) { const per = (c.end - c.start) / w.length;
        for (let k = 0; k < w.length; k += 4) cs.push({ start: c.start + per*k, end: c.start + per*Math.min(w.length, k+4), text: w.slice(k, k+4).join(' ') });
      } else cs.push(c);
    }
    for (let k = 0; k < cs.length; k++) {
      const end = k+1 < cs.length ? Math.min(cs[k].end, cs[k+1].start) : Math.min(cs[k].end, b.dur);
      if (end - cs[k].start < 0.15) continue;
      const words = cs[k].text.split(/\\s+/).map(w2 => KW.test(w2) ? \`{\\\\c&H00FFFF&}\${assEsc(w2)}{\\\\c&HFFFFFF&}\` : assEsc(w2)).join(' ');
      ass += \`Dialogue: 0,\${assTime(starts[i]+cs[k].start)},\${assTime(starts[i]+end)},Cap,,0,0,0,,{\\\\fscx85\\\\fscy85\\\\t(0,110,\\\\fscx100\\\\fscy100)}\${words}\\n\`;
    }
  });`, 'caption split+clamp');
// 2. SLOW-MO FINALE instead of frozen tpad
rep(["const stitchFc = ["],
`const s3bLen = Math.max(0.5, D[2] - 1);
  const stretch = Math.min(1.6, Math.max(1, (needed - (COLD + D[0] + D[1] + 1)) / s3bLen));
  const s3bPts = stretch > 1.02 ? \`,setpts=PTS*\${stretch.toFixed(3)}\` : '';
  const PAD2 = Math.max(0, needed - (COLD + D[0] + D[1] + 1 + s3bLen*stretch));
  const stitchFc = [`, 'slow-mo math');
rx(/\[2:v\]trim=1\.0:\$\{D\[2\]\},setpts=PTS-STARTPTS(,setsar=1)?\[s3b\]/,
   "[2:v]trim=1.0:${D[2]},setpts=PTS-STARTPTS${s3bPts}$1[s3b]", 's3b slow-mo');
rx(/tpad=stop_mode=clone:stop_duration=\$\{PAD\.toFixed\(2\)\}/, "tpad=stop_mode=clone:stop_duration=${PAD2.toFixed(2)}", 'pad uses PAD2');
// 3. Story contract: no legible text (AI can't spell) + short beats
rx(/- (EVERY shot MUST name its environment|3 shots star ONE man:).*/m,
   "$&\n- NO legible text, signs, logos or words anywhere in image (models misspell); use symbols, shapes, light patterns instead. Each beat <= 14 words.", 'no-text + short beats');
// 4. QC: misspelled signs = reject (when vision is warm)
rx(/(A flat\/plain\/studio background or missing jacket scores max 4\.|weather\/grade consistency \(cold overcast, NOT sunny\)\.)/,
   "$1 Any legible text in frame must be spelled correctly; misspelled signs score max 4.", 'QC spelling rule');
fs.writeFileSync(f, s);
console.log(`\n✅ fix-run7: ${ok} patched, ${skip} skipped.`);
