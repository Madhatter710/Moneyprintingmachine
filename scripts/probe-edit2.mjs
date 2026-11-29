import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
const src = fs.readFileSync(path.join(process.cwd(),'src/sources/nvidia-image.mjs'),'utf8');
const KEY = (src.match(/nvapi-[A-Za-z0-9_-]+/) || [process.env.NVIDIA_API_KEY])[0];
const t = path.join(os.tmpdir(),'probe-edit.png');
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=red:s=256x256','-frames:v','1','-update','1',t]);
const b64 = fs.readFileSync(t).toString('base64');
const dataUrl = `data:image/png;base64,${b64}`;
for (const [shape, val] of [['dataurl-string', dataUrl], ['raw-string', b64], ['array', [dataUrl]]]) {
  const body = { prompt: 'Recolor this image to deep blue.', width: 768, height: 1344, steps: 4, image: val };
  try {
    const r = await fetch('https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.2-klein-4b', { method:'POST', headers:{Authorization:`Bearer ${KEY}`,'Content-Type':'application/json'}, body: JSON.stringify(body) });
    const txt = await r.text();
    console.log(`${r.ok?'✅':'❌'} klein4 image=${shape} → ${r.status} ${txt.slice(0,110)}`);
  } catch(e){ console.log(`❌ klein4 ${shape} → ${e.message}`); }
}
try {
  const r = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', { method:'POST', headers:{Authorization:`Bearer ${KEY}`,'Content-Type':'application/json'}, body: JSON.stringify({ model:'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', messages:[{role:'user',content:[{type:'text',text:'What color is this image? One word.'},{type:'image_url',image_url:{url:dataUrl}}]}], max_tokens:64, stream:false }) });
  const j = await r.json();
  console.log('🧠 omni full message:', JSON.stringify(j.choices?.[0]?.message || j).slice(0, 400));
} catch(e){ console.log('❌ omni → '+e.message); }
