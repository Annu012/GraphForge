import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  FileCode2,
  FolderSearch,
  Loader2,
  Send,
  Square,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import type {
  AgentNodeState,
  AgentRole,
  ArchitectureSpec,
  DevelopmentPlan,
  RunMessage,
  TraceEvent,
} from '../types/agent.ts';
import { formatDuration, STARTER_PROMPTS } from '../utils/storage.ts';

interface PipelineRailProps {
  prompt: string;
  onPromptChange: (value: string) => void;
  onSubmit: (promptOverride?: string) => void;
  onStop: () => void;
  isRunning: boolean;
  hasExistingProject: boolean;
  nodeStates: Record<AgentRole, AgentNodeState>;
  plan: DevelopmentPlan | null;
  architecture: ArchitectureSpec | null;
  messages: RunMessage[];
  trace: TraceEvent[];
  errorMessage: string | null;
  onOpenFile: (path: string) => void;
  onOpenPlan: () => void;
  onOpenTrace: () => void;
}

const NODE_META: Array<{ id: AgentRole; label: string }> = [
  { id: 'planner', label: 'Planner' },
  { id: 'architect', label: 'Architect' },
  { id: 'coder', label: 'Coder' },
];

export function PipelineRail({
  prompt,
  onPromptChange,
  onSubmit,
  onStop,
  isRunning,
  hasExistingProject,
  nodeStates,
  plan,
  architecture,
  messages,
  trace,
  errorMessage,
  onOpenFile,
  onOpenPlan,
  onOpenTrace,
}: PipelineRailProps) {
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const [recentCollapsed, setRecentCollapsed] = useState(false);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, trace.length, isRunning]);

  const toolEvents = trace.filter((e) => e.kind === 'tool_call').slice(-12);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!isRunning && prompt.trim().length >= 4) {
        onSubmit();
      }
    }
  };

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-[#0f172a] border-r border-slate-200 dark:border-slate-800 min-h-0">
      {/* Deterministic 3-Node Pipeline Strip */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Execution Graph
          </span>
          <button
            type="button"
            onClick={onOpenTrace}
            className="text-xs text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            View trace
          </button>
        </div>

        <div className="flex items-center justify-between gap-1.5">
          {NODE_META.map((node, index) => {
            const state = nodeStates[node.id];
            const isActive = state.status === 'running';
            const isDone = state.status === 'completed';
            const isErr = state.status === 'error';

            return (
              <div key={node.id} className="flex items-center gap-1.5 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={node.id === 'coder' ? onOpenTrace : onOpenPlan}
                  className={`flex-1 min-w-0 px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isActive
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500'
                      : isDone
                        ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/70 dark:bg-emerald-950/30'
                        : isErr
                          ? 'border-red-200 bg-red-50/50 dark:border-red-900/70 dark:bg-red-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs font-semibold truncate ${
                        isActive
                          ? 'text-blue-700 dark:text-blue-300'
                          : isDone
                            ? 'text-emerald-800 dark:text-emerald-300'
                            : isErr
                              ? 'text-red-700 dark:text-red-300'
                              : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {node.label}
                    </span>
                    {isActive && (
                      <Loader2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-spin shrink-0" />
                    )}
                    {isDone && (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    )}
                    {isErr && (
                      <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                    )}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {isActive
                      ? 'Running'
                      : isDone
                        ? formatDuration(state.durationMs)
                        : isErr
                          ? 'Failed'
                          : 'Idle'}
                  </div>
                </button>
                {index < NODE_META.length - 1 && (
                  <ArrowRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Scrollable Execution Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 min-h-0">
        {!hasExistingProject && messages.length === 0 && !isRunning && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Describe an application
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Your prompt flows through the Planner, Architect, and tool-using Coder agents to generate runnable multi-file code.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Try a starter prompt
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                {STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter.title}
                    type="button"
                    onClick={() => {
                      onPromptChange(starter.prompt);
                      onSubmit(starter.prompt);
                    }}
                    className="w-full px-3.5 py-3 text-left bg-white dark:bg-[#0f172a] hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {starter.title}
                      </span>
                      <span className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                        {starter.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                      {starter.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Messages */}
        {messages.length > 0 && (
          <div className="space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={
                  msg.role === 'user'
                    ? 'p-3 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-sm text-slate-900 dark:text-slate-100'
                    : 'py-2 border-b border-slate-100 dark:border-slate-800/80 last:border-b-0'
                }
              >
                {msg.role === 'agent' && msg.agent && (
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                      {msg.agent} Agent
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                )}
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {msg.text}
                </p>
                {msg.filePaths && msg.filePaths.length > 0 && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5">
                    {msg.filePaths.map((fp) => (
                      <button
                        key={fp}
                        type="button"
                        onClick={() => onOpenFile(fp)}
                        className="text-xs font-mono text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        {fp}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Active Plan Snapshot */}
        {plan && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Plan Summary
              </span>
              <button
                type="button"
                onClick={onOpenPlan}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Full plan
              </button>
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {plan.appName}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              {plan.tagline}
            </p>
          </div>
        )}

        {/* Live Architect Task Checklist */}
        {architecture && architecture.tasks.length > 0 && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Implementation Tasks
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {architecture.tasks.filter((t) => t.status === 'completed').length}/
                {architecture.tasks.length} done
              </span>
            </div>
            <ul className="space-y-2">
              {architecture.tasks.map((task) => (
                <li key={task.id} className="flex items-start gap-2.5 text-xs">
                  <span className="mt-0.5 shrink-0">
                    {task.status === 'completed' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : task.status === 'in_progress' ? (
                      <Loader2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-spin" />
                    ) : (
                      <span className="inline-block w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-600" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`font-medium leading-snug ${
                        task.status === 'completed'
                          ? 'text-slate-500 dark:text-slate-400'
                          : task.status === 'in_progress'
                            ? 'text-slate-900 dark:text-slate-100'
                            : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {task.id}. {task.title}
                    </div>
                    <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                      {task.targetFiles.join(' · ')}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Recent Coder Tool Calls */}
        {toolEvents.length > 0 && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setRecentCollapsed((v) => !v)}
              className="w-full flex items-center justify-between gap-2 mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <span>Tool Activity</span>
              <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
                {recentCollapsed ? 'Show' : `${toolEvents.length} recent`}
              </span>
            </button>
            {!recentCollapsed && (
              <div className="space-y-1">
                {toolEvents.map((ev) => {
                  const Icon =
                    ev.toolName === 'list_files' || ev.toolName === 'read_file'
                      ? FolderSearch
                      : ev.toolName === 'delete_file'
                        ? Trash2
                        : FileCode2;
                  return (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 py-1 text-xs font-mono"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="text-slate-500 dark:text-slate-400 shrink-0">
                          {ev.toolName}
                        </span>
                        {ev.filePath && (
                          <button
                            type="button"
                            onClick={() => onOpenFile(ev.filePath!)}
                            className="text-blue-600 dark:text-blue-400 hover:underline truncate cursor-pointer"
                          >
                            {ev.filePath}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Inline Error State */}
        {errorMessage && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 leading-relaxed"
          >
            <div className="font-semibold mb-0.5">Execution Error</div>
            <p>{errorMessage}</p>
          </div>
        )}

        <div ref={feedEndRef} />
      </div>

      {/* Prompt Composer */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b1120] shrink-0">
        <label htmlFor="gf-prompt" className="sr-only">
          {hasExistingProject ? 'Request a change or feature' : 'Describe your application'}
        </label>
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] focus-within:border-blue-600 dark:focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-600/15 transition-colors">
          <textarea
            id="gf-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isRunning}
            placeholder={
              hasExistingProject
                ? 'Ask for edits, e.g. "Add a dark mode toggle and CSV export button"'
                : 'Describe the app you want to build in plain English...'
            }
            className="w-full resize-none bg-transparent px-3.5 pt-3 pb-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none disabled:opacity-60"
          />
          <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
            <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
              {hasExistingProject ? 'Refines existing workspace' : 'Ctrl/Cmd + Enter to build'}
            </span>
            {isRunning ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-md hover:bg-red-100 dark:hover:bg-red-900/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSubmit()}
                disabled={prompt.trim().length < 4}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Send className="w-3 h-3" />
                {hasExistingProject ? 'Apply Changes' : 'Generate App'}
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
