import type { ProjectFile, ToolName } from '../src/types/agent.js';

export function normalizeVirtualPath(inputPath: string): string {
  const cleaned = inputPath
    .trim()
    .replace(/\\/g, '/')
    .replace(/^(\.\/)+/, '')
    .replace(/^\/+/, '');

  if (!cleaned) {
    throw new Error('File path cannot be empty.');
  }
  if (cleaned.includes('..') || /^[a-zA-Z]:/.test(cleaned)) {
    throw new Error(`Invalid file path "${inputPath}". Only relative workspace paths are allowed.`);
  }
  if (cleaned.length > 160) {
    throw new Error('File path exceeds maximum length.');
  }
  return cleaned;
}

export function detectLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) return 'javascript';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.svg')) return 'xml';
  if (lower.endsWith('.py')) return 'python';
  return 'text';
}

export const CODER_TOOLS = [
  {
    type: 'function' as const,
    name: 'list_files',
    description:
      'List all files currently inside the project workspace with their line count and byte size.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'read_file',
    description:
      'Read the full text content of an existing file inside the project workspace before editing or referencing it.',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Relative path to the file, e.g. "index.html" or "styles.css".',
        },
      },
      required: ['path'],
    },
  },
  {
    type: 'function' as const,
    name: 'write_file',
    description:
      'Create a new file or completely overwrite an existing file in the project workspace with complete, production-ready code.',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Relative path to create or update, e.g. "index.html" or "app.js".',
        },
        content: {
          type: 'string',
          description: 'Complete file content. Never use placeholders or truncated snippets.',
        },
      },
      required: ['path', 'content'],
    },
  },
  {
    type: 'function' as const,
    name: 'delete_file',
    description: 'Delete an obsolete file from the project workspace.',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Relative path to the file to delete.',
        },
      },
      required: ['path'],
    },
  },
];

export interface ToolExecutionOutcome {
  outputText: string;
  updatedFile?: ProjectFile;
  deletedPath?: string;
}

export function executeWorkspaceTool(
  workspace: Map<string, ProjectFile>,
  name: ToolName,
  args: Record<string, unknown>
): ToolExecutionOutcome {
  if (name === 'list_files') {
    const entries = Array.from(workspace.values())
      .sort((a, b) => a.path.localeCompare(b.path))
      .map((f) => ({
        path: f.path,
        language: f.language,
        lines: f.content.split('\n').length,
        bytes: Buffer.byteLength(f.content, 'utf8'),
      }));
    return {
      outputText:
        entries.length === 0
          ? 'Workspace is currently empty (0 files).'
          : JSON.stringify(entries, null, 2),
    };
  }

  if (name === 'read_file') {
    const rawPath = typeof args.path === 'string' ? args.path : '';
    const path = normalizeVirtualPath(rawPath);
    const existing = workspace.get(path);
    if (!existing) {
      return {
        outputText: `Error: File "${path}" does not exist in the workspace.`,
      };
    }
    return {
      outputText: existing.content,
    };
  }

  if (name === 'write_file') {
    const rawPath = typeof args.path === 'string' ? args.path : '';
    const content = typeof args.content === 'string' ? args.content : '';
    const path = normalizeVirtualPath(rawPath);
    const file: ProjectFile = {
      path,
      content,
      language: detectLanguage(path),
      updatedAt: Date.now(),
    };
    workspace.set(path, file);
    const lines = content.split('\n').length;
    return {
      outputText: `Successfully wrote ${path} (${lines} lines, ${Buffer.byteLength(content, 'utf8')} bytes).`,
      updatedFile: file,
    };
  }

  if (name === 'delete_file') {
    const rawPath = typeof args.path === 'string' ? args.path : '';
    const path = normalizeVirtualPath(rawPath);
    if (!workspace.has(path)) {
      return {
        outputText: `Notice: File "${path}" was not found; nothing deleted.`,
      };
    }
    workspace.delete(path);
    return {
      outputText: `Successfully deleted ${path}.`,
      deletedPath: path,
    };
  }

  return {
    outputText: `Error: Unknown tool "${name}".`,
  };
}
