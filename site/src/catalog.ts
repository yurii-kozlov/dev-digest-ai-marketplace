import path from 'node:path';
import marketplaceFile from '../../.claude-plugin/marketplace.json';
import { buildCatalog, type Catalog } from './indexer/index.ts';
import { resolveRenames } from './renames.ts';

export const marketplace: { name: string; description: string; renames?: Record<string, string | null> } = marketplaceFile;

let cached: Promise<Catalog> | undefined;

async function load() {
  // npm scripts run in site/, one level below the repository root.
  const catalog = await buildCatalog(path.resolve(process.cwd(), '..'));
  for (const warning of catalog.warnings) console.warn(`[indexer] ${warning}`);
  return catalog;
}

/** Reads the plugins once per build. The dev server reads them on every request, to show edits. */
export const loadCatalog = () => (import.meta.env.DEV ? load() : (cached ??= load()));

export async function loadRenames() {
  const { artifacts } = await loadCatalog();
  const plugins = artifacts.filter(({ type }) => type === 'plugin').map(({ name }) => name);
  return resolveRenames(marketplace.renames ?? {}, plugins);
}
