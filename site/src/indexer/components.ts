import path from 'node:path';
import {
  agentLines, configContent, type Content, type Detail, hookLines, markdownFacts, redactText, type RunLine, serverLines, skillLines,
} from './details.ts';
import { asList, asText, isObject, type Json, type PluginFiles } from './files.ts';

export type ComponentType =
  | 'skill'
  | 'command'
  | 'agent'
  | 'hook'
  | 'mcp-server'
  | 'lsp-server'
  | 'output-style'
  | 'workflow'
  | 'theme'
  | 'monitor';

export interface Component {
  type: ComponentType;
  name: string;
  /** What users type or see in Claude Code, or null if there is no such name. */
  invocation: string | null;
  description: string;
  /** Searchable text. Never holds hook or server configuration, which can contain secrets. */
  body: string;
  /** Absolute path of the file that defines the component. */
  file: string;
  /** For pages only: kept out of the search index. */
  detail: Detail;
}

type Reader = (files: PluginFiles, manifest: Json, manifestFile: string) => Promise<Component[]>;

const baseName = (file: string) => path.basename(file, path.extname(file));

/** `db/migrate.md` in `directory` becomes `db:migrate`. */
const scopedName = (directory: string, file: string, last = baseName(file)) =>
  [...path.relative(directory, path.dirname(file)).split(path.sep).filter(Boolean), last].join(':');

function describe(files: PluginFiles, file: string, value: unknown, what: string) {
  const description = asText(value);
  if (!description) files.warn(file, `${what} has no description`);
  return description;
}

/** Details of a component defined by one file. `lines` is what it can run. */
function detailOf(
  files: PluginFiles, file: string, item: string, name: string, lines: RunLine[], content: Content | null, facts: Detail['facts'] = [],
): Detail {
  return { facts, runs: lines.length ? [{ item, name, lines, files: [files.repoPath(file)] }] : [], content };
}

const textContent = (files: PluginFiles, file: string, raw: string, markdown: string | null = null): Content =>
  ({ file: files.repoPath(file), markdown, raw });

/** Files from a manifest key that replaces the default directory. */
async function replaceable(
  files: PluginFiles, manifestFile: string, declared: unknown, fallback: string, extension: string, recursive: boolean,
) {
  const found = new Map<string, string>(); // file → directory that its name is relative to
  const targets = declared === undefined
    ? [files.at(fallback)]
    : await Promise.all(asList(declared).map((value) => files.declared(value, manifestFile)));
  for (const target of targets) {
    if ((await files.kind(target)) === 'file') {
      if (!target.endsWith(extension)) throw files.error(manifestFile, `expected a ${extension} file: ${files.repoPath(target)}`);
      if (!found.has(target)) found.set(target, path.dirname(target));
    } else {
      for (const file of await files.list(target, extension, recursive)) {
        if (!found.has(file)) found.set(file, target);
      }
    }
  }
  return found;
}

const skills: Reader = async (files, manifest, manifestFile) => {
  const found = new Set<string>();
  const scan = async (directory: string) => {
    const direct = path.join(directory, 'SKILL.md');
    if (await files.kind(direct)) return void found.add(direct);
    for (const child of await files.directories(directory)) {
      const file = path.join(child, 'SKILL.md');
      if (await files.kind(file)) found.add(file);
    }
  };

  if (manifest.skills === undefined && !(await files.kind(files.at('skills')))) {
    if (await files.kind(files.at('SKILL.md'))) found.add(files.at('SKILL.md'));
  }
  await scan(files.at('skills'));
  for (const value of asList(manifest.skills)) {
    const directory = await files.declared(value, manifestFile);
    if ((await files.kind(directory)) !== 'directory') throw files.error(manifestFile, `skills must list directories: ${value}`);
    await scan(directory);
  }

  return Promise.all([...found].map(async (file): Promise<Component> => {
    const { data, body, text } = await files.markdown(file);
    const directory = path.dirname(file);
    const name = asText(data.name) || (directory === files.root ? files.plugin : path.basename(directory));
    return {
      type: 'skill', name, invocation: `/${files.plugin}:${name}`,
      description: describe(files, file, data.description, 'skill'), body, file,
      detail: detailOf(files, file, 'Skill', name, skillLines(data, body), textContent(files, file, text, body), markdownFacts(data)),
    };
  }));
};

const commands: Reader = async (files, manifest, manifestFile) => {
  const command = (name: string, description: string, data: Json, body: string, text: string, file: string): Component => ({
    type: 'command', name, invocation: `/${files.plugin}:${name}`, description, body, file,
    detail: detailOf(files, file, 'Command', name, skillLines(data, body), textContent(files, file, text, body), markdownFacts(data)),
  });
  /** Settings in the manifest entry win over the file's frontmatter. */
  const settings = (entry: Json, data: Json = {}): Json => ({
    ...data,
    ...(entry.model !== undefined && { model: entry.model }),
    ...(entry.argumentHint !== undefined && { 'argument-hint': entry.argumentHint }),
    ...(entry.allowedTools !== undefined && { 'allowed-tools': entry.allowedTools }),
  });

  if (isObject(manifest.commands)) {
    return Promise.all(Object.entries(manifest.commands).map(async ([name, entry]) => {
      if (!isObject(entry) || (entry.source === undefined) === (entry.content === undefined)) {
        throw files.error(manifestFile, `command "${name}" must set either source or content`);
      }
      if (entry.source === undefined) {
        const description = describe(files, manifestFile, entry.description, `command "${name}"`);
        const content = asText(entry.content);
        return command(name, description, settings(entry), content, content, manifestFile);
      }
      const file = await files.declared(entry.source, manifestFile);
      const { data, body, text } = await files.markdown(file);
      const description = describe(files, file, entry.description ?? data.description, 'command');
      return command(name, description, settings(entry, data), body, text, file);
    }));
  }

  const found = await replaceable(files, manifestFile, manifest.commands, 'commands', '.md', true);
  return Promise.all([...found].map(async ([file, directory]) => {
    const { data, body, text } = await files.markdown(file);
    return command(scopedName(directory, file), describe(files, file, data.description, 'command'), data, body, text, file);
  }));
};

const agents: Reader = async (files, manifest, manifestFile) => {
  for (const value of asList(manifest.agents)) {
    if ((await files.kind(await files.declared(value, manifestFile))) !== 'file') {
      throw files.error(manifestFile, `agents must list .md files, not directories: ${value}`);
    }
  }
  const found = await replaceable(files, manifestFile, manifest.agents, 'agents', '.md', true);
  return Promise.all([...found].map(async ([file, directory]): Promise<Component> => {
    const { data, body, text } = await files.markdown(file);
    const name = scopedName(directory, file, asText(data.name) || undefined);
    return {
      type: 'agent', name, invocation: `${files.plugin}:${name}`,
      description: describe(files, file, data.description, 'agent'), body, file,
      detail: detailOf(files, file, 'Agent', name, agentLines(data), textContent(files, file, text, body), markdownFacts(data)),
    };
  }));
};

const hooks: Reader = async (files, manifest, manifestFile) => {
  const found = new Map<string, Component>();
  const groupsByName = new Map<string, Json[]>();
  const add = (name: string, description: string, file: string, detail: Detail) => {
    const known = found.get(name);
    if (known) known.detail.runs.push(...detail.runs);
    else found.set(name, { type: 'hook', name, invocation: null, description, body: '', file, detail });
    return found.get(name) as Component;
  };
  const addEvents = (events: unknown, file: string) => {
    if (!isObject(events)) throw files.error(file, 'hooks must be an object keyed by event');
    for (const [event, groups] of Object.entries(events)) {
      if (!Array.isArray(groups)) throw files.error(file, `hooks for ${event} must be an array`);
      for (const group of groups) {
        if (!isObject(group)) throw files.error(file, `hooks for ${event} must contain objects`);
        const matcher = asText(group.matcher);
        const specific = matcher !== '' && matcher !== '*';
        const name = specific ? `${event} ${matcher}` : event;
        const facts = [{ label: 'Event', value: event }, ...(specific ? [{ label: 'Matcher', value: matcher }] : [])];
        const hook = add(
          name, `Runs on ${event}${specific ? ` for ${matcher}` : ''}`, file,
          detailOf(files, file, 'Hook', name, hookLines(event, group), null, facts),
        );
        // The same event and matcher can appear several times. One page shows them all.
        const all = [...(groupsByName.get(name) ?? []), group];
        groupsByName.set(name, all);
        hook.detail.content = configContent(files.repoPath(hook.file), { hooks: { [event]: all } });
      }
    }
  };
  const addFile = async (file: string) => {
    const config = await files.jsonObject(file);
    if (config.hooks === undefined && config.modules === undefined) throw files.error(file, 'needs a top-level "hooks" key');
    if (config.hooks !== undefined) addEvents(config.hooks, file);
    for (const value of asList(config.modules)) {
      const module = await files.declared(value, file, path.dirname(file));
      const name = path.relative(files.root, module).split(path.sep).join('/');
      const description = 'Runs a JavaScript module inside Claude Code';
      add(`Mod ${name}`, description, module,
        detailOf(files, module, 'Mod', name, [{ text: description }], textContent(files, module, await files.text(module))));
    }
  };

  const defaultFile = files.at('hooks', 'hooks.json');
  if (await files.kind(defaultFile)) await addFile(defaultFile);
  for (const value of asList(manifest.hooks)) {
    if (isObject(value)) addEvents(value, manifestFile);
    else await addFile(await files.declared(value, manifestFile));
  }
  return [...found.values()];
};

/** Servers by name. A later definition replaces an earlier one, as in Claude Code. */
async function servers(
  files: PluginFiles, manifestFile: string, defaultFile: string, declared: unknown, wrapper: string | null,
) {
  const found = new Map<string, { config: Json; file: string }>();
  const add = (map: Json, file: string) => {
    for (const [name, config] of Object.entries(map)) {
      if (!isObject(config)) throw files.error(file, `server "${name}" must be an object`);
      found.set(name, { config, file });
    }
  };
  const addFile = async (file: string) => {
    const map = await files.jsonObject(file);
    add(wrapper && isObject(map[wrapper]) ? map[wrapper] : map, file);
  };

  if (await files.kind(files.at(defaultFile))) await addFile(files.at(defaultFile));
  for (const value of asList(declared)) {
    if (isObject(value)) add(value, manifestFile);
    else await addFile(await files.declared(value, manifestFile));
  }
  return found;
}

const isBundle = (value: unknown): value is string => typeof value === 'string' && /\.(mcpb|dxt)$/.test(value);

/** Host only: the rest of a URL can hold credentials. */
function hostOf(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

const mcpServers: Reader = async (files, manifest, manifestFile) => {
  const server = (name: string, description: string, file: string, lines: RunLine[], config?: Json): Component => ({
    type: 'mcp-server', name, invocation: `plugin:${files.plugin}:${name}`, description, body: '', file,
    detail: detailOf(files, file, 'MCP server', name, lines, config ? configContent(files.repoPath(file), { [name]: config }) : null),
  });

  const declared = asList(manifest.mcpServers);
  const maps = await servers(files, manifestFile, '.mcp.json', declared.filter((value) => !isBundle(value)), 'mcpServers');
  const found = [...maps].map(([name, { config, file }]) => {
    const command = asText(config.command);
    const url = asText(config.url);
    if (command) return server(name, `Runs a local server with ${path.basename(command)}`, file, serverLines(config), config);
    if (url) return server(name, `Connects to ${hostOf(url) || 'a remote server'}`, file, serverLines(config), config);
    throw files.error(file, `server "${name}" needs a command or url`);
  });
  for (const value of declared.filter(isBundle)) {
    const remote = value.startsWith('https://');
    const file = remote ? manifestFile : await files.declared(value, manifestFile);
    const description = remote ? `Downloads a packaged server from ${hostOf(value)}` : 'Runs a packaged server';
    found.push(server(baseName(value), description, file, remote ? [{ text: 'Downloads', code: redactText(value) }] : [{ text: description }]));
  }
  return found;
};

const lspServers: Reader = async (files, manifest, manifestFile) => {
  const found = await servers(files, manifestFile, '.lsp.json', manifest.lspServers, null);
  return [...found].map(([name, { config, file }]): Component => {
    const command = asText(config.command);
    if (!command) throw files.error(file, `server "${name}" needs a command`);
    const extensions = isObject(config.extensionToLanguage) ? Object.keys(config.extensionToLanguage).join(', ') : '';
    return {
      type: 'lsp-server', name, invocation: null,
      description: `Runs ${path.basename(command)}${extensions ? ` for ${extensions} files` : ''}`, body: '', file,
      detail: detailOf(files, file, 'LSP server', name, serverLines(config), configContent(files.repoPath(file), { [name]: config })),
    };
  });
};

const outputStyles: Reader = async (files, manifest, manifestFile) => {
  const found = await replaceable(files, manifestFile, manifest.outputStyles, 'output-styles', '.md', false);
  return Promise.all([...found.keys()].map(async (file): Promise<Component> => {
    const { data, body, text } = await files.markdown(file);
    const name = asText(data.name) || baseName(file);
    return {
      type: 'output-style', name, invocation: `${files.plugin}:${name}`,
      description: describe(files, file, data.description, 'output style'), body, file,
      detail: detailOf(files, file, 'Output style', name, [], textContent(files, file, text, body)),
    };
  }));
};

const workflows: Reader = async (files, manifest, manifestFile) => {
  const found = await replaceable(files, manifestFile, manifest.workflows, 'workflows', '.js', false);
  return Promise.all([...found.keys()].map(async (file): Promise<Component> => {
    // Read `meta` as text: plugin code must never run during the build.
    const text = await files.text(file);
    const meta = /\bmeta\s*=\s*\{([\s\S]*?)\n?\}/.exec(text)?.[1] ?? '';
    const field = (key: string) => new RegExp(`\\b${key}\\s*:\\s*(['"\`])(.*?)\\1`).exec(meta)?.[2] ?? '';
    const name = field('name') || baseName(file);
    return {
      type: 'workflow', name, invocation: `/${files.plugin}:${name}`,
      description: describe(files, file, field('description'), 'workflow'), body: '', file,
      detail: detailOf(files, file, 'Workflow', name, [], textContent(files, file, text)),
    };
  }));
};

const experimental = (manifest: Json, key: string) =>
  (isObject(manifest.experimental) ? manifest.experimental[key] : undefined) ?? manifest[key];

const themes: Reader = async (files, manifest, manifestFile) => {
  const found = await replaceable(files, manifestFile, experimental(manifest, 'themes'), 'themes', '.json', false);
  return Promise.all([...found.keys()].map(async (file): Promise<Component> => {
    const theme = await files.jsonObject(file);
    const base = asText(theme.base);
    return {
      type: 'theme', name: asText(theme.name) || baseName(file), invocation: null,
      description: `Color theme${base ? ` based on ${base}` : ''}`, body: '', file,
      detail: detailOf(files, file, 'Theme', '', [], configContent(files.repoPath(file), theme)),
    };
  }));
};

const monitors: Reader = async (files, manifest, manifestFile) => {
  const declared = experimental(manifest, 'monitors');
  let file = manifestFile;
  let entries = declared;
  if (!Array.isArray(declared)) {
    file = declared === undefined ? files.at('monitors', 'monitors.json') : await files.declared(declared, manifestFile);
    if (!(await files.kind(file))) return [];
    entries = await files.json(file);
  }
  if (!Array.isArray(entries)) throw files.error(file, 'monitors must be an array');
  return entries.map((entry): Component => {
    const name = isObject(entry) ? asText(entry.name) : '';
    if (!name) throw files.error(file, 'every monitor needs a name');
    return {
      type: 'monitor', name, invocation: null,
      description: describe(files, file, (entry as Json).description, `monitor "${name}"`), body: '', file,
      detail: detailOf(files, file, 'Monitor', name, serverLines(entry as Json), configContent(files.repoPath(file), entry)),
    };
  });
};

const READERS: Reader[] = [
  skills, commands, agents, hooks, mcpServers, lspServers, outputStyles, workflows, themes, monitors,
];

export async function readComponents(files: PluginFiles, manifest: Json, manifestFile: string) {
  return (await Promise.all(READERS.map((read) => read(files, manifest, manifestFile)))).flat();
}
