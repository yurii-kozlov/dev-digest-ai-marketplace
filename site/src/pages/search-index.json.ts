import path from 'node:path';
import { gzipSync } from 'node:zlib';
import type { APIRoute } from 'astro';
import { buildCatalog } from '../indexer/index.ts';

const MAX_GZIP_BYTES = 1024 * 1024;

export const GET: APIRoute = async () => {
  // npm scripts run in site/, one level below the repository root.
  const { artifacts, warnings } = await buildCatalog(path.resolve(process.cwd(), '..'));
  for (const warning of warnings) console.warn(`[indexer] ${warning}`);

  const json = JSON.stringify(artifacts);
  const size = gzipSync(json).length;
  if (size > MAX_GZIP_BYTES) {
    console.warn(`[indexer] the search index is ${size} bytes gzipped, above the 1 MB limit. Truncate body first.`);
  }
  return new Response(json, { headers: { 'Content-Type': 'application/json' } });
};
