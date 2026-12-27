// server.ts
import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// api/generate.ts
var DEFAULT_MODEL = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";
var GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
var TOKEN_BUDGET = 7800;
var TIME_LIMIT_MS = 285e3;
function getGroqKey() {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GROQ_API_KEY is not configured. In Vercel, add GROQ_API_KEY under Project Settings > Environment Variables (check Production) and redeploy."
    );
  }
  return apiKey;
}
function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("Generation cancelled by user."));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
async function callGroq(messages, options) {
  const apiKey = getGroqKey();
  const { signal, deadline, json, tools } = options;
  const promptTokens = Math.ceil(JSON.stringify({ messages, tools }).length / 3.5);
  const maxTokens = Math.min(options.maxTokens, TOKEN_BUDGET - promptTokens);
  if (maxTokens < 1e3) {
    throw new Error(
      "This request is too large for Groq's free token limit. Try a simpler app or a smaller change."
    );
  }
  let failures = 0;
  while (true) {
    if (signal.aborted) throw new Error("Generation cancelled by user.");
    const timeLeft = deadline - Date.now();
    if (timeLeft <= 0) {
      throw new Error("Ran out of time (Vercel 300s limit). Try a simpler app.");
    }
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        messages,
        max_completion_tokens: maxTokens,
        ...DEFAULT_MODEL.startsWith("openai/gpt-oss") ? { reasoning_effort: "low", include_reasoning: false } : {},
        ...json ? { response_format: { type: "json_object" } } : {},
        ...tools ? { tools, tool_choice: "auto" } : {}
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(timeLeft)])
    });
    if (res.ok) {
      const data = await res.json();
      const message = data.choices?.[0]?.message;
      if (!message) throw new Error("Groq returned an empty response.");
      return message;
    }
    const errorText = `${res.status} ${await res.text()}`;
    failures++;
    if (res.status === 429 && failures <= 6) {
      const waitSeconds = Number(res.headers.get("retry-after")) || 20;
      if (waitSeconds <= 70 && Date.now() + waitSeconds * 1e3 < deadline) {
        await sleep((waitSeconds + 1) * 1e3, signal);
        continue;
      }
    }
    const badOutput = /tool_use_failed|json_validate_failed/.test(errorText);
    if ((badOutput || res.status >= 500) && failures <= 2) {
      await sleep(1e3, signal);
      continue;
    }
    throw new Error(errorText);
  }
}
function formatGroqError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  console.error("[GraphForge] pipeline error:", raw);
  const detail = ` Details: ${raw.slice(0, 300)}`;
  if (/^40[13] /.test(raw)) {
    return "Groq API key was rejected. Please verify GROQ_API_KEY in your environment variables." + detail;
  }
  if (/^429 /.test(raw)) {
    return "Groq rate limit reached. Wait a while and try again." + detail;
  }
  if (/^413 /.test(raw)) {
    return "The request is larger than your Groq plan allows." + detail;
  }
  if (/^404 /.test(raw)) {
    return `Groq model "${DEFAULT_MODEL}" is unavailable for your API key.` + detail;
  }
  return raw || "An unexpected error occurred while running the agent pipeline.";
}
function normalizeVirtualPath(inputPath) {
  const cleaned = inputPath.trim().replace(/\\/g, "/").replace(/^(\.\/)+/, "").replace(/^\/+/, "");
  if (!cleaned) {
    throw new Error("File path cannot be empty.");
  }
  if (cleaned.includes("..") || /^[a-zA-Z]:/.test(cleaned)) {
    throw new Error(`Invalid file path "${inputPath}". Only relative workspace paths are allowed.`);
  }
  if (cleaned.length > 160) {
    throw new Error("File path exceeds maximum length.");
  }
  return cleaned;
}
function detectLanguage(filePath) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) return "javascript";
  if (lower.endsWith(".ts") || lower.endsWith(".tsx")) return "typescript";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".md")) return "markdown";
  if (lower.endsWith(".svg")) return "xml";
  if (lower.endsWith(".py")) return "python";
  return "text";
}
var TOOL_DEFS = [
  {
    name: "list_files",
    description: "List all files currently inside the project workspace with their line count and byte size.",
    parameters: {
      type: "object",
      properties: {}
    }
  },
  {
    name: "read_file",
    description: "Read the full text content of an existing file inside the project workspace before editing or referencing it.",
    parameters: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: 'Relative path to the file, e.g. "index.html" or "styles.css".'
        }
      },
      required: ["path"]
    }
  },
  {
    name: "write_file",
    description: "Create a new file or completely overwrite an existing file in the project workspace with complete, production-ready code.",
    parameters: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: 'Relative path to create or update, e.g. "index.html" or "app.js".'
        },
        content: {
          type: "string",
          description: "Complete file content. Never use placeholders or truncated snippets."
        }
      },
      required: ["path", "content"]
    }
  },
  {
    name: "delete_file",
    description: "Delete an obsolete file from the project workspace.",
    parameters: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "Relative path to the file to delete."
        }
      },
      required: ["path"]
    }
  }
];
var CODER_TOOLS = TOOL_DEFS.map((def) => ({ type: "function", function: def }));
function executeWorkspaceTool(workspace, name, args) {
  if (name === "list_files") {
    const entries = Array.from(workspace.values()).sort((a, b) => a.path.localeCompare(b.path)).map((f) => ({
      path: f.path,
      language: f.language,
      lines: f.content.split("\n").length,
      bytes: Buffer.byteLength(f.content, "utf8")
    }));
    return {
      outputText: entries.length === 0 ? "Workspace is currently empty (0 files)." : JSON.stringify(entries, null, 2)
    };
  }
  if (name === "read_file") {
    const rawPath = typeof args.path === "string" ? args.path : "";
    const filePath = normalizeVirtualPath(rawPath);
    const existing = workspace.get(filePath);
    if (!existing) {
      return {
        outputText: `Error: File "${filePath}" does not exist in the workspace.`
      };
    }
    return { outputText: existing.content };
  }
  if (name === "write_file") {
    const rawPath = typeof args.path === "string" ? args.path : "";
    const content = typeof args.content === "string" ? args.content : "";
    const filePath = normalizeVirtualPath(rawPath);
    const file = {
      path: filePath,
      content,
      language: detectLanguage(filePath),
      updatedAt: Date.now()
    };
    workspace.set(filePath, file);
    const lines = content.split("\n").length;
    return {
      outputText: `Successfully wrote ${filePath} (${lines} lines, ${Buffer.byteLength(content, "utf8")} bytes).`,
      updatedFile: file
    };
  }
  if (name === "delete_file") {
    const rawPath = typeof args.path === "string" ? args.path : "";
    const filePath = normalizeVirtualPath(rawPath);
    if (!workspace.has(filePath)) {
      return {
        outputText: `Notice: File "${filePath}" was not found; nothing deleted.`
      };
    }
    workspace.delete(filePath);
    return {
      outputText: `Successfully deleted ${filePath}.`,
      deletedPath: filePath
    };
  }
  return {
    outputText: `Error: Unknown tool "${name}".`
  };
}
var PLANNER_SCHEMA = {
  type: "object",
  properties: {
    appName: { type: "string" },
    tagline: { type: "string" },
    summary: { type: "string" },
    coreFeatures: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" }
        },
        required: ["name", "description"]
      }
    },
    userFlows: {
      type: "array",
      items: { type: "string" }
    },
    designSystem: {
      type: "object",
      properties: {
        theme: { type: "string" },
        primaryColor: { type: "string" },
        accentColor: { type: "string" },
        typography: { type: "string" }
      },
      required: ["theme", "primaryColor", "accentColor", "typography"]
    },
    plannedFiles: {
      type: "array",
      items: {
        type: "object",
        properties: {
          path: { type: "string" },
          purpose: { type: "string" }
        },
        required: ["path", "purpose"]
      }
    }
  },
  required: [
    "appName",
    "tagline",
    "summary",
    "coreFeatures",
    "userFlows",
    "designSystem",
    "plannedFiles"
  ]
};
var ARCHITECT_SCHEMA = {
  type: "object",
  properties: {
    architectureNotes: { type: "string" },
    entryFile: { type: "string" },
    tasks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "integer" },
          title: { type: "string" },
          description: { type: "string" },
          targetFiles: {
            type: "array",
            items: { type: "string" }
          },
          instructions: { type: "string" }
        },
        required: ["id", "title", "description", "targetFiles", "instructions"]
      }
    }
  },
  required: ["architectureNotes", "entryFile", "tasks"]
};
function safeParseJson(raw, label) {
  if (!raw || !raw.trim()) {
    throw new Error(`${label} returned an empty response.`);
  }
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error(`${label} returned invalid JSON.`);
  }
}
async function runMultiAgentWorkflow({
  prompt,
  mode,
  existingFiles,
  existingPlan,
  signal,
  emit
}) {
  const runStart = Date.now();
  let toolCallCount = 0;
  const deadline = runStart + TIME_LIMIT_MS;
  const workspace = /* @__PURE__ */ new Map();
  for (const [k, file] of Object.entries(existingFiles ?? {})) {
    try {
      const normalized = normalizeVirtualPath(k);
      workspace.set(normalized, { ...file, path: normalized });
    } catch {
    }
  }
  const fileManifest = Array.from(workspace.values()).map((f) => `- ${f.path} (${f.content.split("\n").length} lines)`).join("\n");
  emit({
    type: "run_start",
    timestamp: Date.now(),
    message: mode === "refine" ? "Starting refinement graph across Planner, Architect, and Coder agents." : "Starting build graph across Planner, Architect, and Coder agents."
  });
  try {
    getGroqKey();
    const plannerStart = Date.now();
    emit({
      type: "node_start",
      node: "planner",
      agent: "planner",
      timestamp: plannerStart,
      message: mode === "refine" ? "Analyzing your change request against the existing application." : "Extracting product features, user flows, design system, and file layout."
    });
    const plannerPrompt = mode === "refine" ? `Existing app plan:
${JSON.stringify(existingPlan ?? {}, null, 2)}

Existing files:
${fileManifest || "(none)"}

User refinement request:
${prompt}

Produce an updated complete development plan reflecting both the existing app and the requested changes.` : `User application request:
${prompt}

Produce a crisp, complete development plan for a standalone, visually polished browser application built strictly with clean HTML, CSS, and vanilla JavaScript (no build step, no React/Vue/bundler imports required).`;
    const plannerRes = await callGroq(
      [
        {
          role: "system",
          content: `You are the Planner Agent in a deterministic multi-agent software engineering workflow.
Convert the user's plain-English request into a concrete, realistic, well-scoped development plan.
Technical constraints for the generated app:
- Standalone client-side web app running in a sandboxed browser iframe.
- Use clean multi-file structure: index.html, styles.css, and modular classic JS files (e.g., data.js, app.js). Do NOT rely on npm packages, bundlers, or external backend servers.
- Plan 3 to 5 total files (concise, focused, zero bloat).
- Plan 4 to 6 meaningful core features with real client-side state (and localStorage persistence where helpful).
- Choose a cohesive, high-contrast, modern color palette (hex codes) and crisp typography (Google Fonts allowed).
Keep every text field short.
Return only a JSON object matching this JSON schema:
${JSON.stringify(PLANNER_SCHEMA)}`
        },
        { role: "user", content: plannerPrompt }
      ],
      { signal, deadline, maxTokens: 2500, json: true }
    );
    const plan = safeParseJson(plannerRes.content ?? void 0, "Planner Agent");
    emit({
      type: "plan_ready",
      agent: "planner",
      node: "planner",
      timestamp: Date.now(),
      plan,
      message: `Planned "${plan.appName}" with ${plan.coreFeatures.length} features across ${plan.plannedFiles.length} files.`
    });
    emit({
      type: "node_complete",
      node: "planner",
      agent: "planner",
      timestamp: Date.now(),
      durationMs: Date.now() - plannerStart,
      message: `Completed product specification for ${plan.appName}.`
    });
    if (signal.aborted) throw new Error("Generation cancelled by user.");
    const architectStart = Date.now();
    emit({
      type: "node_start",
      node: "architect",
      agent: "architect",
      timestamp: architectStart,
      message: "Breaking development plan into ordered, file-level implementation tasks."
    });
    const architectPrompt = mode === "refine" ? `Updated Development Plan:
${JSON.stringify(plan, null, 2)}

Current workspace files:
${fileManifest || "(none)"}

User change request:
${prompt}

Create 2 to 3 focused, sequential implementation tasks to cleanly apply the requested edits. Always tell the Coder to read existing files before modifying them.` : `Development Plan:
${JSON.stringify(plan, null, 2)}

Create 3 to 4 sequential, file-level implementation tasks so the Coder Agent builds the app incrementally with zero broken references.
Recommended task order:
1. Structure & semantic layout (index.html) referencing styles.css and classic script files (e.g., data.js, app.js).
2. Design system, typography, responsive layout, and states (styles.css).
3. Data layer / state & interactive logic (data.js and/or app.js) matching exact element IDs/classes from index.html.
4. Optional polish task if a separate module/README is helpful.`;
    const architectRes = await callGroq(
      [
        {
          role: "system",
          content: `You are the Architect Agent in a multi-agent code generator.
Convert the Planner's specification into deterministic, step-wise implementation tasks for the Coder Agent.
Rules:
- Every task must specify exact relative targetFiles (e.g., "index.html", "styles.css", "app.js").
- Include exact DOM IDs, CSS class names, state shape, and JS function names in instructions so separate files integrate seamlessly on the first try.
- Use classic <script src="..."></script> tags (in load order before </body>) instead of ES module imports across local files, so the app runs cleanly inside a sandboxed iframe srcDoc.
- Keep tasks tight and focused (2 to 4 tasks max).
Keep every text field short.
Return only a JSON object matching this JSON schema:
${JSON.stringify(ARCHITECT_SCHEMA)}`
        },
        { role: "user", content: architectPrompt }
      ],
      { signal, deadline, maxTokens: 3500, json: true }
    );
    const rawArch = safeParseJson(architectRes.content ?? void 0, "Architect Agent");
    const architecture = {
      architectureNotes: rawArch.architectureNotes,
      entryFile: rawArch.entryFile || "index.html",
      tasks: rawArch.tasks.map((t, idx) => ({
        ...t,
        id: typeof t.id === "number" ? t.id : idx + 1,
        status: "pending"
      }))
    };
    emit({
      type: "architecture_ready",
      agent: "architect",
      node: "architect",
      timestamp: Date.now(),
      architecture,
      message: `Defined ${architecture.tasks.length} sequential implementation tasks.`
    });
    emit({
      type: "node_complete",
      node: "architect",
      agent: "architect",
      timestamp: Date.now(),
      durationMs: Date.now() - architectStart,
      message: `Ready with ${architecture.tasks.length} implementation steps.`
    });
    if (signal.aborted) throw new Error("Generation cancelled by user.");
    const coderStart = Date.now();
    emit({
      type: "node_start",
      node: "coder",
      agent: "coder",
      timestamp: coderStart,
      message: `Executing ${architecture.tasks.length} tasks using workspace file tools.`
    });
    const coderSystemInstruction = `You are the Coder Agent in a multi-agent autonomous code generator.
You have tools to inspect and modify the project workspace: list_files, read_file, write_file, delete_file.
Guidelines:
- Always write COMPLETE, working, self-contained files. Never leave TODOs, stubs, or truncated code.
- Before editing an existing file or wiring JS to HTML, use read_file or list_files to verify exact IDs, class names, and existing code.
- Use classic <script src="..."></script> tags (never type="module" for local relative files) so the preview iframe executes cleanly.
- Use semantic HTML, responsive modern CSS (CSS variables, Flexbox/Grid, crisp spacing, accessible contrast, smooth hover/focus states), and clean interactive JavaScript.
- Include realistic seed data where appropriate so the app looks immediately alive and functional on first load.
- Avoid alert()/confirm()/prompt(); build clean inline UI states or modals instead.
- Never reference unverified external image URLs (no unsplash/picsum/placeholder.com). Use clean inline SVGs or CSS visuals when graphics are needed.
- The model has a small token budget: keep each file compact (under 200 lines) and write one file per tool call.
- Once all target files for the current task are written and complete, reply with a concise 1-sentence summary of what you completed (no code blocks).`;
    for (const task of architecture.tasks) {
      if (signal.aborted) throw new Error("Generation cancelled by user.");
      emit({
        type: "task_update",
        node: "coder",
        agent: "coder",
        taskId: task.id,
        taskStatus: "in_progress",
        timestamp: Date.now(),
        message: `Task ${task.id}: ${task.title}`
      });
      const currentFilesSummary = Array.from(workspace.values()).map((f) => `- ${f.path} (${f.content.split("\n").length} lines)`).join("\n");
      const taskPrompt = `App Name: ${plan.appName}
Design System: ${JSON.stringify(plan.designSystem)}
Architecture Notes: ${architecture.architectureNotes}
Original Request: ${prompt}

Current Workspace Files:
${currentFilesSummary || "(empty workspace)"}

EXECUTE THIS TASK (${task.id} of ${architecture.tasks.length}):
Title: ${task.title}
Description: ${task.description}
Target Files: ${task.targetFiles.join(", ")}
Instructions: ${task.instructions}

Use your tools (list_files, read_file, write_file) to implement this task completely. When finished, output a brief 1-sentence completion note.`;
      const baseMessages = [
        { role: "system", content: coderSystemInstruction },
        { role: "user", content: taskPrompt }
      ];
      let messages = [...baseMessages];
      const written = /* @__PURE__ */ new Set();
      let turns = 0;
      const MAX_TURNS_PER_TASK = 6;
      let taskSummary = "";
      while (turns < MAX_TURNS_PER_TASK) {
        if (signal.aborted) throw new Error("Generation cancelled by user.");
        turns++;
        const reply = await callGroq(messages, {
          signal,
          deadline,
          maxTokens: 6e3,
          tools: CODER_TOOLS
        });
        const functionCalls = reply.tool_calls ?? [];
        if (functionCalls.length === 0) {
          taskSummary = reply.content?.trim() || `Completed ${task.title}.`;
          break;
        }
        const resultMessages = [];
        let wroteThisTurn = false;
        for (const call of functionCalls) {
          const toolName = call.function.name;
          let args = {};
          let parseError = "";
          try {
            args = JSON.parse(call.function.arguments || "{}");
          } catch {
            parseError = "Tool arguments were not valid JSON. Send the call again.";
          }
          toolCallCount++;
          emit({
            type: "tool_call",
            agent: "coder",
            node: "coder",
            toolCallId: call.id,
            toolName,
            toolArgs: toolName === "write_file" ? {
              path: args.path,
              bytes: typeof args.content === "string" ? Buffer.byteLength(args.content, "utf8") : 0,
              lines: typeof args.content === "string" ? args.content.split("\n").length : 0
            } : args,
            filePath: typeof args.path === "string" ? args.path : void 0,
            timestamp: Date.now(),
            message: `${toolName}(${typeof args.path === "string" ? args.path : ""})`
          });
          try {
            if (parseError) throw new Error(parseError);
            const outcome = executeWorkspaceTool(workspace, toolName, args);
            emit({
              type: "tool_result",
              agent: "coder",
              node: "coder",
              toolCallId: call.id,
              toolName,
              filePath: outcome.updatedFile?.path ?? outcome.deletedPath,
              toolResult: outcome.outputText.length > 500 ? `${outcome.outputText.slice(0, 500)}
\u2026 (${outcome.outputText.length} chars)` : outcome.outputText,
              timestamp: Date.now(),
              message: outcome.outputText.slice(0, 120)
            });
            if (outcome.updatedFile) {
              emit({
                type: "file_updated",
                agent: "coder",
                node: "coder",
                file: outcome.updatedFile,
                filePath: outcome.updatedFile.path,
                timestamp: Date.now()
              });
            }
            if (outcome.deletedPath) {
              emit({
                type: "file_deleted",
                agent: "coder",
                node: "coder",
                filePath: outcome.deletedPath,
                timestamp: Date.now()
              });
            }
            if (outcome.updatedFile) {
              written.add(outcome.updatedFile.path);
              wroteThisTurn = true;
            }
            resultMessages.push({ role: "tool", tool_call_id: call.id, content: outcome.outputText });
          } catch (toolErr) {
            const errMsg = toolErr instanceof Error ? toolErr.message : String(toolErr);
            emit({
              type: "tool_result",
              agent: "coder",
              node: "coder",
              toolCallId: call.id,
              toolName,
              toolResult: `Error: ${errMsg}`,
              timestamp: Date.now(),
              message: `Tool error: ${errMsg}`
            });
            resultMessages.push({ role: "tool", tool_call_id: call.id, content: `Error: ${errMsg}` });
          }
        }
        if (task.targetFiles.length > 0 && task.targetFiles.every((f) => written.has(f.replace(/^(\.?\/)+/, "")))) {
          break;
        }
        messages = wroteThisTurn ? [
          ...baseMessages,
          {
            role: "user",
            content: `Already written for this task: ${[...written].join(", ")}. Write any remaining target files, otherwise reply with a one-sentence summary.`
          }
        ] : [...messages, { role: "assistant", content: reply.content, tool_calls: functionCalls }, ...resultMessages];
      }
      emit({
        type: "task_update",
        node: "coder",
        agent: "coder",
        taskId: task.id,
        taskStatus: "completed",
        timestamp: Date.now(),
        message: taskSummary || `Finished task ${task.id}: ${task.title}`
      });
    }
    emit({
      type: "node_complete",
      node: "coder",
      agent: "coder",
      timestamp: Date.now(),
      durationMs: Date.now() - coderStart,
      message: `Generated ${workspace.size} workspace files across ${toolCallCount} tool calls.`
    });
    emit({
      type: "run_complete",
      timestamp: Date.now(),
      totalDurationMs: Date.now() - runStart,
      toolCallCount,
      fileCount: workspace.size,
      message: `Application "${plan.appName}" built successfully with ${workspace.size} files.`
    });
  } catch (err) {
    emit({
      type: "run_error",
      timestamp: Date.now(),
      message: formatGroqError(err)
    });
  }
}
async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") {
    return req.body;
  }
  if (typeof req.body === "string" && req.body.trim()) {
    return JSON.parse(req.body);
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}
function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(payload));
}
async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed. Use POST." });
    return;
  }
  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: "Invalid JSON request body." });
    return;
  }
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt || prompt.length < 4) {
    sendJson(res, 400, {
      error: "Please enter a short description of the application you want to build."
    });
    return;
  }
  if (prompt.length > 4e3) {
    sendJson(res, 400, {
      error: "Prompt is too long. Please keep it under 4,000 characters."
    });
    return;
  }
  const mode = body.mode === "refine" ? "refine" : "create";
  const existingFiles = body.existingFiles && typeof body.existingFiles === "object" ? body.existingFiles : {};
  const existingPlan = body.existingPlan && typeof body.existingPlan === "object" ? body.existingPlan : null;
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  const abortController = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });
  const emit = (event) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(`data: ${JSON.stringify(event)}

`);
  };
  try {
    await runMultiAgentWorkflow({
      prompt,
      mode,
      existingFiles,
      existingPlan,
      signal: abortController.signal,
      emit
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error while running the workflow.";
    emit({
      type: "run_error",
      timestamp: Date.now(),
      message
    });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
}

// api/health.ts
function handler2(_req, res) {
  const configured = Boolean(process.env.GROQ_API_KEY?.trim());
  const note = configured ? "Ready" : "GROQ_API_KEY is not set for this environment. Add it in Vercel Project Settings > Environment Variables (Production) and redeploy.";
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({ ok: true, configured, note }));
}

// server.ts
var __dirname = path.dirname(fileURLToPath(import.meta.url));
var app = express();
var PORT = Number(process.env.PORT || 3e3);
app.use(express.json({ limit: "5mb" }));
app.get("/api/health", (req, res) => {
  handler2(req, res);
});
app.post("/api/generate", (req, res) => {
  void handler(req, res);
});
async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`GraphForge server running on http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
