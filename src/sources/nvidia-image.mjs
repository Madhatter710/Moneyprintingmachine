import fs from 'node:fs';
import path from 'node:path';

/**
 * NVIDIA image adapter. One request in flight at a time.
 * Racing exhausted the free-tier quota and left sockets open across shots, which
 * made every shot after the first fall back to stock. Fallbacks run in sequence.
 */
const MODELS = {
  klein4: { url: 'https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.2-klein-4b',   body: { width: 1024, height: 1024, steps: 4 } },
  flux:   { url: 'https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-schnell',     body: { width: 1024, height: 1024, steps: 4 } },
  klein3: { url: 'https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux-3-image-klein', body: { width: 1024, height: 1024, steps: 16 } },
};
const ORDER = ['klein4', 'flux', 'klein3'];
const MIN_GAP = parseInt(process.env.NVIDIA_MIN_GAP_MS || '6500', 10);
const TIMEOUT = parseInt(process.env.NVIDIA_TIMEOUT_MS || '60000', 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let chain = Promise.resolve();
let lastStart = 0;
function serialize(fn) {
  const run = chain.then(async () => {
    const wait = MIN_GAP - (Date.now() - lastStart);
    if (wait > 0) await sleep(wait);
    lastStart = Date.now();
    return fn();
  });
  chain = run.catch(() => {});
  return run;
}

async function callOnce(id, prompt, key) {
  const m = MODELS[id];
  const body = { prompt: String(prompt).slice(0, 4000), ...m.body };
  for (let round = 0; round < 3; round++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), TIMEOUT);
    let res;
    try {
      res = await fetch(m.url, { method: 'POST', signal: ac.signal, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
    } catch (e) {
      clearTimeout(timer);
      throw new Error(`${id}: ${e.name === 'AbortError' ? `timeout ${TIMEOUT / 1000}s` : e.message}`);
    }
    clearTimeout(timer);
    if (res.ok) {
      const j = await res.json();
      const art = j.artifacts?.[0];
      if (art?.finishReason && art.finishReason !== 'SUCCESS') throw new Error(`${id}: ${art.finishReason}`);
      const b64 = art?.base64 || j.data?.[0]?.b64_json || j.images?.[0]?.base64 || (typeof j.image === 'string' ? j.image : null);
      if (!b64) throw new Error(`${id}: no image in response`);
      return Buffer.from(b64, 'base64');
    }
    const txt = await res.text();
    if (res.status === 422) {
      let stripped = false;
      try {
        for (const d of (JSON.parse(txt).detail || [])) {
          const field = (d.loc || []).slice(-1)[0];
          if (typeof field === 'string' && field !== 'prompt' && field in body) { delete body[field]; stripped = true; }
        }
      } catch {}
      if (stripped) continue;
    }
    throw new Error(`${id} ${res.status}: ${txt.slice(0, 120)}`);
  }
  throw new Error(`${id}: 422 unfixable`);
}

export async function generateNvidiaImage(prompt, { model, outDir, log = () => {} } = {}) {
  const key = process.env.NVIDIA_API_KEY;
  if (!key) throw new Error('NVIDIA_API_KEY not set');
  if (!outDir) throw new Error('outDir required');
  const text = String(prompt || '').trim();
  if (!text) throw new Error('empty prompt');
  fs.mkdirSync(outDir, { recursive: true });

  const envPick = process.env.NVIDIA_IMAGE_MODEL;
  const preferred = (model && MODELS[model]) ? model : (envPick && MODELS[envPick] ? envPick : 'klein4');
  const order = [preferred, ...ORDER.filter((k) => k !== preferred)];
  const short = text.split(/\s+/).slice(0, 12).join(' ');
  const reasons = [];

  return serialize(async () => {
    for (const id of order) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        const use = attempt === 1 ? text : short;
        const t0 = Date.now();
        log(`🎨 ${id} ${attempt}/2: ${use.slice(0, 60)}`);
        try {
          const buf = await callOnce(id, use, key);
          const ext = buf[0] === 0xff && buf[1] === 0xd8 ? 'jpg' : 'png';
          const file = path.join(outDir, `nv_${id}_${Date.now()}.${ext}`);
          fs.writeFileSync(file, buf);
          log(`🏆 ${id} ${((Date.now() - t0) / 1000).toFixed(1)}s → ${path.basename(file)}`);
          return { file, model: id, provider: 'nvidia' };
        } catch (e) {
          reasons.push(e.message);
          const filtered = /CONTENT_FILTERED/.test(e.message);
          if (attempt === 1) {
            log(`⚠️ ${e.message}${filtered ? ' — shorter prompt' : ' — retrying'}`);
            if (!filtered) await sleep(1500);
          } else log(`⚠️ ${e.message} — next model`);
        }
      }
    }
    throw new Error('all NVIDIA models failed: ' + reasons.slice(-3).join(' | '));
  });
}
