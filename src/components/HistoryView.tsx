import { useMemo, useState } from 'react';
import { FolderOpen, Search, Trash2 } from 'lucide-react';
import type { SavedProject } from '../types/agent.ts';
import { formatRelativeTime } from '../utils/storage.ts';

interface HistoryViewProps {
  projects: SavedProject[];
  currentProjectId: string | null;
  onOpenProject: (project: SavedProject) => void;
  onDeleteProject: (id: string) => void;
  onStartNew: () => void;
}

export function HistoryView({
  projects,
  currentProjectId,
  onOpenProject,
  onDeleteProject,
  onStartNew,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.prompt.toLowerCase().includes(q)
        );
      });
  }, [projects, query]);

  return (
    <div className="h-full overflow-y-auto bg-slate-50/60 dark:bg-[#0b1120]">
      <div className="max-w-5xl mx-auto p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Project History
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Generated projects are saved locally in your browser so you can reopen, inspect, or refine them anytime.
            </p>
          </div>
          {projects.length > 0 && (
            <div className="relative min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search projects..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
              />
            </div>
          )}
        </div>

        {projects.length === 0 ? (
          <div className="py-16 text-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              No saved projects yet
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
              Generate your first application in the workspace and it will automatically appear here.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onStartNew}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
              >
                Open Workspace
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3">Project</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Files</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Tool Calls</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Updated</th>
                  <th className="px-5 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                    >
                      No projects match &ldquo;{query}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  filtered.map((project) => {
                    const isCurrent = project.id === currentProjectId;
                    const fileCount = Object.keys(project.files).length;
                    return (
                      <tr
                        key={project.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-5 py-3.5 max-w-md">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {project.name}
                            </span>
                            {isCurrent && (
                              <span className="text-xs text-blue-600 dark:text-blue-400 whitespace-nowrap shrink-0">
                                Current
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {project.prompt}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {fileCount}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {project.toolCallCount}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatRelativeTime(project.updatedAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenProject(project)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <FolderOpen className="w-3.5 h-3.5" />
                              Open
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteProject(project.id)}
                              aria-label={`Delete ${project.name}`}
                              className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
