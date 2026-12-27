import type { IncomingMessage, ServerResponse } from 'http';

export default function handler(_req: IncomingMessage, res: ServerResponse): void {
  const configured = Boolean(process.env.GROQ_API_KEY?.trim());
  const note = configured
    ? 'Ready'
    : 'GROQ_API_KEY is not set for this environment. Add it in Vercel Project Settings > Environment Variables (Production) and redeploy.';

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ ok: true, configured, note }));
}
