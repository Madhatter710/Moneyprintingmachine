/**
 * Re-apply the NVIDIA branches to agency-orchestrator's connectors.
 * These live in node_modules (gitignored), so they are wiped by npm install.
 *   node scripts/reapply-nvidia-branches.mjs
 * Idempotent — safe to run repeatedly.
 */
import fs from 'node:fs';
const C = 'node_modules/agency-orchestrator/dist/connectors';
const out = [];

// ── image.js — FLUX is at /v1/genai/…, not OpenAI images/responses
{
  const f = `${C}/image.js`;
  let s = fs.readFileSync(f, 'utf8');
  if (s.includes('NVIDIA_GENAI_BRANCH')) out.push('ℹ️ image.js already patched');
  else {
    const anchor = '    const { baseUrl, apiKey } = resolveImageAccess(config, opts);';
    if (s.split(anchor).length - 1 !== 1) { console.error('❌ image.js anchor changed — inspect manually'); process.exit(1); }
    const branch = `    // ── NVIDIA_GENAI_BRANCH ───────────────────────────────────────────
    if (/^nvidia/i.test(String(opts.provider || config.provider || ''))) {
        const fsx = await import('node:fs');
        const pathx = await import('node:path');
        const osx = await import('node:os');
        const adapter = process.env.OPENSHORTS_NVIDIA_ADAPTER
            || pathx.join(process.env.OPENSHORTS_ROOT || process.cwd(), 'src', 'sources', 'nvidia-image.mjs');
        if (!fsx.existsSync(adapter)) throw new Error('NVIDIA image adapter not found: ' + adapter);
        const { generateNvidiaImage } = await import('file://' + adapter);
        const m = String(opts.model || '').toLowerCase();
        const pick = /klein-4b|klein4/.test(m) ? 'klein4' : /schnell/.test(m) ? 'flux' : /klein/.test(m) ? 'klein3' : 'klein4';
        if (opts.size) onNotice?.('ℹ️ NVIDIA genai ignores size=' + opts.size);
        const r = await generateNvidiaImage(prompt, { model: pick, outDir: pathx.join(osx.tmpdir(), 'openshorts-nvidia'), log: (msg) => onNotice?.(msg) });
        const buffer = fsx.readFileSync(r.file);
        const mime = /\\.jpe?g$/i.test(r.file) ? 'image/jpeg' : 'image/png';
        onNotice?.('🖼 NVIDIA genai · ' + r.model);
        return { buffer, mime, via: 'nvidia-genai' };
    }
`;
    fs.writeFileSync(f, s.replace(anchor, branch + anchor));
    out.push('✅ image.js patched');
  }
}

// ── video.js — NVIDIA has no video endpoint; render still + local ffmpeg motion
{
  const f = `${C}/video.js`;
  let s = fs.readFileSync(f, 'utf8');
  if (s.includes('NVIDIA_STILL_BRANCH')) out.push('ℹ️ video.js already patched');
  else {
    const anchor = '    const { spec, baseUrl, apiKey } = resolveVideoAccess(config, opts);';
    if (s.split(anchor).length - 1 !== 1) { console.error('❌ video.js anchor changed — inspect manually'); process.exit(1); }
    const branch = `    // ── NVIDIA_STILL_BRANCH ───────────────────────────────────────────
    if (/^nvidia/i.test(String(opts.provider || config.provider || ''))) {
        const base = process.env.OPENSHORTS_ROOT || process.cwd();
        const { generateNvidiaStillVideo } = await import('file://' + base + '/src/sources/nvidia-still-video.mjs');
        return generateNvidiaStillVideo(prompt, opts, onNotice);
    }
`;
    fs.writeFileSync(f, s.replace(anchor, branch + anchor));
    out.push('✅ video.js patched');
  }
}
console.log(out.join('\n'));
