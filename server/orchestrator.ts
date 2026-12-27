import type {
  ArchitectureSpec,
  DevelopmentPlan,
  ProjectFile,
  StreamEventPayload,
  ToolName,
} from '../src/types/agent.js';
import { DEFAULT_MODEL, formatGeminiError, getGeminiClient, withRetry } from './gemini.js';
import { CODER_TOOLS, executeWorkspaceTool, normalizeVirtualPath } from './tools.js';

type EmitFn = (event: StreamEventPayload) => void;

export interface WorkflowInput {
  prompt: string;
  mode: 'create' | 'refine';
  existingFiles: Record<string, ProjectFile>;
  existingPlan?: DevelopmentPlan | null;
  signal: AbortSignal;
  emit: EmitFn;
}

const PLANNER_SCHEMA = {
  type: 'object',
  properties: {
    appName: { type: 'string' },
    tagline: { type: 'string' },
    summary: { type: 'string' },
    coreFeatures: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
        },
        required: ['name', 'description'],
      },
    },
    userFlows: {
      type: 'array',
      items: { type: 'string' },
    },
    designSystem: {
      type: 'object',
      properties: {
        theme: { type: 'string' },
        primaryColor: { type: 'string' },
        accentColor: { type: 'string' },
        typography: { type: 'string' },
      },
      required: ['theme', 'primaryColor', 'accentColor', 'typography'],
    },
    plannedFiles: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          purpose: { type: 'string' },
        },
        required: ['path', 'purpose'],
      },
    },
  },
  required: [
    'appName',
    'tagline',
    'summary',
    'coreFeatures',
    'userFlows',
    'designSystem',
    'plannedFiles',
  ],
};

const ARCHITECT_SCHEMA = {
  type: 'object',
  properties: {
    architectureNotes: { type: 'string' },
    entryFile: { type: 'string' },
    tasks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          title: { type: 'string' },
          description: { type: 'string' },
          targetFiles: {
            type: 'array',
            items: { type: 'string' },
          },
          instructions: { type: 'string' },
        },
        required: ['id', 'title', 'description', 'targetFiles', 'instructions'],
      },
    },
  },
  required: ['architectureNotes', 'entryFile', 'tasks'],
};

function safeParseJson<T>(raw: string | undefined, label: string): T {
  if (!raw || !raw.trim()) {
    throw new Error(`${label} returned an empty response.`);
  }
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as T;
    }
    throw new Error(`${label} returned invalid JSON.`);
  }
}

export async function runMultiAgentWorkflow({
  prompt,
  mode,
  existingFiles,
  existingPlan,
  signal,
  emit,
}: WorkflowInput): Promise<void> {
  const runStart = Date.now();
  let toolCallCount = 0;

  // Hydrate virtual workspace
  const workspace = new Map<string, ProjectFile>();
  for (const [k, file] of Object.entries(existingFiles ?? {})) {
    try {
      const normalized = normalizeVirtualPath(k);
      workspace.set(normalized, { ...file, path: normalized });
    } catch {
      // Skip invalid entries
    }
  }

  const fileManifest = Array.from(workspace.values())
    .map((f) => `- ${f.path} (${f.content.split('\n').length} lines)`)
    .join('\n');

  emit({
    type: 'run_start',
    timestamp: Date.now(),
    message:
      mode === 'refine'
        ? 'Starting refinement graph across Planner, Architect, and Coder agents.'
        : 'Starting build graph across Planner, Architect, and Coder agents.',
  });

  try {
    const ai = getGeminiClient();

    // ------------------------------------------------------------------
    // NODE 1: PLANNER AGENT
    // ------------------------------------------------------------------
    const plannerStart = Date.now();
    emit({
      type: 'node_start',
      node: 'planner',
      agent: 'planner',
      timestamp: plannerStart,
      message:
        mode === 'refine'
          ? 'Analyzing your change request against the existing application.'
          : 'Extracting product features, user flows, design system, and file layout.',
    });

    const plannerPrompt =
      mode === 'refine'
        ? `Existing app plan:\n${JSON.stringify(existingPlan ?? {}, null, 2)}\n\nExisting files:\n${fileManifest || '(none)'}\n\nUser refinement request:\n${prompt}\n\nProduce an updated complete development plan reflecting both the existing app and the requested changes.`
        : `User application request:\n${prompt}\n\nProduce a crisp, complete development plan for a standalone, visually polished browser application built strictly with clean HTML, CSS, and vanilla JavaScript (no build step, no React/Vue/bundler imports required).`;

    const plannerRes = await withRetry(
      () =>
        ai.interactions.create({
          model: DEFAULT_MODEL,
          input: plannerPrompt,
          system_instruction: `You are the Planner Agent in a deterministic multi-agent software engineering workflow.
Convert the user's plain-English request into a concrete, realistic, well-scoped development plan.
Technical constraints for the generated app:
- Standalone client-side web app running in a sandboxed browser iframe.
- Use clean multi-file structure: index.html, styles.css, and modular classic JS files (e.g., data.js, app.js). Do NOT rely on npm packages, bundlers, or external backend servers.
- Plan 3 to 5 total files (concise, focused, zero bloat).
- Plan 4 to 6 meaningful core features with real client-side state (and localStorage persistence where helpful).
- Choose a cohesive, high-contrast, modern color palette (hex codes) and crisp typography (Google Fonts allowed).
Return strictly valid JSON matching the requested schema.`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: PLANNER_SCHEMA,
          },
          generation_config: {
            thinking_level: 'low',
          },
          store: false,
        }),
      signal
    );

    const plan = safeParseJson<DevelopmentPlan>(plannerRes.output_text, 'Planner Agent');
    const plannerDuration = Date.now() - plannerStart;

    emit({
      type: 'plan_ready',
      agent: 'planner',
      node: 'planner',
      timestamp: Date.now(),
      plan,
      message: `Planned "${plan.appName}" with ${plan.coreFeatures.length} features across ${plan.plannedFiles.length} files.`,
    });
    emit({
      type: 'node_complete',
      node: 'planner',
      agent: 'planner',
      timestamp: Date.now(),
      durationMs: plannerDuration,
      message: `Completed product specification for ${plan.appName}.`,
    });

    if (signal.aborted) throw new Error('Generation cancelled by user.');

    // ------------------------------------------------------------------
    // NODE 2: ARCHITECT AGENT
    // ------------------------------------------------------------------
    const architectStart = Date.now();
    emit({
      type: 'node_start',
      node: 'architect',
      agent: 'architect',
      timestamp: architectStart,
      message: 'Breaking development plan into ordered, file-level implementation tasks.',
    });

    const architectPrompt =
      mode === 'refine'
        ? `Updated Development Plan:\n${JSON.stringify(plan, null, 2)}\n\nCurrent workspace files:\n${fileManifest || '(none)'}\n\nUser change request:\n${prompt}\n\nCreate 2 to 3 focused, sequential implementation tasks to cleanly apply the requested edits. Always tell the Coder to read existing files before modifying them.`
        : `Development Plan:\n${JSON.stringify(plan, null, 2)}\n\nCreate 3 to 4 sequential, file-level implementation tasks so the Coder Agent builds the app incrementally with zero broken references.
Recommended task order:
1. Structure & semantic layout (index.html) referencing styles.css and classic script files (e.g., data.js, app.js).
2. Design system, typography, responsive layout, and states (styles.css).
3. Data layer / state & interactive logic (data.js and/or app.js) matching exact element IDs/classes from index.html.
4. Optional polish task if a separate module/README is helpful.`;

    const architectRes = await withRetry(
      () =>
        ai.interactions.create({
          model: DEFAULT_MODEL,
          input: architectPrompt,
          system_instruction: `You are the Architect Agent in a multi-agent code generator.
Convert the Planner's specification into deterministic, step-wise implementation tasks for the Coder Agent.
Rules:
- Every task must specify exact relative targetFiles (e.g., "index.html", "styles.css", "app.js").
- Include exact DOM IDs, CSS class names, state shape, and JS function names in instructions so separate files integrate seamlessly on the first try.
- Use classic <script src="..."></script> tags (in load order before </body>) instead of ES module imports across local files, so the app runs cleanly inside a sandboxed iframe srcDoc.
- Keep tasks tight and focused (2 to 4 tasks max).
Return strictly valid JSON matching the requested schema.`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: ARCHITECT_SCHEMA,
          },
          generation_config: {
            thinking_level: 'low',
          },
          store: false,
        }),
      signal
    );

    const rawArch = safeParseJson<Omit<ArchitectureSpec, 'tasks'> & {
      tasks: Array<Omit<ArchitectureSpec['tasks'][number], 'status'>>;
    }>(architectRes.output_text, 'Architect Agent');

    const architecture: ArchitectureSpec = {
      architectureNotes: rawArch.architectureNotes,
      entryFile: rawArch.entryFile || 'index.html',
      tasks: rawArch.tasks.map((t, idx) => ({
        ...t,
        id: typeof t.id === 'number' ? t.id : idx + 1,
        status: 'pending',
      })),
    };

    const architectDuration = Date.now() - architectStart;
    emit({
      type: 'architecture_ready',
      agent: 'architect',
      node: 'architect',
      timestamp: Date.now(),
      architecture,
      message: `Defined ${architecture.tasks.length} sequential implementation tasks.`,
    });
    emit({
      type: 'node_complete',
      node: 'architect',
      agent: 'architect',
      timestamp: Date.now(),
      durationMs: architectDuration,
      message: `Ready with ${architecture.tasks.length} implementation steps.`,
    });

    if (signal.aborted) throw new Error('Generation cancelled by user.');

    // ------------------------------------------------------------------
    // NODE 3: CODER AGENT (Iterative Tool-Calling Loop per Task)
    // ------------------------------------------------------------------
    const coderStart = Date.now();
    emit({
      type: 'node_start',
      node: 'coder',
      agent: 'coder',
      timestamp: coderStart,
      message: `Executing ${architecture.tasks.length} tasks using workspace file tools.`,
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
- Once all target files for the current task are written and complete, reply with a concise 1-sentence summary of what you completed (no code blocks).`;

    for (const task of architecture.tasks) {
      if (signal.aborted) throw new Error('Generation cancelled by user.');

      emit({
        type: 'task_update',
        node: 'coder',
        agent: 'coder',
        taskId: task.id,
        taskStatus: 'in_progress',
        timestamp: Date.now(),
        message: `Task ${task.id}: ${task.title}`,
      });

      const currentFilesSummary = Array.from(workspace.values())
        .map((f) => `- ${f.path} (${f.content.split('\n').length} lines)`)
        .join('\n');

      const taskPrompt = `App Name: ${plan.appName}
Design System: ${JSON.stringify(plan.designSystem)}
Architecture Notes: ${architecture.architectureNotes}
Original Request: ${prompt}

Current Workspace Files:
${currentFilesSummary || '(empty workspace)'}

EXECUTE THIS TASK (${task.id} of ${architecture.tasks.length}):
Title: ${task.title}
Description: ${task.description}
Target Files: ${task.targetFiles.join(', ')}
Instructions: ${task.instructions}

Use your tools (list_files, read_file, write_file) to implement this task completely. When finished, output a brief 1-sentence completion note.`;

      // Stateless multi-turn step history (store: false)
      const conversationSteps: Array<Record<string, unknown>> = [
        {
          type: 'user_input',
          content: [{ type: 'text', text: taskPrompt }],
        },
      ];

      let turns = 0;
      const MAX_TURNS_PER_TASK = 6;
      let taskSummary = '';

      while (turns < MAX_TURNS_PER_TASK) {
        if (signal.aborted) throw new Error('Generation cancelled by user.');
        turns++;

        const interaction = await withRetry(
          () =>
            ai.interactions.create({
              model: DEFAULT_MODEL,
              input: conversationSteps as never,
              system_instruction: coderSystemInstruction,
              tools: CODER_TOOLS,
              generation_config: {
                thinking_level: 'low',
              },
              store: false,
            }),
          signal
        );

        const steps = interaction.steps ?? [];
        conversationSteps.push(...(steps as unknown as Array<Record<string, unknown>>));

        const functionCalls = steps.filter(
          (step): step is Extract<typeof step, { type: 'function_call' }> =>
            step.type === 'function_call'
        );

        if (functionCalls.length === 0) {
          taskSummary = interaction.output_text?.trim() || `Completed ${task.title}.`;
          break;
        }

        const resultSteps: Array<Record<string, unknown>> = [];
        for (const call of functionCalls) {
          const toolName = call.name as ToolName;
          const args =
            call.arguments && typeof call.arguments === 'object'
              ? (call.arguments as Record<string, unknown>)
              : {};
          toolCallCount++;

          emit({
            type: 'tool_call',
            agent: 'coder',
            node: 'coder',
            toolCallId: call.id,
            toolName,
            toolArgs:
              toolName === 'write_file'
                ? {
                    path: args.path,
                    bytes:
                      typeof args.content === 'string'
                        ? Buffer.byteLength(args.content, 'utf8')
                        : 0,
                    lines: typeof args.content === 'string' ? args.content.split('\n').length : 0,
                  }
                : args,
            filePath: typeof args.path === 'string' ? args.path : undefined,
            timestamp: Date.now(),
            message: `${toolName}(${typeof args.path === 'string' ? args.path : ''})`,
          });

          try {
            const outcome = executeWorkspaceTool(workspace, toolName, args);

            emit({
              type: 'tool_result',
              agent: 'coder',
              node: 'coder',
              toolCallId: call.id,
              toolName,
              filePath: outcome.updatedFile?.path ?? outcome.deletedPath,
              toolResult:
                outcome.outputText.length > 500
                  ? `${outcome.outputText.slice(0, 500)}\n… (${outcome.outputText.length} chars)`
                  : outcome.outputText,
              timestamp: Date.now(),
              message: outcome.outputText.slice(0, 120),
            });

            if (outcome.updatedFile) {
              emit({
                type: 'file_updated',
                agent: 'coder',
                node: 'coder',
                file: outcome.updatedFile,
                filePath: outcome.updatedFile.path,
                timestamp: Date.now(),
              });
            }
            if (outcome.deletedPath) {
              emit({
                type: 'file_deleted',
                agent: 'coder',
                node: 'coder',
                filePath: outcome.deletedPath,
                timestamp: Date.now(),
              });
            }

            resultSteps.push({
              type: 'function_result',
              call_id: call.id,
              name: call.name,
              result: outcome.outputText,
            });
          } catch (toolErr) {
            const errMsg = toolErr instanceof Error ? toolErr.message : String(toolErr);
            emit({
              type: 'tool_result',
              agent: 'coder',
              node: 'coder',
              toolCallId: call.id,
              toolName,
              toolResult: `Error: ${errMsg}`,
              timestamp: Date.now(),
              message: `Tool error: ${errMsg}`,
            });
            resultSteps.push({
              type: 'function_result',
              call_id: call.id,
              name: call.name,
              result: `Error: ${errMsg}`,
            });
          }
        }

        conversationSteps.push(...resultSteps);
      }

      emit({
        type: 'task_update',
        node: 'coder',
        agent: 'coder',
        taskId: task.id,
        taskStatus: 'completed',
        timestamp: Date.now(),
        message: taskSummary || `Finished task ${task.id}: ${task.title}`,
      });
    }

    const coderDuration = Date.now() - coderStart;
    emit({
      type: 'node_complete',
      node: 'coder',
      agent: 'coder',
      timestamp: Date.now(),
      durationMs: coderDuration,
      message: `Generated ${workspace.size} workspace files across ${toolCallCount} tool calls.`,
    });

    emit({
      type: 'run_complete',
      timestamp: Date.now(),
      totalDurationMs: Date.now() - runStart,
      toolCallCount,
      fileCount: workspace.size,
      message: `Application "${plan.appName}" built successfully with ${workspace.size} files.`,
    });
  } catch (err) {
    const message = formatGeminiError(err);
    emit({
      type: 'run_error',
      timestamp: Date.now(),
      message,
    });
  }
}
