import type { ProjectFile } from '../types/agent.ts';

function normalizeRefPath(href: string): string {
  return href
    .trim()
    .split('?')[0]
    .split('#')[0]
    .replace(/\\/g, '/')
    .replace(/^(\.\/)+/, '')
    .replace(/^\/+/, '');
}

function isExternalUrl(url: string): boolean {
  return /^(https?:|data:|blob:|\/\/)/i.test(url.trim());
}

/**
 * Resolves a multi-file virtual project into a self-contained HTML string
 * suitable for rendering inside a sandboxed <iframe srcDoc>.
 */
export function bundlePreviewHtml(
  files: Record<string, ProjectFile>,
  entryFile = 'index.html'
): string | null {
  const entries = Object.values(files);
  if (entries.length === 0) return null;

  const byPath = new Map<string, ProjectFile>();
  for (const f of entries) {
    byPath.set(normalizeRefPath(f.path), f);
  }

  const normalizedEntry = normalizeRefPath(entryFile);
  const htmlFile =
    byPath.get(normalizedEntry) ??
    byPath.get('index.html') ??
    entries.find((f) => f.path.toLowerCase().endsWith('.html'));

  if (!htmlFile) {
    // Fallback preview if only CSS/JS files exist so far
    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <style>
      body { font-family: system-ui, sans-serif; padding: 32px; color: #334155; background: #f8fafc; }
      h2 { font-size: 16px; margin: 0 0 8px; }
      p { font-size: 13px; color: #64748b; }
    </style>
  </head>
  <body>
    <h2>Waiting for index.html</h2>
    <p>The Coder Agent has written ${entries.length} file(s). Live preview will appear as soon as an HTML entry file is created.</p>
  </body>
</html>`;
  }

  let html = htmlFile.content;

  // Inline local <link rel="stylesheet" href="..."> tags
  const linkRegex = /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi;
  const linkRegexAlt = /<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']stylesheet["'][^>]*\/?>/gi;

  const replaceStylesheet = (fullMatch: string, href: string) => {
    if (isExternalUrl(href)) return fullMatch;
    const target = byPath.get(normalizeRefPath(href));
    if (!target) return fullMatch;
    return `<style data-source="${target.path}">\n${target.content}\n</style>`;
  };

  html = html.replace(linkRegex, replaceStylesheet);
  html = html.replace(linkRegexAlt, replaceStylesheet);

  // Inline local <script ... src="..."></script> tags
  const scriptRegex = /<script\b([^>]*)src=["']([^"']+)["']([^>]*)>\s*<\/script>/gi;
  html = html.replace(scriptRegex, (fullMatch, _before, src, _after) => {
    if (isExternalUrl(src)) return fullMatch;
    const target = byPath.get(normalizeRefPath(src));
    if (!target) return fullMatch;
    // Escape closing </script> tags inside JS strings so HTML parsing never breaks
    const safeJs = target.content.replace(/<\/script/gi, '<\\/script');
    return `<script data-source="${target.path}">\n${safeJs}\n</script>`;
  });

  // Catch runtime errors inside the preview cleanly without blocking UX
  const errorGuardScript = `<script>
window.addEventListener('error', function(e) {
  if (!document.getElementById('__gf_err')) {
    var box = document.createElement('div');
    box.id = '__gf_err';
    box.style.cssText = 'position:fixed;bottom:12px;left:12px;right:12px;padding:10px 14px;background:#fef2f2;color:#991b1b;border:1px solid #fecaca;border-radius:8px;font:12px/1.4 ui-monospace,monospace;z-index:99999;max-height:120px;overflow:auto;';
    box.textContent = 'Preview error: ' + (e.message || 'Unknown script error');
    document.body && document.body.appendChild(box);
  }
});
</script>`;

  if (/<\/body>/i.test(html)) {
    html = html.replace(/<\/body>/i, `${errorGuardScript}\n</body>`);
  } else {
    html = `${html}\n${errorGuardScript}`;
  }

  return html;
}
