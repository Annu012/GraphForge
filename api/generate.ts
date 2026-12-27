import type { IncomingMessage, ServerResponse } from 'http';
import type { DevelopmentPlan, ProjectFile, StreamEventPayload } from '../src/types/agent.js';
import { runMultiAgentWorkflow } from '../server/orchestrator.js';

type RequestWithBody = IncomingMessage & {
  body?: unknown;
};

async function readJsonBody(req: RequestWithBody): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as Record<string, unknown>;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function sendJson(res: ServerResponse, statusCode: number, payload: Record<string, unknown>): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export default async function handler(req: RequestWithBody, res: ServerResponse): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length < 4) {
    sendJson(res, 400, {
      error: 'Please enter a short description of the application you want to build.',
    });
    return;
  }
  if (prompt.length > 4000) {
    sendJson(res, 400, {
      error: 'Prompt is too long. Please keep it under 4,000 characters.',
    });
    return;
  }

  const mode: 'create' | 'refine' = body.mode === 'refine' ? 'refine' : 'create';
  const existingFiles: Record<string, ProjectFile> =
    body.existingFiles && typeof body.existingFiles === 'object'
      ? (body.existingFiles as Record<string, ProjectFile>)
      : {};
  const existingPlan: DevelopmentPlan | null =
    body.existingPlan && typeof body.existingPlan === 'object'
      ? (body.existingPlan as DevelopmentPlan)
      : null;

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  const emit = (event: StreamEventPayload) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  try {
    await runMultiAgentWorkflow({
      prompt,
      mode,
      existingFiles,
      existingPlan,
      signal: abortController.signal,
      emit,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unexpected server error while running the workflow.';
    emit({
      type: 'run_error',
      timestamp: Date.now(),
      message,
    });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
}
