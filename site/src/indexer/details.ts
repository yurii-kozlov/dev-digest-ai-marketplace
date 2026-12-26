import { asList, asText, isObject, type Json } from './files.ts';
import type { ComponentType } from './components.ts';
import { t } from '../strings.ts';

/** Shown on pages only. Never part of the search index. */
export interface Detail {
  facts: Fact[];
  runs: Run[];
  content: Content | null;
}

export interface Fact {
  label: string;
  value: string;
}

export type RunKind = ComponentType | 'mod' | 'scripts' | 'manifest';

/** One row of "What this plugin can run". */
export interface Run {
  kind: RunKind;
  name: string;
  lines: RunLine[];
  /** Repository paths. */
  files: string[];
}

export interface RunLine {
  text: string;
  code?: string;
}

export interface Content {
  /** Repository path. */
  file: string;
  /** Markdown without frontmatter, or null if the file is shown only as text. */
  markdown: string | null;
  raw: string;
}

export const HIDDEN = t.runs.hidden;

const SECRET_NAME = String.raw`[\w-]*(?:token|secret|password|passwd|api[-_]?key|credential)[\w-]*`;
const SECRET_KEY = new RegExp(`^(?:authorization|${SECRET_NAME})$`, 'i');
const SECRET_FLAG = new RegExp(`^--?${SECRET_NAME}$`, 'i');
const VALUE = String.raw`(?:"[^"]*"|'[^']*'|[^\s"';&|)]+)`;
const FLAG_VALUE = new RegExp(`(--?${SECRET_NAME}(?:=|\\s+))(?!-)(${VALUE})`, 'gi');
const ENV_VALUE = new RegExp(`(^|[\\s;&|("'])([A-Z_][A-Z0-9_]*=)(${VALUE})`, 'g');

/** References such as `$TOKEN` hold no value, and `$(...)` runs a command that readers must see. */
const mustStay = (value: string) => /^["']?\$/.test(value) || value.includes('$(') || value.includes('`');

const redactUrl = (url: string) => url
  .replace(/\/\/[^/?#@]*@/, `//${HIDDEN}@`)
  .replace(/([?&][^=&#]+=)([^&#]+)/g, (all, name, value) => (mustStay(value) ? all : name + HIDDEN));

/** Hides likely secrets in a command, URL or prompt, and keeps their names. */
export function redactText(text: string) {
  return text
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'`<>]+/gi, redactUrl)
    .replace(/((?:authorization|x-[\w-]*(?:key|token))\s*:\s*)([^"'`\n]+)/gi, (all, name, value) =>
      (mustStay(value) ? all : name + HIDDEN))
    .replace(FLAG_VALUE, (all, flag, value) => (mustStay(value) ? all : flag + HIDDEN))
    .replace(ENV_VALUE, (all, before, name, value) => (mustStay(value) ? all : before + name + HIDDEN));
}

const redactArgs = (args: unknown[]) => args.map((arg, index) => {
  if (typeof arg !== 'string') return redact(arg);
  const follows = SECRET_FLAG.test(asText(args[index - 1])) && !arg.startsWith('-') && !mustStay(arg);
  return follows ? HIDDEN : redactText(arg);
});

/** Copy of a configuration without environment, header and secret values. */
export function redact(value: unknown, key = ''): unknown {
  if (Array.isArray(value)) return key === 'args' ? redactArgs(value) : value.map((item) => redact(item));
  if (isObject(value)) {
    const hideAll = /^(env|headers)$/i.test(key);
    return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, hideAll ? HIDDEN : redact(item, name)]));
  }
  if (typeof value !== 'string') return value;
  return SECRET_KEY.test(key) ? HIDDEN : redactText(value);
}

export const configContent = (file: string, config: unknown): Content =>
  ({ file, markdown: null, raw: JSON.stringify(redact(config), null, 2) });

const commandLine = (config: Json) => [
  redactText(asText(config.command)),
  ...redactArgs(asList(config.args)).map((arg) => (/\s/.test(String(arg)) && arg !== HIDDEN ? JSON.stringify(arg) : String(arg))),
].join(' ');

/** Names only. */
function variableLines(config: Json) {
  const lines: RunLine[] = [];
  const names = (value: unknown) => (isObject(value) ? Object.keys(value).join(', ') : '');
  if (names(config.env)) lines.push({ text: t.runs.environment, code: names(config.env) });
  if (names(config.headers)) lines.push({ text: t.runs.headers, code: names(config.headers) });
  return lines;
}

export function serverLines(config: Json) {
  const lines: RunLine[] = [];
  if (asText(config.command)) lines.push({ text: t.runs.command, code: commandLine(config) });
  if (asText(config.url)) lines.push({ text: t.runs.connects, code: redactText(asText(config.url)) });
  if (asText(config.headersHelper)) {
    lines.push({ text: t.runs.headersHelper, code: redactText(asText(config.headersHelper)) });
  }
  return [...lines, ...variableLines(config)];
}

function hookAction(hook: Json): RunLine {
  const type = asText(hook.type);
  if (type === 'command') return { text: t.runs.hookActions.command, code: commandLine(hook) };
  if (type === 'http') return { text: t.runs.hookActions.http, code: redactText(asText(hook.url)) };
  if (type === 'prompt') return { text: t.runs.hookActions.prompt, code: redactText(asText(hook.prompt)) };
  if (type === 'agent') return { text: t.runs.hookActions.agent, code: redactText(asText(hook.prompt)) };
  if (type === 'mcp_tool') return { text: t.runs.hookActions.mcpTool, code: [hook.server, hook.tool].map(asText).filter(Boolean).join('/') };
  return { text: t.runs.hookActions.other(type), code: JSON.stringify(redact(hook)) };
}

/** What the hooks of one event and matcher pair do. */
export function hookLines(event: string, group: Json): RunLine[] {
  const matcher = asText(group.matcher).replace(/^\*$/, '');
  return asList(group.hooks).filter(isObject).flatMap((hook) => {
    const { text, code } = hookAction(hook);
    return [{ text: t.runs.hook(event, matcher, text), code }, ...variableLines(hook)];
  });
}

const toolList = (value: unknown) => (Array.isArray(value) ? value.map(asText).filter(Boolean).join(', ') : asText(value));

const SETTINGS: [key: string, label: string][] = [
  ['model', t.facts.model], ['effort', t.facts.effort], ['argument-hint', t.facts.arguments], ['context', t.facts.context], ['agent', t.facts.agent],
  ['allowed-tools', t.facts.preApprovedTools], ['tools', t.facts.allowedTools], ['disallowedTools', t.facts.blockedTools],
];

export const markdownFacts = (data: Json): Fact[] =>
  SETTINGS.map(([key, label]) => ({ label, value: toolList(data[key]) })).filter(({ value }) => value);

/** Commands in `` !`...` `` and ```` ```! ```` blocks, which run before the model reads the text. */
export function loadCommands(body: string) {
  return [
    ...[...body.matchAll(/(?:^|\s)!`([^`\n]+)`/g)].map((match) => match[1] ?? ''),
    ...[...body.matchAll(/^[ \t]*```![^\n]*\n([\s\S]*?)^[ \t]*```/gm)].map((match) => (match[1] ?? '').trim()),
  ].filter(Boolean);
}

export function skillLines(data: Json, body: string) {
  const lines: RunLine[] = [];
  const tools = toolList(data['allowed-tools']);
  if (tools) lines.push({ text: t.runs.preApprovedTools, code: tools });
  for (const command of loadCommands(body)) lines.push({ text: t.runs.onLoad, code: redactText(command) });
  if (isObject(data.hooks)) {
    for (const [event, groups] of Object.entries(data.hooks)) {
      for (const group of asList(groups).filter(isObject)) lines.push(...hookLines(event, group));
    }
  }
  return lines;
}

export function agentLines(data: Json): RunLine[] {
  const tools = toolList(data.tools);
  const blocked = toolList(data.disallowedTools);
  return [
    tools ? { text: t.runs.allowedTools, code: tools } : { text: t.runs.allTools },
    ...(blocked ? [{ text: t.runs.blockedTools, code: blocked }] : []),
  ];
}

/** Declared `network.hosts` and `dependencies`. */
export function manifestLines(manifest: Json) {
  const lines: RunLine[] = [];
  const hosts = isObject(manifest.network) ? toolList(manifest.network.hosts) : '';
  const dependencies = asList(manifest.dependencies).map((value) => {
    if (!isObject(value)) return asText(value);
    const name = [value.name, value.marketplace].map(asText).filter(Boolean).join('@');
    return [name, asText(value.version)].filter(Boolean).join(' ');
  }).filter(Boolean).join(', ');
  if (hosts) lines.push({ text: t.runs.hosts, code: hosts });
  if (dependencies) lines.push({ text: t.runs.dependencies, code: dependencies });
  return lines;
}
