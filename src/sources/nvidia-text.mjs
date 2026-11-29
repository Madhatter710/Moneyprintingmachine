const NVIDIA_API_KEY = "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";
const CHAT_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const TIMEOUT = parseInt(process.env.NVIDIA_TIMEOUT_MS || '180000', 10);

export async function generateNvidiaText(prompt, { model = 'nvidia/nemotron-3-ultra-550b-a55b', log = () => {} } = {}) {
  if (!prompt) throw new Error('Empty prompt');
  
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT);
  let res;
  
  try {
    // PURE TEXT PAYLOAD. No images. No multimodal flags causing errors.
    res = await fetch(CHAT_URL, {
      method: 'POST', signal: ac.signal,
      headers: { 
        Authorization: `Bearer ${NVIDIA_API_KEY}`, 
        'Content-Type': 'application/json', 
        Accept: 'text/event-stream'
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: String(prompt).slice(0, 32000) }], // Large context for scripts
        temperature: 0.7,
        top_p: 0.9,
        max_tokens: 8192, // Reasonable limit for script chunks
        stream: true
        // Removed extra_body.enable_thinking to prevent API rejection if model doesn't support it in this context
      }),
    });
  } catch (e) {
    clearTimeout(timer);
    throw new Error(`nemotron-text: ${e.name === 'AbortError' ? `timeout ${TIMEOUT / 1000}s` : e.message}`);
  }
  clearTimeout(timer);
  if (!res.ok) throw new Error(`nemotron-text ${res.status}: ${(await res.text()).slice(0, 200)}`);

  // Stream parser
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '', answer = '';
  
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop();
    
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') continue;
      try {
        const j = JSON.parse(data);
        const content = j.choices?.[0]?.delta?.content;
        if (content) {
          answer += content;
          // Optional: log progress every 50 chars to avoid spam
          if (answer.length % 50 === 0) log(`...${answer.slice(-20)}`);
        }
      } catch {}
    }
  }
  return { text: answer, model };
}
