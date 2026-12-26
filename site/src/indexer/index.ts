import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { type ComponentType, readComponents } from './components.ts';
import { asText, IndexError, isObject, type Json, PluginFiles } from './files.ts';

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

export interface Catalog {
  artifacts: Artifact[];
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

async function indexPlugin(repo: string, entry: Json, name: string, warnings: string[]): Promise<Artifact[]> {
  const misplaced = COMPONENT_FIELDS.filter((field) => entry[field] !== undefined);
  if (misplaced.length) throw new IndexError(`${name}: ${CATALOG}: move ${misplaced.join(', ')} to plugin.json`);

  const plugin: Artifact = {
    id: name, type: 'plugin', name, invocation: null, description: asText(entry.description), plugin: name,
    version: asText(entry.version), keywords: strings(entry.keywords), category: asText(entry.category),
    tags: strings(entry.tags), body: '', sourcePath: null, externalUrl: null,
  };
  if (isObject(entry.source)) return [{ ...plugin, externalUrl: externalUrl(entry.source) }];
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
  if (await files.kind(files.at('README.md'))) plugin.body = (await files.markdown(files.at('README.md'))).body;

  const components = await readComponents(files, manifest, manifestFile);
  return [plugin, ...components.map(({ file, ...component }): Artifact => ({
    ...plugin, ...component,
    id: `${name}/${component.type}/${slug(component.name)}`,
    sourcePath: files.repoPath(file),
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
  for (const result of results) {
    if (result.status === 'rejected') {
      if (!(result.reason instanceof IndexError)) throw result.reason;
      errors.push(result.reason.message);
      continue;
    }
    for (const artifact of result.value) {
      const other = byId.get(artifact.id);
      if (other) {
        errors.push(`${artifact.plugin}: duplicate id "${artifact.id}" in ${other.sourcePath} and ${artifact.sourcePath}`);
        continue;
      }
      byId.set(artifact.id, artifact);
      artifacts.push(artifact);
    }
  }
  if (errors.length) throw new IndexError(errors.join('\n'));
  return { artifacts, warnings: warnings.sort() };
}
