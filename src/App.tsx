import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Monitor,
  Moon,
  RotateCw,
  Smartphone,
  Sun,
  Tablet,
} from 'lucide-react';
import type {
  AgentNodeState,
  AgentRole,
  ArchitectureSpec,
  DevelopmentPlan,
  PreviewViewport,
  ProjectFile,
  RunMessage,
  SavedProject,
  StreamEventPayload,
  ToolName,
  TopView,
  TraceEvent,
  WorkspaceTab,
} from './types/agent.ts';
import { TopBar } from './components/TopBar.tsx';
import { PipelineRail } from './components/PipelineRail.tsx';
import { PreviewPane } from './components/PreviewPane.tsx';
import { CodePane } from './components/CodePane.tsx';
import { PlanPane } from './components/PlanPane.tsx';
import { TracePane } from './components/TracePane.tsx';
import { GraphFlowView } from './components/GraphFlowView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { AboutView } from './components/AboutView.tsx';
import {
  createInitialNodeStates,
  loadSavedProjects,
  loadThemePreference,
  persistSavedProjects,
  persistThemePreference,
} from './utils/storage.ts';
import { exportProjectAsZip } from './utils/exportZip.ts';

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function inferLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.svg')) return 'xml';
  if (lower.endsWith('.py')) return 'python';
  return 'text';
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemePreference());
  const [activeView, setActiveView] = useState<TopView>('workspace');
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('preview');
  const [mobilePane, setMobilePane] = useState<'agent' | 'output'>('agent');
  const [viewport, setViewport] = useState<PreviewViewport>('desktop');
  const [reloadKey, setReloadKey] = useState(0);

  const [savedProjects, setSavedProjects] = useState<SavedProject[]>(() => loadSavedProjects());
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [projectTitle, setProjectTitle] = useState<string>('');
  const [projectPrompt, setProjectPrompt] = useState<string>('');
  const [composerPrompt, setComposerPrompt] = useState<string>('');

  const [plan, setPlan] = useState<DevelopmentPlan | null>(null);
  const [architecture, setArchitecture] = useState<ArchitectureSpec | null>(null);
  const [files, setFiles] = useState<Record<string, ProjectFile>>({});
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [trace, setTrace] = useState<TraceEvent[]>([]);
  const [messages, setMessages] = useState<RunMessage[]>([]);
  const [nodeStates, setNodeStates] = useState<Record<AgentRole, AgentNodeState>>(() =>
    createInitialNodeStates()
  );
  const [activeToolName, setActiveToolName] = useState<ToolName | null>(null);
  const [toolCallCount, setToolCallCount] = useState(0);

  const [isRunning, setIsRunning] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const stateRef = useRef({
    currentProjectId,
    projectTitle,
    projectPrompt,
    plan,
    architecture,
    files,
    trace,
    messages,
    nodeStates,
    toolCallCount,
  });

  stateRef.current = {
    currentProjectId,
    projectTitle,
    projectPrompt,
    plan,
    architecture,
    files,
    trace,
    messages,
    nodeStates,
    toolCallCount,
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    persistThemePreference(theme);
  }, [theme]);

  const fileCount = useMemo(() => Object.keys(files).length, [files]);
  const hasExistingProject = fileCount > 0 || Boolean(plan);

  const activeAgent = useMemo<AgentRole | null>(() => {
    if (nodeStates.planner.status === 'running') return 'planner';
    if (nodeStates.architect.status === 'running') return 'architect';
    if (nodeStates.coder.status === 'running') return 'coder';
    return null;
  }, [nodeStates]);

  const saveSnapshot = useCallback(
    (overrides?: Partial<SavedProject>) => {
      const s = stateRef.current;
      const mergedFiles = overrides?.files ?? s.files;
      const mergedPlan = overrides?.plan !== undefined ? overrides.plan : s.plan;
      if (Object.keys(mergedFiles).length === 0 && !mergedPlan) return;

      const id = overrides?.id ?? s.currentProjectId ?? uid('proj');
      const now = Date.now();
      const snapshot: SavedProject = {
        id,
        name: overrides?.name ?? (mergedPlan?.appName || s.projectTitle || 'Untitled Project'),
        prompt: overrides?.prompt ?? s.projectPrompt,
        mode: overrides?.mode ?? 'create',
        plan: mergedPlan,
        architecture: overrides?.architecture !== undefined ? overrides.architecture : s.architecture,
        files: mergedFiles,
        trace: overrides?.trace ?? s.trace,
        messages: overrides?.messages ?? s.messages,
        nodeStates: overrides?.nodeStates ?? s.nodeStates,
        toolCallCount: overrides?.toolCallCount ?? s.toolCallCount,
        createdAt: now,
        updatedAt: now,
      };

      setCurrentProjectId(id);
      setSavedProjects((prev) => {
        const existingIdx = prev.findIndex((p) => p.id === id);
        let next: SavedProject[];
        if (existingIdx >= 0) {
          snapshot.createdAt = prev[existingIdx].createdAt;
          next = prev.map((p, i) => (i === existingIdx ? snapshot : p));
        } else {
          next = [snapshot, ...prev];
        }
        persistSavedProjects(next);
        return next;
      });
    },
    []
  );

  const handleNewProject = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsRunning(false);
    setCurrentProjectId(null);
    setProjectTitle('');
    setProjectPrompt('');
    setComposerPrompt('');
    setPlan(null);
    setArchitecture(null);
    setFiles({});
    setSelectedFilePath(null);
    setTrace([]);
    setMessages([]);
    setNodeStates(createInitialNodeStates());
    setActiveToolName(null);
    setToolCallCount(0);
    setErrorMessage(null);
    setWorkspaceTab('preview');
    setActiveView('workspace');
    setMobilePane('agent');
  }, []);

  const handleOpenProject = useCallback((project: SavedProject) => {
    setCurrentProjectId(project.id);
    setProjectTitle(project.name);
    setProjectPrompt(project.prompt);
    setComposerPrompt('');
    setPlan(project.plan);
    setArchitecture(project.architecture);
    setFiles(project.files);
    const firstFile = Object.keys(project.files).sort()[0] ?? null;
    setSelectedFilePath(firstFile);
    setTrace(project.trace);
    setMessages(project.messages);
    setNodeStates(project.nodeStates);
    setActiveToolName(null);
    setToolCallCount(project.toolCallCount);
    setErrorMessage(null);
    setReloadKey((k) => k + 1);
    setWorkspaceTab('preview');
    setActiveView('workspace');
    setMobilePane('output');
  }, []);

  const handleDeleteProject = useCallback(
    (id: string) => {
      setSavedProjects((prev) => {
        const next = prev.filter((p) => p.id !== id);
        persistSavedProjects(next);
        return next;
      });
      if (currentProjectId === id) {
        handleNewProject();
      }
    },
    [currentProjectId, handleNewProject]
  );

  const handleStop = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsRunning(false);
    setActiveToolName(null);
    setNodeStates((prev) => {
      const next = { ...prev };
      (['planner', 'architect', 'coder'] as AgentRole[]).forEach((role) => {
        if (next[role].status === 'running') {
          next[role] = { ...next[role], status: 'idle' };
        }
      });
      return next;
    });
    setMessages((prev) => [
      ...prev,
      {
        id: uid('msg'),
        role: 'agent',
        agent: 'coder',
        text: 'Generation stopped.',
        timestamp: Date.now(),
      },
    ]);
  }, []);

  const handleOpenFile = useCallback((path: string) => {
    setSelectedFilePath(path);
    setWorkspaceTab('code');
    setActiveView('workspace');
    setMobilePane('output');
  }, []);

  const runGeneration = useCallback(
    async (promptOverride?: string) => {
      const text = (promptOverride ?? composerPrompt).trim();
      if (text.length < 4 || isRunning) return;

      const isRefine = Object.keys(files).length > 0;
      const mode: 'create' | 'refine' = isRefine ? 'refine' : 'create';

      setErrorMessage(null);
      setIsRunning(true);
      setComposerPrompt('');
      setActiveToolName(null);
      setNodeStates(createInitialNodeStates());
      setMobilePane('output');

      const projId = currentProjectId ?? uid('proj');
      setCurrentProjectId(projId);
      if (!isRefine) {
        setProjectPrompt(text);
        setProjectTitle(text.slice(0, 48));
        setTrace([]);
        setToolCallCount(0);
      }

      const userMsg: RunMessage = {
        id: uid('msg'),
        role: 'user',
        text,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, userMsg]);

      const controller = new AbortController();
      abortRef.current = controller;

      // Local accumulators for clean final persistence snapshot
      let accPlan: DevelopmentPlan | null = plan;
      let accArch: ArchitectureSpec | null = architecture;
      const accFiles: Record<string, ProjectFile> = { ...files };
      const accTrace: TraceEvent[] = isRefine ? [...trace] : [];
      const accMessages: RunMessage[] = [...messages, userMsg];
      let accNodeStates: Record<AgentRole, AgentNodeState> = createInitialNodeStates();
      let accToolCalls = isRefine ? toolCallCount : 0;

      const pushTrace = (ev: TraceEvent) => {
        accTrace.push(ev);
        setTrace((prev) => [...prev, ev]);
      };

      const pushMessage = (msg: RunMessage) => {
        accMessages.push(msg);
        setMessages((prev) => [...prev, msg]);
      };

      try {
        const res = await fetch('/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: text,
            mode,
            existingFiles: isRefine ? files : {},
            existingPlan: isRefine ? plan : null,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          let errText = `Request failed (${res.status})`;
          try {
            const data = (await res.json()) as { error?: string };
            if (data.error) errText = data.error;
          } catch {
            // Keep default message
          }
          throw new Error(errText);
        }

        if (!res.body) {
          throw new Error('Streaming response unavailable.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let finished = false;

        const processEvent = (ev: StreamEventPayload) => {
          switch (ev.type) {
            case 'node_start': {
              const role = ev.node ?? ev.agent;
              if (role) {
                accNodeStates = {
                  ...accNodeStates,
                  [role]: { status: 'running', startedAt: ev.timestamp },
                };
                setNodeStates({ ...accNodeStates });
                pushTrace({
                  id: uid('tr'),
                  timestamp: ev.timestamp,
                  agent: role,
                  kind: 'node_start',
                  title: 'Started node',
                  detail: ev.message,
                });
              }
              break;
            }
            case 'node_complete': {
              const role = ev.node ?? ev.agent;
              if (role) {
                accNodeStates = {
                  ...accNodeStates,
                  [role]: {
                    ...accNodeStates[role],
                    status: 'completed',
                    completedAt: ev.timestamp,
                    durationMs: ev.durationMs,
                    summary: ev.message,
                  },
                };
                setNodeStates({ ...accNodeStates });
                pushTrace({
                  id: uid('tr'),
                  timestamp: ev.timestamp,
                  agent: role,
                  kind: 'node_complete',
                  title: 'Completed node',
                  detail: ev.message,
                  durationMs: ev.durationMs,
                });
              }
              break;
            }
            case 'plan_ready': {
              if (ev.plan) {
                accPlan = ev.plan;
                setPlan(ev.plan);
                setProjectTitle(ev.plan.appName);
                pushMessage({
                  id: uid('msg'),
                  role: 'agent',
                  agent: 'planner',
                  text: `Planned "${ev.plan.appName}" with ${ev.plan.coreFeatures.length} core features across ${ev.plan.plannedFiles.length} files.`,
                  timestamp: ev.timestamp,
                });
              }
              break;
            }
            case 'architecture_ready': {
              if (ev.architecture) {
                accArch = ev.architecture;
                setArchitecture(ev.architecture);
                pushMessage({
                  id: uid('msg'),
                  role: 'agent',
                  agent: 'architect',
                  text: `Structured ${ev.architecture.tasks.length} sequential implementation tasks starting from ${ev.architecture.entryFile}.`,
                  timestamp: ev.timestamp,
                });
              }
              break;
            }
            case 'task_update': {
              if (accArch && ev.taskId !== undefined && ev.taskStatus) {
                accArch = {
                  ...accArch,
                  tasks: accArch.tasks.map((t) =>
                    t.id === ev.taskId ? { ...t, status: ev.taskStatus! } : t
                  ),
                };
                setArchitecture(accArch);
                pushTrace({
                  id: uid('tr'),
                  timestamp: ev.timestamp,
                  agent: 'coder',
                  kind: 'task_update',
                  title:
                    ev.taskStatus === 'in_progress'
                      ? `Running task ${ev.taskId}`
                      : `Finished task ${ev.taskId}`,
                  detail: ev.message,
                });
              }
              break;
            }
            case 'tool_call': {
              accToolCalls += 1;
              setToolCallCount(accToolCalls);
              if (ev.toolName) setActiveToolName(ev.toolName);
              pushTrace({
                id: uid('tr'),
                timestamp: ev.timestamp,
                agent: 'coder',
                kind: 'tool_call',
                title: ev.toolName ? `Tool call: ${ev.toolName}` : 'Tool call',
                toolName: ev.toolName,
                toolArgs: ev.toolArgs,
                filePath: ev.filePath,
              });
              break;
            }
            case 'tool_result': {
              setActiveToolName(null);
              pushTrace({
                id: uid('tr'),
                timestamp: ev.timestamp,
                agent: 'coder',
                kind: 'tool_result',
                title: ev.toolName ? `Tool result: ${ev.toolName}` : 'Tool result',
                toolName: ev.toolName,
                toolResult: ev.toolResult,
                filePath: ev.filePath,
              });
              break;
            }
            case 'file_updated': {
              if (ev.file) {
                accFiles[ev.file.path] = ev.file;
                setFiles({ ...accFiles });
                setSelectedFilePath((curr) => curr ?? ev.file!.path);
                setReloadKey((k) => k + 1);
              }
              break;
            }
            case 'file_deleted': {
              if (ev.filePath) {
                delete accFiles[ev.filePath];
                setFiles({ ...accFiles });
                setReloadKey((k) => k + 1);
              }
              break;
            }
            case 'run_complete': {
              setActiveToolName(null);
              const writtenPaths = Object.keys(accFiles).sort();
              pushMessage({
                id: uid('msg'),
                role: 'agent',
                agent: 'coder',
                text: ev.message || `Finished generating ${writtenPaths.length} files.`,
                timestamp: ev.timestamp,
                filePaths: writtenPaths,
              });
              setReloadKey((k) => k + 1);
              setWorkspaceTab('preview');
              saveSnapshot({
                id: projId,
                name: accPlan?.appName || text.slice(0, 48),
                prompt: isRefine ? projectPrompt || text : text,
                mode,
                plan: accPlan,
                architecture: accArch,
                files: { ...accFiles },
                trace: [...accTrace],
                messages: [...accMessages],
                nodeStates: { ...accNodeStates },
                toolCallCount: accToolCalls,
              });
              break;
            }
            case 'run_error': {
              const msg = ev.message || 'An error occurred during code generation.';
              setErrorMessage(msg);
              setActiveToolName(null);
              const activeRole = (['planner', 'architect', 'coder'] as AgentRole[]).find(
                (r) => accNodeStates[r].status === 'running'
              );
              if (activeRole) {
                accNodeStates = {
                  ...accNodeStates,
                  [activeRole]: {
                    ...accNodeStates[activeRole],
                    status: 'error',
                    error: msg,
                  },
                };
                setNodeStates({ ...accNodeStates });
                pushTrace({
                  id: uid('tr'),
                  timestamp: ev.timestamp,
                  agent: activeRole,
                  kind: 'node_error',
                  title: 'Node error',
                  detail: msg,
                });
              }
              break;
            }
            default:
              break;
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() ?? '';
          for (const chunk of parts) {
            const line = chunk
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!line) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;
            try {
              const parsed = JSON.parse(jsonStr) as StreamEventPayload;
              if (parsed.type === 'run_complete' || parsed.type === 'run_error') finished = true;
              processEvent(parsed);
            } catch {
              // Skip malformed chunk
            }
          }
        }

        if (!finished) {
          throw new Error(
            'The server connection closed before the build finished, possibly a function timeout. Check the Vercel runtime logs.'
          );
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          const msg = err instanceof Error ? err.message : 'Unable to reach generation server.';
          setErrorMessage(msg);
        }
      } finally {
        abortRef.current = null;
        setIsRunning(false);
        setActiveToolName(null);
      }
    },
    [
      architecture,
      composerPrompt,
      currentProjectId,
      files,
      isRunning,
      messages,
      plan,
      projectPrompt,
      saveSnapshot,
      toolCallCount,
      trace,
    ]
  );

  const handleUpdateFile = useCallback(
    (path: string, content: string) => {
      setFiles((prev) => {
        const next: Record<string, ProjectFile> = {
          ...prev,
          [path]: {
            path,
            content,
            language: inferLanguage(path),
            updatedAt: Date.now(),
          },
        };
        saveSnapshot({ files: next });
        return next;
      });
      setReloadKey((k) => k + 1);
    },
    [saveSnapshot]
  );

  const handleCreateFile = useCallback(
    (path: string) => {
      setFiles((prev) => {
        if (prev[path]) return prev;
        const next: Record<string, ProjectFile> = {
          ...prev,
          [path]: {
            path,
            content: '',
            language: inferLanguage(path),
            updatedAt: Date.now(),
          },
        };
        saveSnapshot({ files: next });
        return next;
      });
      setSelectedFilePath(path);
    },
    [saveSnapshot]
  );

  const handleDeleteFile = useCallback(
    (path: string) => {
      setFiles((prev) => {
        const next = { ...prev };
        delete next[path];
        saveSnapshot({ files: next });
        const remaining = Object.keys(next).sort();
        setSelectedFilePath((curr) => (curr === path ? (remaining[0] ?? null) : curr));
        return next;
      });
      setReloadKey((k) => k + 1);
    },
    [saveSnapshot]
  );

  const handleExportZip = useCallback(async () => {
    if (fileCount === 0 || exporting) return;
    setExporting(true);
    try {
      await exportProjectAsZip(plan?.appName || projectTitle || 'graphforge-app', files, plan);
    } finally {
      setExporting(false);
    }
  }, [exporting, fileCount, files, plan, projectTitle]);

  return (
    <div className="h-dvh flex flex-col overflow-hidden bg-[#f8fafc] dark:bg-[#0b1120] text-slate-900 dark:text-slate-100">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        onNewProject={handleNewProject}
        isRunning={isRunning}
      />

      {/* Mobile primary navigation strip */}
      <nav
        aria-label="Mobile navigation"
        className="sm:hidden shrink-0 flex items-center gap-1 px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-x-auto"
      >
        {(
          [
            { id: 'workspace', label: 'Workspace' },
            { id: 'graph', label: 'Graph Flow' },
            { id: 'history', label: 'History' },
            { id: 'about', label: 'About' },
          ] as Array<{ id: TopView; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveView(item.id)}
            className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === item.id
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Main Content */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {activeView === 'workspace' && (
          <div className="h-full flex flex-col lg:flex-row min-h-0">
            {/* Mobile Agent / Output Toggle */}
            <div className="lg:hidden shrink-0 flex items-center border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1120] px-3 py-1.5 gap-1">
              <button
                type="button"
                onClick={() => setMobilePane('agent')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  mobilePane === 'agent'
                    ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Agent Prompt
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('output')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  mobilePane === 'output'
                    ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Preview & Code
              </button>
            </div>

            {/* Left Rail: Pipeline + Prompt Composer */}
            <div
              className={`${
                mobilePane === 'agent' ? 'flex' : 'hidden'
              } lg:flex flex-col w-full lg:w-[380px] xl:w-[400px] shrink-0 h-full min-h-0`}
            >
              <PipelineRail
                prompt={composerPrompt}
                onPromptChange={setComposerPrompt}
                onSubmit={runGeneration}
                onStop={handleStop}
                isRunning={isRunning}
                hasExistingProject={hasExistingProject}
                nodeStates={nodeStates}
                plan={plan}
                architecture={architecture}
                messages={messages}
                trace={trace}
                errorMessage={errorMessage}
                onOpenFile={handleOpenFile}
                onOpenPlan={() => {
                  setWorkspaceTab('plan');
                  setMobilePane('output');
                }}
                onOpenTrace={() => {
                  setWorkspaceTab('trace');
                  setMobilePane('output');
                }}
              />
            </div>

            {/* Right Pane: Toolbar + Preview / Code / Plan / Trace */}
            <div
              className={`${
                mobilePane === 'output' ? 'flex' : 'hidden'
              } lg:flex flex-1 flex-col min-w-0 min-h-0 h-full`}
            >
              {/* Workspace Toolbar */}
              <div className="shrink-0 h-12 px-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] flex items-center justify-between gap-4 overflow-x-auto">
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800/80 rounded-lg shrink-0">
                  {(
                    [
                      { id: 'preview', label: 'Preview' },
                      { id: 'code', label: fileCount > 0 ? `Code (${fileCount})` : 'Code' },
                      { id: 'plan', label: 'Plan & Tasks' },
                      { id: 'trace', label: 'Agent Trace' },
                    ] as Array<{ id: WorkspaceTab; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setWorkspaceTab(tab.id)}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        workspaceTab === tab.id
                          ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {workspaceTab === 'preview' && fileCount > 0 && (
                    <>
                      <div className="hidden md:flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setViewport('desktop')}
                          title="Desktop viewport"
                          aria-label="Desktop viewport"
                          className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                            viewport === 'desktop'
                              ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          <Monitor className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewport('tablet')}
                          title="Tablet viewport"
                          aria-label="Tablet viewport"
                          className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                            viewport === 'tablet'
                              ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          <Tablet className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewport('mobile')}
                          title="Mobile viewport"
                          aria-label="Mobile viewport"
                          className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                            viewport === 'mobile'
                              ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setReloadKey((k) => k + 1)}
                        title="Refresh preview"
                        aria-label="Refresh preview"
                        className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  {fileCount > 0 && (
                    <button
                      type="button"
                      onClick={handleExportZip}
                      disabled={exporting}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export ZIP
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                    title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                    aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                    className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    {theme === 'light' ? (
                      <Moon className="w-4 h-4" />
                    ) : (
                      <Sun className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Active Workspace Tab Body */}
              <div className="flex-1 min-h-0 overflow-hidden">
                {workspaceTab === 'preview' && (
                  <PreviewPane
                    files={files}
                    entryFile={architecture?.entryFile}
                    viewport={viewport}
                    reloadKey={reloadKey}
                    isRunning={isRunning}
                    activeAgent={activeAgent}
                    onQuickStart={(starter) => {
                      setComposerPrompt(starter);
                      runGeneration(starter);
                    }}
                  />
                )}
                {workspaceTab === 'code' && (
                  <CodePane
                    files={files}
                    selectedPath={selectedFilePath}
                    onSelectPath={setSelectedFilePath}
                    onUpdateFile={handleUpdateFile}
                    onCreateFile={handleCreateFile}
                    onDeleteFile={handleDeleteFile}
                  />
                )}
                {workspaceTab === 'plan' && (
                  <PlanPane
                    plan={plan}
                    architecture={architecture}
                    onOpenFile={handleOpenFile}
                    filesExist={files}
                  />
                )}
                {workspaceTab === 'trace' && (
                  <TracePane trace={trace} onOpenFile={handleOpenFile} />
                )}
              </div>
            </div>
          </div>
        )}

        {activeView === 'graph' && (
          <GraphFlowView
            nodeStates={nodeStates}
            activeToolName={activeToolName}
            plan={plan}
            architecture={architecture}
            trace={trace}
            fileCount={fileCount}
            toolCallCount={toolCallCount}
            onBackToWorkspace={() => setActiveView('workspace')}
          />
        )}

        {activeView === 'history' && (
          <HistoryView
            projects={savedProjects}
            currentProjectId={currentProjectId}
            onOpenProject={handleOpenProject}
            onDeleteProject={handleDeleteProject}
            onStartNew={() => setActiveView('workspace')}
          />
        )}

        {activeView === 'about' && <AboutView />}
      </main>
    </div>
  );
}
