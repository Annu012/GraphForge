import type { IncomingMessage, ServerResponse } from 'http';

export default function handler(_req: IncomingMessage, res: ServerResponse): void {
  const raw = process.env.GEMINI_API_KEY;
  const configured = Boolean(raw && raw.trim() && raw !== 'MY_GEMINI_API_KEY');
  const note = !raw
    ? 'GEMINI_API_KEY is not set for this environment. Add it in Vercel Project Settings > Environment Variables (Production) and redeploy.'
    : raw === 'MY_GEMINI_API_KEY'
      ? 'GEMINI_API_KEY is still set to the placeholder value. Replace it with your real Gemini API key and redeploy.'
      : !raw.trim()
        ? 'GEMINI_API_KEY is empty. Set a valid Gemini API key and redeploy.'
        : 'Ready';

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ ok: true, configured, note }));
}
