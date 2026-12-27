export type AgentRole = 'planner' | 'architect' | 'coder';

export type NodeStatus = 'idle' | 'running' | 'completed' | 'error';

export type TaskStatus = 'pending' | 'in_progress' | 'completed';

export type WorkspaceTab = 'preview' | 'code' | 'plan' | 'trace';

export type TopView = 'workspace' | 'graph' | 'history' | 'about';

export type PreviewViewport = 'desktop' | 'tablet' | 'mobile';

export interface ProjectFile {
  path: string;
  content: string;
  language: string;
  updatedAt: number;
}

export interface PlanFeature {
  name: string;
  description: string;
}

export interface DevelopmentPlan {
  appName: string;
  tagline: string;
  summary: string;
  coreFeatures: PlanFeature[];
  userFlows: string[];
  designSystem: {
    theme: string;
    primaryColor: string;
    accentColor: string;
    typography: string;
  };
  plannedFiles: Array<{
    path: string;
    purpose: string;
  }>;
}

export interface ImplementationTask {
  id: number;
  title: string;
  description: string;
  targetFiles: string[];
  instructions: string;
  status: TaskStatus;
}

export interface ArchitectureSpec {
  architectureNotes: string;
  entryFile: string;
  tasks: ImplementationTask[];
}

export type ToolName = 'list_files' | 'read_file' | 'write_file' | 'delete_file';

export interface TraceEvent {
  id: string;
  timestamp: number;
  agent: AgentRole;
  kind: 'node_start' | 'node_complete' | 'node_error' | 'tool_call' | 'tool_result' | 'task_update' | 'info';
  title: string;
  detail?: string;
  toolName?: ToolName;
  toolArgs?: Record<string, unknown>;
  toolResult?: string;
  filePath?: string;
  durationMs?: number;
}

export interface AgentNodeState {
  status: NodeStatus;
  startedAt?: number;
  completedAt?: number;
  durationMs?: number;
  summary?: string;
  error?: string;
}

export interface RunMessage {
  id: string;
  role: 'user' | 'agent';
  agent?: AgentRole;
  text: string;
  timestamp: number;
  filePaths?: string[];
}

export interface SavedProject {
  id: string;
  name: string;
  prompt: string;
  mode: 'create' | 'refine';
  plan: DevelopmentPlan | null;
  architecture: ArchitectureSpec | null;
  files: Record<string, ProjectFile>;
  trace: TraceEvent[];
  messages: RunMessage[];
  nodeStates: Record<AgentRole, AgentNodeState>;
  activeToolName?: ToolName | null;
  toolCallCount: number;
  updatedAt: number;
  createdAt: number;
}

export interface StreamEventPayload {
  type:
    | 'run_start'
    | 'node_start'
    | 'node_complete'
    | 'node_error'
    | 'plan_ready'
    | 'architecture_ready'
    | 'task_update'
    | 'tool_call'
    | 'tool_result'
    | 'file_updated'
    | 'file_deleted'
    | 'agent_note'
    | 'run_complete'
    | 'run_error';
  timestamp: number;
  agent?: AgentRole;
  node?: AgentRole;
  message?: string;
  durationMs?: number;
  plan?: DevelopmentPlan;
  architecture?: ArchitectureSpec;
  taskId?: number;
  taskStatus?: TaskStatus;
  toolCallId?: string;
  toolName?: ToolName;
  toolArgs?: Record<string, unknown>;
  toolResult?: string;
  file?: ProjectFile;
  filePath?: string;
  totalDurationMs?: number;
  toolCallCount?: number;
  fileCount?: number;
}
