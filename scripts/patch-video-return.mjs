import fs from 'node:fs';
const f = 'src/sources/nvidia-still-video.mjs';
let s = fs.readFileSync(f, 'utf8');
const OLD = "return { buffer, mime: 'video/mp4',";
const NEW = "return { buffer, url: out, file: out, path: out, mime: 'video/mp4',";
if (s.includes('url: out, file: out, path: out')) {
  console.log('ℹ️ already exposes the path — nothing to do');
} else if (s.split(OLD).length - 1 !== 1) {
  console.error('❌ verbatim anchor not found exactly once — ABORTING, file untouched');
  process.exit(1);
} else {
  fs.writeFileSync(f, s.replace(OLD, NEW));
  console.log('✅ return now exposes buffer AND url/file/path = the real on-disk clip');
}
