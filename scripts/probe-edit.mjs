import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
const src = fs.readFileSync(path.join(process.cwd(),'src/sources/nvidia-image.mjs'),'utf8');
const KEY = (src.match(/nvapi-[A-Za-z0-9_-]+/) || [process.env.NVIDIA_API_KEY])[0];
const CHAT = 'https://integrate.api.nvidia.com/v1/chat/completions';
const cat = await (await fetch('https://integrate.api.nvidia.com/v1/models', { headers: { Authorization: `Bearer ${KEY}` } })).json();
const ids = (cat.data || []).map(m => m.id || m);
const klein = ids.find(i => /flux\.2-klein-4b/i.test(i));
const omni  = ids.find(i => /nano-omni/i.test(i));
const bolt  = ids.find(i => /bolt/i.test(i));
console.log(`📚 klein=${klein||'MISSING'} omni=${omni||'MISSING'} bolt=${bolt||'MISSING'}`);
const t = path.join(os.tmpdir(),'probe-edit.png');
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=red:s=256x256','-frames:v','1','-update','1',t]);
const dataUrl = `data:image/png;base64,${fs.readFileSync(t).toString('base64')}`;
// 1) THE BIG QUESTION: does klein4 edit images? try both payload shapes
if (klein) for (const shape of ['array','string']) {
  const body = { prompt: 'Recolor this image to deep blue, keep composition identical.', width: 768, height: 1344, steps: 4 };
  if (shape === 'array') body.image = [dataUrl]; else body.image = dataUrl;
  try {
    const r = await fetch(`https://ai.api.nvidia.com/v1/genai/${klein}`, { method:'POST', headers:{Authorization:`Bearer ${KEY}`,'Content-Type':'application/json'}, body: JSON.stringify(body) });
    const txt = await r.text();
    console.log(`${r.ok?'✅':'❌'} klein4 edit image=${shape} → ${r.status} ${txt.slice(0,100)}`);
  } catch(e){ console.log(`❌ klein4 edit ${shape} → ${e.message}`); }
}
// 2) omni + bolt latency as judges
for (const [id, tag] of [[omni,'omni'],[bolt,'bolt']]) {
  if (!id) { console.log(`❌ ${tag}: not in catalog`); continue; }
  const t0 = Date.now();
  try {
    const content = tag === 'omni'
      ? [{type:'text',text:'What color is this image? One word.'},{type:'image_url',image_url:{url:dataUrl}}]
      : 'Rate this hook 0-10 for scroll-stop: "He counted ships. They stopped counting him." Reply JSON {"score":N}';
    const r = await fetch(CHAT, { method:'POST', headers:{Authorization:`Bearer ${KEY}`,'Content-Type':'application/json'}, body: JSON.stringify({ model: id, messages:[{role:'user',content}], max_tokens:64, stream:false }) });
    const j = await r.json();
    console.log(`${r.ok?'✅':'❌'} ${tag} (${id}) → ${r.status} ${((Date.now()-t0)/1000).toFixed(1)}s "${JSON.stringify(j.choices?.[0]?.message?.content||'').slice(1,60)}"`);
  } catch(e){ console.log(`❌ ${tag} → ${e.message}`); }
}
