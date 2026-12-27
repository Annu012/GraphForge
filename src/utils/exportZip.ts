import JSZip from 'jszip';
import type { DevelopmentPlan, ProjectFile } from '../types/agent.ts';

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'graphforge-app'
  );
}

export async function exportProjectAsZip(
  name: string,
  files: Record<string, ProjectFile>,
  plan?: DevelopmentPlan | null
): Promise<void> {
  const zip = new JSZip();
  const entries = Object.values(files);

  for (const file of entries) {
    zip.file(file.path, file.content);
  }

  const hasReadme = entries.some((f) => f.path.toLowerCase() === 'readme.md');
  if (!hasReadme && plan) {
    const readme = [
      `# ${plan.appName}`,
      '',
      plan.tagline,
      '',
      plan.summary,
      '',
      '## Features',
      ...plan.coreFeatures.map((f) => `- **${f.name}**: ${f.description}`),
      '',
      '## Files',
      ...entries.map((f) => `- \`${f.path}\``),
      '',
      'Open `index.html` in any modern browser to run this application locally.',
    ].join('\n');
    zip.file('README.md', readme);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slugify(name)}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
