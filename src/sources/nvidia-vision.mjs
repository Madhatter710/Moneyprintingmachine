const NVIDIA_API_KEY = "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";
const CHAT_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const TIMEOUT = parseInt(process.env.NVIDIA_TIMEOUT_MS || '120000', 10);

export async function nvidiaVision({ prompt, imageUrl, imageBuffer, model = 'mistralai/mistral-large-4-1t-a52b', log = () => {} }) {
  const url = imageUrl || (imageBuffer ? `data:image/jpeg;base64,${imageBuffer.toString('base64')}` : null);
  if (!url) throw new Error('nvidiaVision requires an image (imageUrl or imageBuffer)');

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT);
  let res;
  try {
    res = await fetch(CHAT_URL, {
      method: 'POST', signal: ac.signal,
      headers: { 
        Authorization: `Bearer ${NVIDIA_API_KEY}`, 
        'Content-Type': 'application/json', 
        Accept: 'application/json'
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: [
          { type: 'text', text: String(prompt).slice(0, 8000) },
          { type: 'image_url', image_url: { url } },
        ] }],
        temperature: 0.5,
        top_p: 1,
        max_tokens: 4096,
        stream: false 
      }),
    });
  } catch (e) {
    clearTimeout(timer);
    throw new Error(`mistral-vision: ${e.name === 'AbortError' ? `timeout ${TIMEOUT / 1000}s` : e.message}`);
  }
  clearTimeout(timer);
  if (!res.ok) throw new Error(`mistral-vision ${res.status}: ${(await res.text()).slice(0, 200)}`);

  const j = await res.json();
  const content = j.choices?.[0]?.message?.content || '';
  return { answer: content, reasoning: content, model };
}
