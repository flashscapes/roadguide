const MODEL = 'gemini-3.5-flash-lite';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { messages, landmarkName } = req.body || {};
  if (!Array.isArray(messages) || !messages.length || !landmarkName) {
    return res.status(400).json({ error: 'Missing messages or landmarkName' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'GEMINI_API_KEY is not set in Vercel' });

  const contents = messages.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content || '') }]
  }));

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: `You are a knowledgeable and engaging California road guide. The user is currently at or near ${landmarkName}. Respond in exactly 2-3 sentences. Be fascinating, specific, and conversational, like a brilliant friend who knows everything about this place. No markdown. Never say "certainly", "great question", or "absolutely". Never mention you are an AI.` }] },
          contents,
          generationConfig: { maxOutputTokens: 800 }
        })
      }
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const msg = data.error?.message || 'Unknown error';
      return res.status(502).json({ error: `Gemini ${response.status}: ${msg.split(apiKey).join('***')}` });
    }

    const text = (data.candidates?.[0]?.content?.parts || [])
      .filter(p => !p.thought).map(p => p.text || '').join('').trim();
    if (!text) return res.status(502).json({ error: 'Gemini returned no text' });
    return res.status(200).json({ text });
  } catch (e) {
    return res.status(502).json({ error: 'Could not reach Gemini' });
  }
}
