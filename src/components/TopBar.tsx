import type { TopView } from '../types/agent.ts';

interface TopBarProps {
  activeView: TopView;
  onSelectView: (view: TopView) => void;
  onNewProject: () => void;
  isRunning: boolean;
}

const NAV_ITEMS: Array<{ id: TopView; label: string }> = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'graph', label: 'Graph Flow' },
  { id: 'history', label: 'History' },
  { id: 'about', label: 'About' },
];

export function TopBar({ activeView, onSelectView, onNewProject, isRunning }: TopBarProps) {
  return (
    <header className="h-14 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] px-4 sm:px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single-element brand wordmark */}
      <button
        type="button"
        onClick={() => onSelectView('workspace')}
        className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
      >
        GraphForge
      </button>

      {/* Zone 2: 4 concise single-line text navigation links */}
      <nav aria-label="Primary" className="hidden sm:flex items-center gap-6">
        {NAV_ITEMS.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${
                active
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {item.label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-blue-600 dark:bg-blue-500"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary action */}
      <button
        type="button"
        onClick={onNewProject}
        disabled={isRunning}
        className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
      >
        New Project
      </button>
    </header>
  );
}
