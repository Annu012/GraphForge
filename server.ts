import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { DevelopmentPlan, ProjectFile, StreamEventPayload } from './src/types/agent.js';
import { runMultiAgentWorkflow } from './server/orchestrator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    configured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  });
});

app.post('/api/generate', async (req, res) => {
  const body = req.body as {
    prompt?: unknown;
    mode?: unknown;
    existingFiles?: unknown;
    existingPlan?: unknown;
  };

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length < 4) {
    res.status(400).json({ error: 'Please enter a short description of the application you want to build.' });
    return;
  }
  if (prompt.length > 4000) {
    res.status(400).json({ error: 'Prompt is too long. Please keep it under 4,000 characters.' });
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

  // Configure Server-Sent Events stream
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
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GraphForge server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
