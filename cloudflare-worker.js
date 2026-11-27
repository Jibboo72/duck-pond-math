// Duck Pond Math homework helper.
// Keeps the Anthropic API key secret. Only answers the Duck Pond Math site, and only with the family code.
const ALLOWED = ['https://jibboo72.github.io'];
const MODEL = 'claude-sonnet-5-5';

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0],
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    const reply = (obj, status = 200) =>
      new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST' || !ALLOWED.includes(origin)) return reply({ error: 'not_allowed' }, 403);

    let body;
    try { body = await req.json(); } catch { return reply({ error: 'bad_request' }, 400); }

    const code = String(body.code || '').trim().toLowerCase();
    if (!env.FAMILY_CODE || code !== env.FAMILY_CODE.trim().toLowerCase()) return reply({ error: 'bad_code' }, 401);

    const prompt = String(body.prompt || '').slice(0, 8000);
    const image = typeof body.image === 'string' ? body.image : '';
    if (!prompt) return reply({ error: 'bad_request' }, 400);
    if (image.length > 4000000) return reply({ error: 'too_big' }, 413);

    const content = [];
    if (image) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } });
    content.push({ type: 'text', text: prompt });

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: Math.min(Number(body.maxTokens) || 3000, 4000),
        messages: [{ role: 'user', content }],
      }),
    });

    if (r.status === 429) return reply({ error: 'rate_limited' }, 429);
    if (!r.ok) return reply({ error: 'upstream', status: r.status }, 502);

    const data = await r.json();
    const text = (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    return reply({ text });
  },
};
