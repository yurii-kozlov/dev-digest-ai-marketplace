import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { type ComponentType, readComponents } from './components.ts';
import { type Detail, manifestLines } from './details.ts';
import { asText, IndexError, isObject, type Json, PluginFiles } from './files.ts';
import { t } from '../strings.ts';

export type { Detail, Run, RunKind } from './details.ts';
export { IndexError };

export interface Artifact {
  /** `<plugin>` for plugins, otherwise `<plugin>/<type>/<name>`. Also the page path under /plugins/. */
  id: string;
  type: 'plugin' | ComponentType;
  name: string;
  invocation: string | null;
  description: string;
  plugin: string;
  version: string;
  keywords: string[];
  category: string;
  tags: string[];
  body: string;
  /** Path in this repository, or null for plugins hosted elsewhere. */
  sourcePath: string | null;
  /** Link to the other repository, if the plugin is hosted there and the link is known. */
  externalUrl: string | null;
}

interface Indexed {
  artifact: Artifact;
  detail: Detail;
}

export interface Catalog {
  artifacts: Artifact[];
  /** By artifact id. Kept apart so that no configuration ends up in the search index. */
  details: Map<string, Detail>;
  warnings: string[];
}

const CATALOG = '.claude-plugin/marketplace.json';
const COMPONENT_FIELDS = [
  'skills', 'commands', 'agents', 'hooks', 'mcpServers', 'lspServers', 'outputStyles', 'workflows',
  'themes', 'monitors', 'experimental',
];

const strings = (value: unknown) => (Array.isArray(value) ? value.map(asText).filter(Boolean) : []);

/** URL-safe form of a name. Adds a hash if characters were lost, so `Bash` and `Bash.*` stay different. */
export function slug(name: string) {
  const safe = name.toLowerCase().replace(/[^a-z0-9_]+/g, '-').replace(/^-+|-+$/g, '');
  if (/^[\w |:./-]+$/.test(name) && safe) return safe;
  return [safe, createHash('sha256').update(name).digest('hex').slice(0, 6)].filter(Boolean).join('-');
}

function externalUrl(source: Json) {
  const location = asText(source.repo) || asText(source.url);
  const url = /^[\w.-]+\/[\w.-]+$/.test(location) ? `https://github.com/${location}` : location.replace(/\.git$/, '');
  if (!url.startsWith('https://')) return null;
  const sha = asText(source.sha);
  if (!sha || !url.startsWith('https://github.com/')) return url;
  return [url, 'tree', sha, asText(source.path).replace(/^\.?\/|\/$/g, '')].filter(Boolean).join('/');
}

const authorOf = (value: unknown) => asText(isObject(value) ? value.name : value);

const facts = (values: Record<string, string>) =>
  Object.entries(values).filter(([, value]) => value).map(([label, value]) => ({ label, value }));

async function indexPlugin(repo: string, entry: Json, name: string, warnings: string[]): Promise<Indexed[]> {
  const misplaced = COMPONENT_FIELDS.filter((field) => entry[field] !== undefined);
  if (misplaced.length) throw new IndexError(`${name}: ${CATALOG}: move ${misplaced.join(', ')} to plugin.json`);

  const plugin: Artifact = {
    id: name, type: 'plugin', name, invocation: null, description: asText(entry.description), plugin: name,
    version: asText(entry.version), keywords: strings(entry.keywords), category: asText(entry.category),
    tags: strings(entry.tags), body: '', sourcePath: null, externalUrl: null,
  };
  if (isObject(entry.source)) {
    return [{
      artifact: { ...plugin, externalUrl: externalUrl(entry.source) },
      detail: {
        facts: facts({
          [t.facts.author]: authorOf(entry.author), [t.facts.license]: asText(entry.license), [t.facts.pinnedTo]: asText(entry.source.sha),
        }),
        runs: [], content: null,
      },
    }];
  }
  if (typeof entry.source !== 'string' || !entry.source.startsWith('./')) {
    throw new IndexError(`${name}: ${CATALOG}: source must be an object or start with "./"`);
  }

  const files = await PluginFiles.open(name, entry.source, repo, warnings);
  const manifestFile = files.at('.claude-plugin', 'plugin.json');
  const manifest = await files.jsonObject(manifestFile);
  plugin.description = asText(manifest.description) || plugin.description;
  plugin.version = asText(manifest.version);
  plugin.keywords = strings(manifest.keywords);
  plugin.sourcePath = files.repoPath(files.root);
  if (!plugin.description) files.warn(manifestFile, 'plugin has no description');
  const detail: Detail = {
    facts: facts({
      [t.facts.author]: authorOf(manifest.author) || authorOf(entry.author),
      [t.facts.license]: asText(manifest.license) || asText(entry.license),
    }),
    runs: [], content: null,
  };
  const readme = files.at('README.md');
  if (await files.kind(readme)) {
    const { body, text } = await files.markdown(readme);
    plugin.body = body;
    detail.content = { file: files.repoPath(readme), markdown: body, raw: text };
  }

  const components = await readComponents(files, manifest, manifestFile);
  const scripts = (await files.scripts()).map((file) => files.repoPath(file));
  const declared = manifestLines(manifest);
  detail.runs = components.flatMap((component) => component.detail.runs);
  if (scripts.length) {
    detail.runs.push({ kind: 'scripts', name: '', lines: [{ text: t.runs.files(scripts.length) }], files: scripts });
  }
  if (declared.length) {
    detail.runs.push({ kind: 'manifest', name: '', lines: declared, files: [files.repoPath(manifestFile)] });
  }
  return [{ artifact: plugin, detail }, ...components.map(({ file, detail: own, ...component }): Indexed => ({
    artifact: {
      ...plugin, ...component,
      id: `${name}/${component.type}/${slug(component.name)}`,
      sourcePath: files.repoPath(file),
    },
    detail: own,
  }))];
}

/** Reads the marketplace at `repo`. Throws one IndexError that lists every broken plugin. */
export async function buildCatalog(repo: string): Promise<Catalog> {
  let catalog: unknown;
  try {
    catalog = JSON.parse(await readFile(path.join(repo, CATALOG), 'utf8'));
  } catch (error) {
    throw new IndexError(`${CATALOG}: ${(error as Error).message}`);
  }
  if (!isObject(catalog) || !Array.isArray(catalog.plugins)) throw new IndexError(`${CATALOG}: needs a "plugins" array`);

  const warnings: string[] = [];
  const results = await Promise.allSettled(catalog.plugins.map(async (entry: unknown) => {
    const name = isObject(entry) ? asText(entry.name) : '';
    if (!/^[A-Za-z0-9][\w.-]*$/.test(name)) throw new IndexError(`${CATALOG}: invalid plugin name: ${JSON.stringify(name)}`);
    return indexPlugin(repo, entry as Json, name, warnings);
  }));

  const errors: string[] = [];
  const artifacts: Artifact[] = [];
  const byId = new Map<string, Artifact>();
  const details = new Map<string, Detail>();
  for (const result of results) {
    if (result.status === 'rejected') {
      if (!(result.reason instanceof IndexError)) throw result.reason;
      errors.push(result.reason.message);
      continue;
    }
    for (const { artifact, detail } of result.value) {
      const other = byId.get(artifact.id);
      if (other) {
        errors.push(`${artifact.plugin}: duplicate id "${artifact.id}" in ${other.sourcePath} and ${artifact.sourcePath}`);
        continue;
      }
      byId.set(artifact.id, artifact);
      artifacts.push(artifact);
      details.set(artifact.id, detail);
    }
  }
  if (errors.length) throw new IndexError(errors.join('\n'));
  return { artifacts, details, warnings: warnings.sort() };
}
