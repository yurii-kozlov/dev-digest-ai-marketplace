import type { Artifact } from './indexer/index.ts';
import type { SearchResult } from './search.ts';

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

/** Artifacts that pass the search and filters, best first, and how many results each filter value would give. */
export function browse(artifacts: Artifact[], query: Query, { type, matches }: SearchResult) {
  const types = type && !query.types.includes(type) ? [...query.types, type] : query.types;
  const typeCounts: Record<string, number> = {};
  const categoryCounts: Record<string, number> = {};
  const results: Artifact[] = [];

  for (const artifact of artifacts) {
    if (matches && !matches.has(artifact.id)) continue;
    // With nothing to search for and no type selected, the page lists plugins only.
    const typeOk = types.length ? types.includes(artifact.type) : matches !== null || artifact.type === 'plugin';
    const categoryOk = !query.categories.length || query.categories.includes(artifact.category);
    if (categoryOk) typeCounts[artifact.type] = (typeCounts[artifact.type] ?? 0) + 1;
    if (typeOk) categoryCounts[artifact.category] = (categoryCounts[artifact.category] ?? 0) + 1;
    if (typeOk && categoryOk) results.push(artifact);
  }

  const score = (artifact: Artifact) => {
    const match = matches?.get(artifact.id);
    return match ? (match.exactName ? Infinity : match.score) : 0;
  };
  const isFull = (artifact: Artifact) => matches?.get(artifact.id)?.full ?? true;
  results.sort((a, b) => {
    const [first, second] = [score(a), score(b)];
    return (first === second ? 0 : second - first) || a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id, 'en');
  });
  return {
    types, typeCounts, categoryCounts,
    full: results.filter(isFull),
    partial: results.filter((artifact) => !isFull(artifact)),
  };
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
