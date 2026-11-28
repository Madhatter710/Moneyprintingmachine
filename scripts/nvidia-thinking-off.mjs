import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const TARGET = 'integrate.api.nvidia.com';
const want = u => String(u || '').includes(TARGET);
const fix = s => {
  try {
    const b = JSON.parse(s);
    if (b && typeof b.model === 'string' && /nemotron/i.test(b.model)) {
      b.chat_template_kwargs = { ...(b.chat_template_kwargs || {}), enable_thinking: false };
      return JSON.stringify(b);
    }
  } catch {}
  return s;
};
const of = globalThis.fetch;
if (of) globalThis.fetch = (u, init = {}) => {
  if (want(u) && init && typeof init.body === 'string') init = { ...init, body: fix(init.body) };
  return of(u, init);
};
try {
  const undici = require('undici');
  if (undici.fetch) { const uf = undici.fetch; undici.fetch = (u, init = {}) => { if (want(u) && init && typeof init.body === 'string') init = { ...init, body: fix(init.body) }; return uf(u, init); }; }
} catch {}
process.on('unhandledRejection', e => console.error('UNHANDLED-REJECTION:', e && e.message));
process.on('uncaughtException', e => console.error('UNCAUGHT:', e && e.message));
