import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { LANGGRAPH_PYTHON_BLUEPRINT } from '../data/pythonBlueprint.ts';

export function AboutView() {
  const [copied, setCopied] = useState(false);

  const handleCopyPython = async () => {
    try {
      await navigator.clipboard.writeText(LANGGRAPH_PYTHON_BLUEPRINT);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50/60 dark:bg-[#0b1120]">
      <div className="max-w-4xl mx-auto p-6 sm:p-8 space-y-10">
        <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Architecture & Agent Responsibilities
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed max-w-2xl">
            GraphForge implements a deterministic three-agent code generation pipeline modeled on LangGraph state graphs. Each stage produces structured, inspectable output before handing off to the next node.
          </p>
        </div>

        {/* Agent Responsibilities Table */}
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Agent Responsibilities
          </h2>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3 w-44">Agent</th>
                  <th className="px-5 py-3">Responsibility</th>
                  <th className="px-5 py-3 w-52">Output</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                <tr>
                  <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-slate-100 align-top">
                    Planner Agent
                  </td>
                  <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400 leading-relaxed">
                    Understands the plain-English prompt and extracts the complete development plan, user flows, visual palette, and planned files.
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-400 align-top">
                    DevelopmentPlan JSON
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-slate-100 align-top">
                    Architect Agent
                  </td>
                  <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400 leading-relaxed">
                    Converts the high-level plan into step-wise implementation tasks and defines file-level instructions so separate modules align cleanly.
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-400 align-top">
                    ArchitectureSpec JSON
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-slate-100 align-top">
                    Coder Agent
                  </td>
                  <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400 leading-relaxed">
                    Executes each task iteratively using workspace tools to inspect existing code, create new files, and apply targeted modifications.
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-400 align-top">
                    Runnable project files
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Developer Tools Table */}
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Workspace Tools
          </h2>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3 w-48">Tool</th>
                  <th className="px-5 py-3">Behavior</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                <tr>
                  <td className="px-5 py-3 font-mono text-xs text-blue-600 dark:text-blue-400">
                    list_files()
                  </td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-400">
                    Returns all relative file paths in the virtual workspace along with line counts and byte sizes.
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3 font-mono text-xs text-blue-600 dark:text-blue-400">
                    read_file(path)
                  </td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-400">
                    Reads the current content of a file before modifying it or referencing its element IDs and functions.
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3 font-mono text-xs text-blue-600 dark:text-blue-400">
                    write_file(path, content)
                  </td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-400">
                    Validates the path, writes complete file contents, and streams updates immediately to Code and Preview.
                  </td>
                </tr>
                <tr>
                  <td className="px-5 py-3 font-mono text-xs text-blue-600 dark:text-blue-400">
                    delete_file(path)
                  </td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-400">
                    Removes an obsolete file from the project workspace.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Reference Python LangGraph Implementation */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Python LangGraph Reference Blueprint
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Starter skeleton matching this workflow for Python 3.11+ with LangGraph and Groq (openai/gpt-oss-120b).
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyPython}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Python
                </>
              )}
            </button>
          </div>
          <pre className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] font-mono text-xs leading-6 text-slate-800 dark:text-slate-200 overflow-x-auto">
            <code>{LANGGRAPH_PYTHON_BLUEPRINT}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
