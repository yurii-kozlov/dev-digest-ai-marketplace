import type { Artifact } from './indexer/index.ts';

export type ArtifactType = Artifact['type'];

export interface Query {
  q: string;
  types: string[];
  categories: string[];
}

export const EMPTY_QUERY: Query = { q: '', types: [], categories: [] };

/** Display names, in the order the type filter lists them. */
export const TYPE_LABELS: Record<ArtifactType, string> = {
  plugin: 'Plugin', skill: 'Skill', command: 'Command', agent: 'Agent', hook: 'Hook', 'mcp-server': 'MCP server',
  'lsp-server': 'LSP server', 'output-style': 'Output style', workflow: 'Workflow', theme: 'Theme', monitor: 'Monitor',
};

const words = (text: string) => text.toLowerCase().replace(/['’ʼ`]/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];

/** Every query word must start a word of the artifact. */
function matchesText(artifact: Artifact, queryWords: string[]) {
  if (!queryWords.length) return true;
  const text = words([
    artifact.name, artifact.plugin, ...artifact.keywords, ...artifact.tags, artifact.description, artifact.body,
  ].join(' '));
  return queryWords.every((word) => text.some((candidate) => candidate.startsWith(word)));
}

/** Results by name, and how many results each filter value would give. */
export function browse(artifacts: Artifact[], { q, types, categories }: Query) {
  const queryWords = words(q);
  const typeCounts: Record<string, number> = {};
  const categoryCounts: Record<string, number> = {};
  const results: Artifact[] = [];

  for (const artifact of artifacts) {
    if (!matchesText(artifact, queryWords)) continue;
    // With nothing typed and no type selected, the page lists plugins only.
    const typeOk = types.length ? types.includes(artifact.type) : queryWords.length > 0 || artifact.type === 'plugin';
    const categoryOk = !categories.length || categories.includes(artifact.category);
    if (categoryOk) typeCounts[artifact.type] = (typeCounts[artifact.type] ?? 0) + 1;
    if (typeOk) categoryCounts[artifact.category] = (categoryCounts[artifact.category] ?? 0) + 1;
    if (typeOk && categoryOk) results.push(artifact);
  }
  results.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id, 'en'));
  return { results, typeCounts, categoryCounts };
}

export function readQuery(search: string): Query {
  const params = new URLSearchParams(search);
  return {
    q: params.get('q') ?? '',
    types: params.getAll('type').filter((type) => Object.hasOwn(TYPE_LABELS, type)),
    categories: params.getAll('category').filter(Boolean),
  };
}

export function writeQuery({ q, types, categories }: Query) {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q);
  for (const type of types) params.append('type', type);
  for (const category of categories) params.append('category', category);
  const search = params.toString();
  return search && `?${search}`;
}
