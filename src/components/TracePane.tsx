import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import type { AgentRole, TraceEvent } from '../types/agent.ts';
import { formatDuration } from '../utils/storage.ts';

interface TracePaneProps {
  trace: TraceEvent[];
  onOpenFile: (path: string) => void;
}

type AgentFilter = 'all' | AgentRole;

export function TracePane({ trace, onOpenFile }: TracePaneProps) {
  const [filter, setFilter] = useState<AgentFilter>('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trace.filter((ev) => {
      if (filter !== 'all' && ev.agent !== filter) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        (ev.detail ?? '').toLowerCase().includes(q) ||
        (ev.filePath ?? '').toLowerCase().includes(q) ||
        (ev.toolName ?? '').toLowerCase().includes(q)
      );
    });
  }, [trace, filter, query]);

  if (trace.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-slate-50 dark:bg-[#0b1120]">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          No execution trace recorded
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm leading-relaxed">
          Every LangGraph node transition and Coder tool call will stream here in chronological order.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col min-h-0 bg-white dark:bg-[#0f172a]">
      {/* Filter Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
          {(['all', 'planner', 'architect', 'coder'] as AgentFilter[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setFilter(item)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                filter === item
                  ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {item === 'all' ? 'All agents' : item}
            </button>
          ))}
        </div>

        <div className="relative min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter trace events..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
          />
        </div>
      </div>

      {/* Trace Rows */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No trace events match your current filter.
          </div>
        ) : (
          filtered.map((ev) => {
            const hasPayload = Boolean(ev.toolArgs || ev.toolResult || ev.detail);
            const isOpen = Boolean(expanded[ev.id]);

            return (
              <div key={ev.id} className="px-4 py-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {hasPayload ? (
                      <button
                        type="button"
                        onClick={() =>
                          setExpanded((prev) => ({ ...prev, [ev.id]: !prev[ev.id] }))
                        }
                        aria-label={isOpen ? 'Collapse details' : 'Expand details'}
                        className="mt-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                      >
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </button>
                    ) : (
                      <span className="w-4 shrink-0" />
                    )}

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 capitalize">
                          {ev.agent}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {ev.title}
                        </span>
                        {ev.filePath && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenFile(ev.filePath!)}
                              className="font-mono text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              {ev.filePath}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                    {ev.durationMs !== undefined && <span>{formatDuration(ev.durationMs)}</span>}
                    {ev.durationMs !== undefined && <span aria-hidden="true">·</span>}
                    <span>
                      {new Date(ev.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                </div>

                {isOpen && hasPayload && (
                  <div className="ml-6.5 mt-2.5 space-y-2">
                    {ev.detail && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {ev.detail}
                      </p>
                    )}
                    {ev.toolArgs && (
                      <div>
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Arguments
                        </div>
                        <pre className="p-2.5 rounded-md bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-700 dark:text-slate-300 overflow-x-auto">
                          {JSON.stringify(ev.toolArgs, null, 2)}
                        </pre>
                      </div>
                    )}
                    {ev.toolResult && (
                      <div>
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                          Result
                        </div>
                        <pre className="p-2.5 rounded-md bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-700 dark:text-slate-300 overflow-x-auto max-h-48 whitespace-pre-wrap">
                          {ev.toolResult}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
