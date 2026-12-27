import { useState } from 'react';
import { Check, Loader2, AlertCircle } from 'lucide-react';
import type {
  AgentNodeState,
  AgentRole,
  ArchitectureSpec,
  DevelopmentPlan,
  ToolName,
  TraceEvent,
} from '../types/agent.ts';
import { formatDuration } from '../utils/storage.ts';

interface GraphFlowViewProps {
  nodeStates: Record<AgentRole, AgentNodeState>;
  activeToolName?: ToolName | null;
  plan: DevelopmentPlan | null;
  architecture: ArchitectureSpec | null;
  trace: TraceEvent[];
  fileCount: number;
  toolCallCount: number;
  onBackToWorkspace: () => void;
}

type InspectableNode = 'planner' | 'architect' | 'coder' | 'tools';

const NODE_SPECS: Record<
  InspectableNode,
  {
    title: string;
    roleLabel: string;
    description: string;
    inputs: string[];
    outputs: string[];
    contracts: string[];
  }
> = {
  planner: {
    title: 'Planner Agent',
    roleLabel: 'Node 1 · Specification',
    description:
      'Parses the plain-English prompt (and existing project metadata when refining) into a complete, schema-validated development plan before any architecture or code is written.',
    inputs: ['user_prompt', 'existing_plan (optional)', 'file_manifest (optional)'],
    outputs: ['appName & tagline', 'coreFeatures[]', 'userFlows[]', 'designSystem tokens', 'plannedFiles[]'],
    contracts: ['Structured JSON output via response_format schema', 'No code generation inside this node'],
  },
  architect: {
    title: 'Architect Agent',
    roleLabel: 'Node 2 · Task Decomposition',
    description:
      'Converts the Planner’s high-level plan into deterministic, sequential, file-level implementation tasks with exact DOM IDs, class names, and data contracts.',
    inputs: ['DevelopmentPlan', 'file_manifest (optional)'],
    outputs: ['architectureNotes', 'entryFile (index.html)', 'tasks[] ordered sequentially'],
    contracts: ['Structured JSON output via response_format schema', 'Enforces modular classic script loading'],
  },
  coder: {
    title: 'Coder Agent',
    roleLabel: 'Node 3 · Tool-Calling Loop',
    description:
      'Iterates through each Architect task sequentially, invoking developer tools against the virtual workspace until every target file is written and consistent.',
    inputs: ['Active ImplementationTask', 'DevelopmentPlan', 'Current workspace state'],
    outputs: ['Updated virtual workspace files', 'Task completion notes', 'Deterministic trace log'],
    contracts: ['Loops over tasks via conditional edge', 'Reads existing files before modifying them'],
  },
  tools: {
    title: 'Workspace Tool Layer',
    roleLabel: 'Sandboxed Utilities',
    description:
      'Safe, path-normalized filesystem utilities exposed to the Coder Agent via function calling. Every invocation emits live trace and file-sync events.',
    inputs: ['list_files()', 'read_file(path)', 'write_file(path, content)', 'delete_file(path)'],
    outputs: ['Structured tool result strings', 'Real-time preview updates'],
    contracts: ['Rejects path traversal and absolute paths', 'Streams file_updated events immediately'],
  },
};

export function GraphFlowView({
  nodeStates,
  activeToolName,
  plan,
  architecture,
  trace,
  fileCount,
  toolCallCount,
  onBackToWorkspace,
}: GraphFlowViewProps) {
  const [selected, setSelected] = useState<InspectableNode>('planner');

  const spec = NODE_SPECS[selected];
  const nodeState = selected !== 'tools' ? nodeStates[selected] : null;
  const tasksDone = architecture?.tasks.filter((t) => t.status === 'completed').length ?? 0;
  const tasksTotal = architecture?.tasks.length ?? 0;

  const isEdgeActive = (from: AgentRole) => nodeStates[from].status === 'running';

  const boxClass = (id: InspectableNode) => {
    const isSel = selected === id;
    const st = id !== 'tools' ? nodeStates[id].status : 'idle';
    if (st === 'running') {
      return 'fill-blue-50 dark:fill-blue-950/60 stroke-blue-600 dark:stroke-blue-400';
    }
    if (isSel) {
      return 'fill-white dark:fill-[#152036] stroke-blue-600 dark:stroke-blue-500';
    }
    if (st === 'completed') {
      return 'fill-emerald-50/60 dark:fill-emerald-950/30 stroke-emerald-500 dark:stroke-emerald-600';
    }
    if (st === 'error') {
      return 'fill-red-50/60 dark:fill-red-950/30 stroke-red-500 dark:stroke-red-500';
    }
    return 'fill-white dark:fill-[#0f172a] stroke-slate-300 dark:stroke-slate-700';
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50/60 dark:bg-[#0b1120]">
      <div className="max-w-6xl mx-auto p-6 sm:p-8 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              LangGraph Workflow Topology
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Click any node to inspect its state contract, tools, and latest execution output.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
            <span>{tasksDone}/{tasksTotal} tasks</span>
            <span aria-hidden="true">·</span>
            <span>{fileCount} files</span>
            <span aria-hidden="true">·</span>
            <span>{toolCallCount} tool calls</span>
          </div>
        </div>

        {/* Interactive State Machine Diagram */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 sm:p-6 overflow-x-auto">
          <svg
            viewBox="0 0 920 290"
            className="w-full min-w-[720px] h-auto"
            role="img"
            aria-label="Interactive multi-agent LangGraph state diagram"
          >
            {/* Edges */}
            {/* START -> Planner */}
            <line
              x1="88"
              y1="100"
              x2="132"
              y2="100"
              className="stroke-slate-300 dark:stroke-slate-600"
              strokeWidth="1.75"
            />
            <polygon points="132,100 124,95.5 124,104.5" className="fill-slate-400 dark:fill-slate-500" />

            {/* Planner -> Architect */}
            <line
              x1="286"
              y1="100"
              x2="342"
              y2="100"
              className={
                isEdgeActive('planner')
                  ? 'stroke-blue-600 edge-active'
                  : 'stroke-slate-300 dark:stroke-slate-600'
              }
              strokeWidth="1.75"
            />
            <polygon
              points="342,100 334,95.5 334,104.5"
              className={isEdgeActive('planner') ? 'fill-blue-600' : 'fill-slate-400 dark:fill-slate-500'}
            />

            {/* Architect -> Coder */}
            <line
              x1="498"
              y1="100"
              x2="554"
              y2="100"
              className={
                isEdgeActive('architect')
                  ? 'stroke-blue-600 edge-active'
                  : 'stroke-slate-300 dark:stroke-slate-600'
              }
              strokeWidth="1.75"
            />
            <polygon
              points="554,100 546,95.5 546,104.5"
              className={isEdgeActive('architect') ? 'fill-blue-600' : 'fill-slate-400 dark:fill-slate-500'}
            />

            {/* Coder -> END */}
            <line
              x1="714"
              y1="100"
              x2="812"
              y2="100"
              className="stroke-slate-300 dark:stroke-slate-600"
              strokeWidth="1.75"
            />
            <polygon points="812,100 804,95.5 804,104.5" className="fill-slate-400 dark:fill-slate-500" />
            <text
              x="763"
              y="90"
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 text-[10px]"
            >
              tasks == 0
            </text>

            {/* Coder <-> Tools bi-directional */}
            <line
              x1="612"
              y1="138"
              x2="612"
              y2="196"
              className={
                nodeStates.coder.status === 'running'
                  ? 'stroke-blue-600 edge-active'
                  : 'stroke-slate-300 dark:stroke-slate-600'
              }
              strokeWidth="1.75"
            />
            <polygon
              points="612,196 607.5,188 616.5,188"
              className={
                nodeStates.coder.status === 'running'
                  ? 'fill-blue-600'
                  : 'fill-slate-400 dark:fill-slate-500'
              }
            />

            <line
              x1="656"
              y1="196"
              x2="656"
              y2="138"
              className={
                nodeStates.coder.status === 'running'
                  ? 'stroke-blue-600 edge-active'
                  : 'stroke-slate-300 dark:stroke-slate-600'
              }
              strokeWidth="1.75"
            />
            <polygon
              points="656,138 651.5,146 660.5,146"
              className={
                nodeStates.coder.status === 'running'
                  ? 'fill-blue-600'
                  : 'fill-slate-400 dark:fill-slate-500'
              }
            />

            {/* Self-loop conditional edge on Coder */}
            <path
              d="M 634 62 C 634 20, 725 20, 704 62"
              fill="none"
              className={
                nodeStates.coder.status === 'running'
                  ? 'stroke-blue-600 edge-active'
                  : 'stroke-slate-300 dark:stroke-slate-600'
              }
              strokeWidth="1.5"
            />
            <text
              x="674"
              y="22"
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 text-[10px]"
            >
              more tasks
            </text>

            {/* START */}
            <g>
              <circle
                cx="56"
                cy="100"
                r="30"
                className="fill-slate-100 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-600"
                strokeWidth="1.5"
              />
              <text
                x="56"
                y="104"
                textAnchor="middle"
                className="fill-slate-700 dark:fill-slate-200 text-[11px] font-semibold"
              >
                Start
              </text>
            </g>

            {/* END */}
            <g>
              <circle
                cx="848"
                cy="100"
                r="32"
                className={
                  nodeStates.coder.status === 'completed'
                    ? 'fill-emerald-50 dark:fill-emerald-950/40 stroke-emerald-500'
                    : 'fill-slate-100 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-600'
                }
                strokeWidth="1.75"
              />
              <text
                x="848"
                y="104"
                textAnchor="middle"
                className="fill-slate-700 dark:fill-slate-200 text-[11px] font-semibold"
              >
                End
              </text>
            </g>

            {/* Node: Planner */}
            <g onClick={() => setSelected('planner')} className="cursor-pointer">
              <rect
                x="134"
                y="62"
                width="152"
                height="76"
                rx="10"
                strokeWidth={selected === 'planner' ? 2 : 1.5}
                className={boxClass('planner')}
              />
              <text
                x="210"
                y="93"
                textAnchor="middle"
                className="fill-slate-900 dark:fill-slate-100 text-[13px] font-semibold"
              >
                Planner Agent
              </text>
              <text
                x="210"
                y="112"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[11px]"
              >
                Prompt → Plan JSON
              </text>
              <text
                x="210"
                y="128"
                textAnchor="middle"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
              >
                {nodeStates.planner.status === 'completed'
                  ? formatDuration(nodeStates.planner.durationMs)
                  : nodeStates.planner.status}
              </text>
            </g>

            {/* Node: Architect */}
            <g onClick={() => setSelected('architect')} className="cursor-pointer">
              <rect
                x="344"
                y="62"
                width="154"
                height="76"
                rx="10"
                strokeWidth={selected === 'architect' ? 2 : 1.5}
                className={boxClass('architect')}
              />
              <text
                x="421"
                y="93"
                textAnchor="middle"
                className="fill-slate-900 dark:fill-slate-100 text-[13px] font-semibold"
              >
                Architect Agent
              </text>
              <text
                x="421"
                y="112"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[11px]"
              >
                Plan → Ordered Tasks
              </text>
              <text
                x="421"
                y="128"
                textAnchor="middle"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
              >
                {nodeStates.architect.status === 'completed'
                  ? formatDuration(nodeStates.architect.durationMs)
                  : nodeStates.architect.status}
              </text>
            </g>

            {/* Node: Coder */}
            <g onClick={() => setSelected('coder')} className="cursor-pointer">
              <rect
                x="556"
                y="62"
                width="158"
                height="76"
                rx="10"
                strokeWidth={selected === 'coder' ? 2 : 1.5}
                className={boxClass('coder')}
              />
              <text
                x="635"
                y="93"
                textAnchor="middle"
                className="fill-slate-900 dark:fill-slate-100 text-[13px] font-semibold"
              >
                Coder Agent
              </text>
              <text
                x="635"
                y="112"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[11px]"
              >
                Tasks → Multi-file code
              </text>
              <text
                x="635"
                y="128"
                textAnchor="middle"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
              >
                {nodeStates.coder.status === 'completed'
                  ? formatDuration(nodeStates.coder.durationMs)
                  : nodeStates.coder.status}
              </text>
            </g>

            {/* Node: Tools */}
            <g onClick={() => setSelected('tools')} className="cursor-pointer">
              <rect
                x="522"
                y="198"
                width="226"
                height="70"
                rx="10"
                strokeWidth={selected === 'tools' ? 2 : 1.5}
                className={boxClass('tools')}
              />
              <text
                x="635"
                y="224"
                textAnchor="middle"
                className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold"
              >
                Developer Tools
              </text>
              <text
                x="635"
                y="243"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
              >
                list_files · read_file · write_file · delete_file
              </text>
              {activeToolName && (
                <text
                  x="635"
                  y="259"
                  textAnchor="middle"
                  className="fill-blue-600 dark:fill-blue-400 text-[10px] font-mono"
                >
                  active: {activeToolName}
                </text>
              )}
            </g>
          </svg>
        </div>

        {/* Selected Node Details */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {spec.roleLabel}
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {spec.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl leading-relaxed">
                {spec.description}
              </p>
            </div>
            {nodeState && (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                {nodeState.status === 'running' && (
                  <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin" />
                )}
                {nodeState.status === 'completed' && (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                )}
                {nodeState.status === 'error' && (
                  <AlertCircle className="w-3.5 h-3.5 text-red-600" />
                )}
                <span className="capitalize">{nodeState.status}</span>
                {nodeState.durationMs !== undefined && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatDuration(nodeState.durationMs)}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div>
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Inputs
              </h3>
              <ul className="space-y-1.5 font-mono text-xs text-slate-600 dark:text-slate-400">
                {spec.inputs.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Outputs
              </h3>
              <ul className="space-y-1.5 font-mono text-xs text-slate-600 dark:text-slate-400">
                {spec.outputs.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Guarantees
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {spec.contracts.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Live Run Snapshot */}
          {(selected === 'planner' && plan) ||
          (selected === 'architect' && architecture) ||
          (selected === 'coder' && trace.some((t) => t.agent === 'coder')) ? (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="text-xs text-slate-600 dark:text-slate-400">
                {selected === 'planner' && plan
                  ? `Latest output: "${plan.appName}" — ${plan.coreFeatures.length} features, ${plan.plannedFiles.length} planned files.`
                  : selected === 'architect' && architecture
                    ? `Latest output: ${architecture.tasks.length} sequential tasks (${tasksDone} completed).`
                    : `Latest run executed ${toolCallCount} workspace tool call(s) producing ${fileCount} file(s).`}
              </div>
              <button
                type="button"
                onClick={onBackToWorkspace}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open workspace
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
