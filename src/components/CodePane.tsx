import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileCode2,
  FileJson,
  FileText,
  Pencil,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type { ProjectFile } from '../types/agent.ts';

interface CodePaneProps {
  files: Record<string, ProjectFile>;
  selectedPath: string | null;
  onSelectPath: (path: string) => void;
  onUpdateFile: (path: string, content: string) => void;
  onCreateFile: (path: string) => void;
  onDeleteFile: (path: string) => void;
}

function FileIcon({ path }: { path: string }) {
  const lower = path.toLowerCase();
  if (lower.endsWith('.json')) {
    return <FileJson className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />;
  }
  if (lower.endsWith('.md') || lower.endsWith('.txt')) {
    return <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />;
  }
  return <FileCode2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
}

export function CodePane({
  files,
  selectedPath,
  onSelectPath,
  onUpdateFile,
  onCreateFile,
  onDeleteFile,
}: CodePaneProps) {
  const sortedFiles = useMemo(
    () => Object.values(files).sort((a, b) => a.path.localeCompare(b.path)),
    [files]
  );

  const activeFile = useMemo(() => {
    if (selectedPath && files[selectedPath]) return files[selectedPath];
    return sortedFiles[0] ?? null;
  }, [files, selectedPath, sortedFiles]);

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [addingFile, setAddingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  useEffect(() => {
    setDraft(activeFile?.content ?? '');
    setIsEditing(false);
    setConfirmDelete(null);
  }, [activeFile?.path]);

  useEffect(() => {
    if (!isEditing && activeFile) {
      setDraft(activeFile.content);
    }
  }, [activeFile?.content, isEditing, activeFile]);

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(isEditing ? draft : activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSave = () => {
    if (!activeFile) return;
    onUpdateFile(activeFile.path, draft);
    setIsEditing(false);
  };

  const handleAddFileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFileName.trim().replace(/^\/+/, '');
    if (!cleaned || cleaned.includes('..')) return;
    onCreateFile(cleaned);
    setNewFileName('');
    setAddingFile(false);
    setIsEditing(true);
  };

  if (sortedFiles.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-slate-50 dark:bg-[#0b1120]">
        <FileCode2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-3" />
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          No workspace files yet
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm leading-relaxed">
          Generate an application to inspect and edit files created by the Coder Agent.
        </p>
      </div>
    );
  }

  const lines = (isEditing ? draft : activeFile?.content ?? '').split('\n');

  return (
    <div className="h-full flex flex-col sm:flex-row min-h-0 bg-white dark:bg-[#0f172a]">
      {/* File Explorer Sidebar */}
      <div className="sm:w-60 shrink-0 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b1120] flex flex-col min-h-0 max-h-44 sm:max-h-none">
        <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Files
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
              {sortedFiles.length}
            </span>
            <button
              type="button"
              onClick={() => setAddingFile((v) => !v)}
              title="New file"
              aria-label="Create new file"
              className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {addingFile && (
          <form
            onSubmit={handleAddFileSubmit}
            className="p-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5"
          >
            <input
              type="text"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              placeholder="utils.js"
              autoFocus
              className="flex-1 min-w-0 px-2 py-1 text-xs font-mono bg-white dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            />
            <button
              type="submit"
              className="px-2 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded cursor-pointer shrink-0"
            >
              Add
            </button>
          </form>
        )}

        <div className="flex-1 overflow-y-auto py-1.5">
          {sortedFiles.map((file) => {
            const active = activeFile?.path === file.path;
            const lineCount = file.content.split('\n').length;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => onSelectPath(file.path)}
                className={`w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-medium border-y border-slate-200/80 dark:border-slate-800'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200 border-y border-transparent'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <FileIcon path={file.path} />
                  <span className="text-xs font-mono truncate">{file.path}</span>
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                  {lineCount}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Code Viewer / Editor */}
      {activeFile && (
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0 bg-white dark:bg-[#0f172a]">
            <div className="flex items-center gap-2 min-w-0 text-xs">
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
                {activeFile.path}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                {lines.length} lines
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 hidden sm:inline">
                ·
              </span>
              <span className="text-slate-500 dark:text-slate-400 capitalize hidden sm:inline whitespace-nowrap shrink-0">
                {activeFile.language}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isEditing ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(activeFile.content);
                      setIsEditing(false);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(activeFile.content);
                      setIsEditing(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  {confirmDelete === activeFile.path ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteFile(activeFile.path);
                        setConfirmDelete(null);
                      }}
                      className="px-2.5 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-md cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Confirm delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(activeFile.path)}
                      title="Delete file"
                      aria-label={`Delete ${activeFile.path}`}
                      className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-auto bg-[#fcfdff] dark:bg-[#090e1a] min-h-0">
            {isEditing ? (
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                spellCheck={false}
                className="w-full h-full p-4 font-mono text-[13px] leading-6 bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none resize-none"
              />
            ) : (
              <pre className="p-4 font-mono text-[13px] leading-6 text-slate-800 dark:text-slate-200 overflow-x-auto">
                <code>
                  {lines.map((line, i) => (
                    <div key={i} className="flex">
                      <span className="w-10 pr-4 text-right select-none text-slate-400 dark:text-slate-600 tabular-nums shrink-0">
                        {i + 1}
                      </span>
                      <span className="whitespace-pre flex-1">{line || ' '}</span>
                    </div>
                  ))}
                </code>
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
