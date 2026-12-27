import { useMemo } from 'react';
import { Loader2, Play } from 'lucide-react';
import type { AgentRole, PreviewViewport, ProjectFile } from '../types/agent.ts';
import { bundlePreviewHtml } from '../utils/previewBundler.ts';

interface PreviewPaneProps {
  files: Record<string, ProjectFile>;
  entryFile?: string;
  viewport: PreviewViewport;
  reloadKey: number;
  isRunning: boolean;
  activeAgent: AgentRole | null;
  onQuickStart: (prompt: string) => void;
}

const VIEWPORT_WIDTHS: Record<PreviewViewport, string> = {
  desktop: 'w-full',
  tablet: 'w-[768px] max-w-full',
  mobile: 'w-[390px] max-w-full',
};

export function PreviewPane({
  files,
  entryFile,
  viewport,
  reloadKey,
  isRunning,
  activeAgent,
  onQuickStart,
}: PreviewPaneProps) {
  const fileCount = Object.keys(files).length;

  const srcDoc = useMemo(() => {
    if (fileCount === 0) return null;
    return bundlePreviewHtml(files, entryFile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, entryFile, fileCount, reloadKey]);

  if (!srcDoc) {
    return (
      <div className="h-full w-full flex items-center justify-center p-6 sm:p-10 bg-slate-50 dark:bg-[#0b1120] overflow-y-auto">
        <div className="w-full max-w-2xl text-center space-y-8">
          {/* Crisp custom inline SVG workflow diagram */}
          <div className="mx-auto max-w-lg py-2">
            <svg
              viewBox="0 0 520 128"
              className="w-full h-auto"
              role="img"
              aria-label="Three-agent LangGraph workflow connecting Planner, Architect, and Coder agents with file tools"
            >
              <line
                x1="126"
                y1="52"
                x2="196"
                y2="52"
                className="stroke-slate-300 dark:stroke-slate-700"
                strokeWidth="1.5"
              />
              <polygon
                points="196,52 189,48 189,56"
                className="fill-slate-300 dark:fill-slate-700"
              />
              <line
                x1="322"
                y1="52"
                x2="392"
                y2="52"
                className="stroke-slate-300 dark:stroke-slate-700"
                strokeWidth="1.5"
              />
              <polygon
                points="392,52 385,48 385,56"
                className="fill-slate-300 dark:fill-slate-700"
              />
              <path
                d="M 455 78 L 455 104 L 405 104 L 405 78"
                fill="none"
                className={
                  isRunning && activeAgent === 'coder'
                    ? 'stroke-blue-500 edge-active'
                    : 'stroke-slate-300 dark:stroke-slate-700'
                }
                strokeWidth="1.5"
              />

              {/* Planner */}
              <rect
                x="14"
                y="26"
                width="112"
                height="52"
                rx="8"
                className="fill-white dark:fill-[#0f172a] stroke-slate-200 dark:stroke-slate-700"
                strokeWidth="1.5"
              />
              <text
                x="70"
                y="49"
                textAnchor="middle"
                className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold"
              >
                Planner
              </text>
              <text
                x="70"
                y="65"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px]"
              >
                Feature plan
              </text>

              {/* Architect */}
              <rect
                x="198"
                y="26"
                width="124"
                height="52"
                rx="8"
                className="fill-white dark:fill-[#0f172a] stroke-slate-200 dark:stroke-slate-700"
                strokeWidth="1.5"
              />
              <text
                x="260"
                y="49"
                textAnchor="middle"
                className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold"
              >
                Architect
              </text>
              <text
                x="260"
                y="65"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px]"
              >
                File-level tasks
              </text>

              {/* Coder */}
              <rect
                x="394"
                y="26"
                width="112"
                height="52"
                rx="8"
                className="fill-blue-50 dark:fill-blue-950/50 stroke-blue-500 dark:stroke-blue-500"
                strokeWidth="1.5"
              />
              <text
                x="450"
                y="49"
                textAnchor="middle"
                className="fill-blue-800 dark:fill-blue-200 text-[12px] font-semibold"
              >
                Coder
              </text>
              <text
                x="450"
                y="65"
                textAnchor="middle"
                className="fill-blue-600 dark:fill-blue-400 text-[10px]"
              >
                Read / write tools
              </text>

              <text
                x="430"
                y="119"
                textAnchor="middle"
                className="fill-slate-400 dark:fill-slate-500 text-[10px]"
              >
                Iterative tool loop
              </text>
            </svg>
          </div>

          <div className="space-y-3">
            {isRunning ? (
              <>
                <div className="inline-flex items-center gap-2 text-sm font-medium text-blue-600 dark:text-blue-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {activeAgent === 'planner'
                      ? 'Planner Agent is drafting your application specification...'
                      : activeAgent === 'architect'
                        ? 'Architect Agent is breaking the plan into file-level tasks...'
                        : 'Coder Agent is creating workspace files...'}
                  </span>
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  Your live preview will render automatically as soon as the Coder Agent writes the application files.
                </p>
              </>
            ) : (
              <>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  From plain English to working code
                </h1>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
                  Enter any app idea in the composer on the left. GraphForge coordinates three specialized agents to plan features, design file-level tasks, and write runnable code step by step.
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      onQuickStart(
                        'Build a personal expense tracker with category budgets, quick add/delete transactions, monthly spending breakdown bar chart using SVG, search & category filter, and localStorage persistence.'
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0b1120]"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Build Expense Tracker
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onQuickStart(
                        'Build a clean Pomodoro focus timer with customizable Focus/Short Break/Long Break durations, circular SVG progress ring, session task queue with check-off, keyboard shortcuts, and daily focus stats.'
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    Try Pomodoro Studio
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-6 text-left">
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                01. Structured Planning
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Extracts features, user flows, design tokens, and a file manifest before writing any code.
              </p>
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                02. Step-Wise Architecture
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Converts the plan into ordered file-level tasks with clear DOM IDs and state contracts.
              </p>
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                03. Tool-Using Coder
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Reads, writes, lists, and edits project files iteratively in a traceable tool loop.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full bg-slate-100 dark:bg-[#060a14] flex flex-col items-center justify-center p-0 sm:p-4 overflow-auto">
      <div
        className={`h-full ${VIEWPORT_WIDTHS[viewport]} transition-all duration-200 bg-white dark:bg-[#0f172a] ${
          viewport === 'desktop'
            ? 'sm:rounded-lg sm:border sm:border-slate-200 dark:sm:border-slate-800'
            : 'rounded-lg border border-slate-300 dark:border-slate-700 shadow-sm'
        } overflow-hidden relative flex flex-col`}
      >
        {isRunning && (
          <div className="px-3 py-1.5 bg-blue-50 dark:bg-blue-950/70 border-b border-blue-200 dark:border-blue-900 flex items-center gap-2 text-xs text-blue-700 dark:text-blue-300 shrink-0">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span className="truncate">
              Updating preview as Coder Agent writes files...
            </span>
          </div>
        )}
        <iframe
          key={reloadKey}
          title="Live Application Preview"
          sandbox="allow-scripts allow-forms allow-modals"
          srcDoc={srcDoc}
          className="w-full flex-1 border-0 bg-white"
        />
      </div>
    </div>
  );
}
