import { Check, Loader2 } from 'lucide-react';
import type { ArchitectureSpec, DevelopmentPlan } from '../types/agent.ts';

interface PlanPaneProps {
  plan: DevelopmentPlan | null;
  architecture: ArchitectureSpec | null;
  onOpenFile: (path: string) => void;
  filesExist: Record<string, unknown>;
}

export function PlanPane({ plan, architecture, onOpenFile, filesExist }: PlanPaneProps) {
  if (!plan && !architecture) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-slate-50 dark:bg-[#0b1120]">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          No plan generated yet
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm leading-relaxed">
          Once you run a prompt, the Planner Agent&apos;s specification and the Architect Agent&apos;s file-level tasks will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-slate-50/60 dark:bg-[#0b1120]">
      <div className="max-w-4xl mx-auto p-6 sm:p-8 space-y-10">
        {/* Planner Agent Section */}
        {plan && (
          <section className="space-y-6">
            <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                01. Planner Agent Specification
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {plan.appName}
              </h2>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 mt-1">
                {plan.tagline}
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-3 leading-relaxed max-w-3xl">
                {plan.summary}
              </p>
            </div>

            {/* Design System Tokens */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Theme</div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                  {plan.designSystem.theme}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Primary Color</div>
                <div className="flex items-center gap-2 mt-1">
                  <span
                    className="w-3.5 h-3.5 rounded border border-slate-200 dark:border-slate-700 shrink-0"
                    style={{ backgroundColor: plan.designSystem.primaryColor }}
                  />
                  <span className="text-sm font-mono text-slate-900 dark:text-slate-100">
                    {plan.designSystem.primaryColor}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Accent Color</div>
                <div className="flex items-center gap-2 mt-1">
                  <span
                    className="w-3.5 h-3.5 rounded border border-slate-200 dark:border-slate-700 shrink-0"
                    style={{ backgroundColor: plan.designSystem.accentColor }}
                  />
                  <span className="text-sm font-mono text-slate-900 dark:text-slate-100">
                    {plan.designSystem.accentColor}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Typography</div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1 truncate">
                  {plan.designSystem.typography}
                </div>
              </div>
            </div>

            {/* Core Features & User Flows */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-2">
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Core Features
                </h3>
                <ul className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
                  {plan.coreFeatures.map((feat, idx) => (
                    <li key={idx} className="py-3">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {feat.name}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        {feat.description}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Planned Files
                </h3>
                <ul className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
                  {plan.plannedFiles.map((file, idx) => {
                    const exists = Boolean(filesExist[file.path]);
                    return (
                      <li key={idx} className="py-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          {exists ? (
                            <button
                              type="button"
                              onClick={() => onOpenFile(file.path)}
                              className="text-sm font-mono font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              {file.path}
                            </button>
                          ) : (
                            <span className="text-sm font-mono font-medium text-slate-800 dark:text-slate-200">
                              {file.path}
                            </span>
                          )}
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                            {file.purpose}
                          </p>
                        </div>
                        <span className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                          {exists ? 'Created' : 'Planned'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            {plan.userFlows.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  User Flows
                </h3>
                <ol className="space-y-1.5 text-sm text-slate-600 dark:text-slate-400 list-decimal list-inside">
                  {plan.userFlows.map((flow, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {flow}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>
        )}

        {/* Architect Agent Section */}
        {architecture && (
          <section className="space-y-5 pt-6 border-t border-slate-200 dark:border-slate-800">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                02. Architect Agent Implementation Plan
              </div>
              <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Sequential Build Tasks
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed max-w-3xl">
                {architecture.architectureNotes}
              </p>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-[#0f172a] overflow-hidden">
              {architecture.tasks.map((task) => (
                <div key={task.id} className="p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="mt-0.5 shrink-0">
                        {task.status === 'completed' ? (
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        ) : task.status === 'in_progress' ? (
                          <Loader2 className="w-4 h-4 text-blue-600 dark:text-blue-400 animate-spin" />
                        ) : (
                          <span className="inline-block w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {task.id}. {task.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                          {task.description}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 capitalize whitespace-nowrap shrink-0">
                      {task.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="pl-7 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                      <span>Target files:</span>
                      {task.targetFiles.map((fp, i) => (
                        <span key={fp} className="inline-flex items-center gap-2">
                          {filesExist[fp] ? (
                            <button
                              type="button"
                              onClick={() => onOpenFile(fp)}
                              className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              {fp}
                            </button>
                          ) : (
                            <span>{fp}</span>
                          )}
                          {i < task.targetFiles.length - 1 && (
                            <span aria-hidden="true">·</span>
                          )}
                        </span>
                      ))}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {task.instructions}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
