import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'yaml';

/** A problem that stops the build. The message names the plugin and file. */
export class IndexError extends Error {}

export type Json = Record<string, unknown>;

export const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const asText = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';

export const asList = (value: unknown): unknown[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

const SCRIPT = /\.(sh|bash|zsh|fish|ps1|psm1|bat|cmd|[cm]?[jt]s|[jt]sx|py|rb|pl|php|lua|exe|jar|wasm|mcpb|dxt)$/i;

const inside = (root: string, target: string) => target === root || target.startsWith(root + path.sep);

/** Reads files of one plugin and refuses anything outside its directory, symlinks included. */
export class PluginFiles {
  readonly plugin: string;
  readonly root: string;
  readonly warnings: string[];
  private readonly repo: string;

  private constructor(plugin: string, root: string, repo: string, warnings: string[]) {
    this.plugin = plugin;
    this.root = root;
    this.repo = repo;
    this.warnings = warnings;
  }

  static async open(plugin: string, directory: string, repo: string, warnings: string[]) {
    const realRepo = await realpath(repo);
    const root = await realpath(path.resolve(realRepo, directory)).catch(() => {
      throw new IndexError(`${plugin}: directory not found: ${directory}`);
    });
    if (!inside(realRepo, root)) throw new IndexError(`${plugin}: directory is outside the repository: ${directory}`);
    return new PluginFiles(plugin, root, realRepo, warnings);
  }

  /** Path from the repository root, for messages and GitHub links. */
  repoPath(file: string) {
    return path.relative(this.repo, file).split(path.sep).join('/');
  }

  error(file: string, problem: string) {
    return new IndexError(`${this.plugin}: ${this.repoPath(file)}: ${problem}`);
  }

  warn(file: string, problem: string) {
    this.warnings.push(`${this.plugin}: ${this.repoPath(file)}: ${problem}`);
  }

  at(...segments: string[]) {
    return path.join(this.root, ...segments);
  }

  /** Resolves a path written in a manifest, relative to `from`. */
  async declared(value: unknown, manifest: string, from = this.root): Promise<string> {
    if (typeof value !== 'string' || !/^\.(\/|$)/.test(value)) {
      throw this.error(manifest, `path must start with "./": ${JSON.stringify(value)}`);
    }
    const target = path.resolve(from, value);
    if (!inside(this.root, target)) throw this.error(manifest, `path is outside the plugin directory: ${value}`);
    if (!(await this.kind(target))) throw this.error(manifest, `path not found: ${value}`);
    return target;
  }

  async kind(target: string): Promise<'file' | 'directory' | null> {
    let real: string;
    try {
      real = await realpath(target);
    } catch {
      return null;
    }
    if (!inside(this.root, real)) throw this.error(target, 'links outside the plugin directory');
    return (await stat(real)).isDirectory() ? 'directory' : 'file';
  }

  /** Files with this extension, sorted. Returns nothing if the directory doesn't exist. */
  async list(directory: string, extension: string, recursive: boolean, seen = new Set<string>()): Promise<string[]> {
    if ((await this.kind(directory)) !== 'directory') return [];
    // Symlinks can form a loop.
    const real = await realpath(directory);
    if (seen.has(real)) return [];
    seen.add(real);

    const files: string[] = [];
    for (const name of (await readdir(directory)).sort()) {
      const target = path.join(directory, name);
      const kind = await this.kind(target);
      if (kind === 'file' && name.endsWith(extension)) files.push(target);
      if (kind === 'directory' && recursive) files.push(...(await this.list(target, extension, true, seen)));
    }
    return files;
  }

  /** Files that can be run: by extension, by the executable bit, or because they are in `bin/`. */
  async scripts(): Promise<string[]> {
    const files = await this.list(this.root, '', true);
    const checks = await Promise.all(files.map(async (file) =>
      SCRIPT.test(file) || inside(this.at('bin'), file) || ((await stat(file)).mode & 0o111) !== 0));
    return files.filter((_, index) => checks[index]);
  }

  async directories(directory: string): Promise<string[]> {
    if ((await this.kind(directory)) !== 'directory') return [];
    const targets = (await readdir(directory)).sort().map((name) => path.join(directory, name));
    const kinds = await Promise.all(targets.map((target) => this.kind(target)));
    return targets.filter((_, index) => kinds[index] === 'directory');
  }

  async text(file: string): Promise<string> {
    if ((await this.kind(file)) !== 'file') throw this.error(file, 'file not found');
    return (await readFile(file, 'utf8')).replace(/^\uFEFF/, '');
  }

  async json(file: string): Promise<unknown> {
    const text = await this.text(file);
    try {
      return JSON.parse(text);
    } catch (error) {
      throw this.error(file, `invalid JSON: ${(error as Error).message}`);
    }
  }

  async jsonObject(file: string): Promise<Json> {
    const value = await this.json(file);
    if (!isObject(value)) throw this.error(file, 'must contain a JSON object');
    return value;
  }

  async markdown(file: string): Promise<{ data: Json; body: string; text: string }> {
    const text = await this.text(file);
    const match = /^---[ \t]*\r?\n([\s\S]*?)(?:^|\r?\n)---[ \t]*(?:\r?\n|$)/.exec(text);
    if (!match) return { data: {}, body: text.trim(), text };

    const body = text.slice(match[0].length).trim();
    try {
      const data: unknown = parse(match[1] ?? '');
      if (isObject(data)) return { data, body, text };
      if (data !== null) this.warn(file, 'frontmatter is not a set of fields, so it was ignored');
    } catch (error) {
      this.warn(file, `frontmatter was ignored: ${(error as Error).message.split('\n')[0]}`);
    }
    return { data: {}, body, text };
  }
}
