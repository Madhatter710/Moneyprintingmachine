import fs from 'node:fs';
const f = 'scripts/ultimate-pipeline.mjs';
let s = fs.readFileSync(f, 'utf8');

const reps = [
  ["`[2:v]trim=0:${COLD},setpts=PTS-STARTPTS[cold]`,",
   "`[2:v]trim=0:${COLD},setpts=PTS-STARTPTS,setsar=1[cold]`,"],
  ["`[0:v]trim=0:${D[0]},setpts=PTS-STARTPTS[s1]`,",
   "`[0:v]trim=0:${D[0]},setpts=PTS-STARTPTS,setsar=1[s1]`,"],
  ["`[1:v]trim=0:${D[1]},setpts=PTS-STARTPTS[s2]`,",
   "`[1:v]trim=0:${D[1]},setpts=PTS-STARTPTS,setsar=1[s2]`,"],
  ["crop=720:1280[s3a]`,",
   "crop=720:1280,setsar=1[s3a]`,"],
  ["`[2:v]trim=1.0:${D[2]},setpts=PTS-STARTPTS[s3b]`,",
   "`[2:v]trim=1.0:${D[2]},setpts=PTS-STARTPTS,setsar=1[s3b]`,"],
  ["`[0:v]trim=0:${TAIL},setpts=PTS-STARTPTS[tail]`,",
   "`[0:v]trim=0:${TAIL},setpts=PTS-STARTPTS,setsar=1[tail]`,"]
];

for (const [oldS, newS] of reps) {
  if (s.includes(newS)) console.log(`ℹ️ already patched: ${newS.slice(0, 40)}...`);
  else if (s.includes(oldS)) { s = s.replace(oldS, newS); console.log(`✅ patched: ${oldS.slice(0, 40)}...`); }
  else console.log(`⚠️ anchor skipped: ${oldS.slice(0, 40)}...`);
}
fs.writeFileSync(f, s);
console.log('\n✅ SAR fix applied. Rerun: node scripts/ultimate-pipeline.mjs "The last lighthouse keeper"');
