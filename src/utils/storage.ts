import type { AgentNodeState, AgentRole, SavedProject } from '../types/agent.ts';

const PROJECTS_KEY = 'graphforge_projects_v1';
const THEME_KEY = 'graphforge_theme_v1';
const MAX_SAVED_PROJECTS = 20;

export function createInitialNodeStates(): Record<AgentRole, AgentNodeState> {
  return {
    planner: { status: 'idle' },
    architect: { status: 'idle' },
    coder: { status: 'idle' },
  };
}

export function loadSavedProjects(): SavedProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as SavedProject[];
  } catch {
    return [];
  }
}

export function persistSavedProjects(projects: SavedProject[]): void {
  try {
    const trimmed = projects
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_SAVED_PROJECTS);
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadThemePreference(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access failures
  }
  return 'light';
}

export function persistThemePreference(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function formatDuration(ms?: number): string {
  if (ms === undefined || Number.isNaN(ms)) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatRelativeTime(timestamp: number): string {
  const diff = Math.max(0, Date.now() - timestamp);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export interface StarterPrompt {
  title: string;
  category: string;
  prompt: string;
}

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    title: 'Expense Tracker',
    category: 'Finance',
    prompt:
      'Build a personal expense tracker with category budgets, quick add/delete transactions, monthly spending breakdown bar chart using SVG, search & category filter, and localStorage persistence.',
  },
  {
    title: 'Pomodoro Focus Studio',
    category: 'Productivity',
    prompt:
      'Build a clean Pomodoro focus timer with customizable Focus/Short Break/Long Break durations, circular SVG progress ring, session task queue with check-off, keyboard shortcuts, and daily focus stats.',
  },
  {
    title: 'Recipe & Meal Planner',
    category: 'Lifestyle',
    prompt:
      'Build a recipe box and weekly meal planner where users can browse filterable recipes by dietary tag, add new recipes, assign meals to Monday–Sunday slots, and auto-generate a combined grocery checklist.',
  },
  {
    title: 'Kanban Sprint Board',
    category: 'Developer Tool',
    prompt:
      'Build a lightweight Kanban board with Backlog, In Progress, Review, and Done columns, priority labels, live search, add/edit/delete task drawer, and drag-and-drop card reordering persisted to localStorage.',
  },
];
