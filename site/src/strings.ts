import type { ArtifactType } from './browse.ts';
import type { RunKind } from './indexer/details.ts';

const SITE_NAME = 'Dev Digest AI Marketplace';

/** Display names, in the order the type filter lists them. */
const types: Record<ArtifactType, string> = {
  plugin: 'Plugin', skill: 'Skill', command: 'Command', agent: 'Agent', hook: 'Hook', 'mcp-server': 'MCP server',
  'lsp-server': 'LSP server', 'output-style': 'Output style', workflow: 'Workflow', theme: 'Theme', monitor: 'Monitor',
};

const runKinds: Record<RunKind, string> = {
  ...types, mod: 'Mod', scripts: 'Bundled scripts', manifest: 'Network and dependencies',
};

/** Every text that visitors see, except the plugins' own. Build errors and warnings stay next to their code. */
export const t = {
  siteName: SITE_NAME,
  pageTitle: (...parts: string[]) => [...parts, SITE_NAME].join(' · '),
  types,

  header: { nav: 'Site', github: 'GitHub', switchTheme: 'Switch theme' },

  catalog: {
    firstTime: 'First time here? Add the marketplace in Claude Code:',
    searchLabel: 'Search the catalog',
    searchPlaceholder: 'Describe what you need',
    browseTitle: 'Browse the catalog',
    resultsTitle: 'Search results',
    partialTitle: 'Partial matches',
    plugins: (count: number) => `${count} ${count === 1 ? 'plugin' : 'plugins'}`,
    artifacts: (count: number) => `${count} ${count === 1 ? 'artifact' : 'artifacts'}`,
    matches: (full: number, partial: number) => `${full} full ${full === 1 ? 'match' : 'matches'}, ${partial} partial`,
    noMatches: 'No matches',
    typeChip: (type: string) => `Type: ${type}`,
    removeTypeChip: (type: string) => `Remove type filter: ${type}`,
    searchingFor: 'Searching for',
    install: (plugin: string) => `Install ${plugin}`,
    open: 'Open',
    openLabel: (name: string) => `Open ${name}`,
  },

  filters: {
    title: 'Filters',
    hide: 'Hide filters',
    clear: 'Clear filters',
    type: 'Type',
    category: 'Category',
  },

  nothingFound: {
    title: 'Nothing found',
    titleFor: (query: string) => `Nothing found for “${query}”`,
    hint: 'Try fewer or different words. If the marketplace doesn’t have it yet, ask for it on GitHub. '
      + 'Nothing is sent until you submit the issue there.',
    request: 'Request a plugin',
    issueTitle: (query: string) => `Plugin request: ${query}`,
  },

  copy: {
    copy: 'Copy',
    copied: 'Copied',
    label: (what: string) => `Copy: ${what}`,
    commandCopied: 'Command copied',
    installCopied: 'Install command copied',
    prompt: 'Copy the command:',
  },

  page: {
    breadcrumb: 'Breadcrumb',
    catalog: 'Catalog',
    details: 'Details',
    install: 'Install',
    addMarketplace: 'Add the marketplace',
    installPlugin: 'Install the plugin',
    contents: 'Contents',
    noComponents: 'This plugin has no components.',
    readme: 'README',
    viewOnGitHub: 'View on GitHub',
    hostedElsewhere: 'Hosted elsewhere',
    hostedElsewhereText: 'This plugin is hosted in another repository. Its contents are not shown here.',
    openRepository: 'Open the source repository',
    installParent: 'Install the parent plugin',
    installsAll: (plugin: string) => `Installs ${plugin} and everything in it`,
    configuration: 'Configuration',
    fileView: 'File view',
    rendered: 'Rendered',
    raw: 'Raw',
    image: 'Image',
  },

  facts: {
    version: 'Version', author: 'Author', license: 'License', category: 'Category', keywords: 'Keywords', source: 'Source',
    pinnedTo: 'Pinned to', invocation: 'Invocation', plugin: 'Plugin', event: 'Event', matcher: 'Matcher', model: 'Model',
    effort: 'Effort', arguments: 'Arguments', context: 'Context', agent: 'Agent', preApprovedTools: 'Pre-approved tools',
    allowedTools: 'Allowed tools', blockedTools: 'Blocked tools',
  },

  runs: {
    pluginTitle: 'What this plugin can run',
    artifactTitle: 'What it can run',
    notReview: "Generated from the plugin's files. It is not a security review. Read the source before you install.",
    nothing: 'No hooks, servers or scripts found',
    kinds: runKinds,
    hidden: '(value hidden)',
    files: (count: number) => `${count} ${count === 1 ? 'file' : 'files'}`,
    command: 'Runs',
    connects: 'Connects to',
    downloads: 'Downloads',
    headersHelper: 'Runs to get headers:',
    environment: 'Sets environment variables (values hidden):',
    headers: 'Sends headers (values hidden):',
    preApprovedTools: 'Pre-approved tools:',
    onLoad: 'Runs when it loads:',
    allowedTools: 'Allowed tools:',
    blockedTools: 'Blocked tools:',
    allTools: 'Inherits all tools',
    hosts: 'Hosts:',
    dependencies: 'Depends on:',
    /** `action` is one of `hookActions`. */
    hook: (event: string, matcher: string, action: string) => `On ${event}${matcher && `, for ${matcher}`}, ${action}`,
    hookActions: {
      command: 'runs a command:',
      http: 'sends a request to',
      prompt: 'asks a model:',
      agent: 'starts an agent:',
      mcpTool: 'calls an MCP tool:',
      other: (type: string) => `runs a hook of type "${type || 'unknown'}":`,
    },
  },

  /** For components whose files have no description. Search finds these texts too. */
  descriptions: {
    hook: (event: string, matcher: string) => `Runs on ${event}${matcher && ` for ${matcher}`}`,
    mod: 'Runs a JavaScript module inside Claude Code',
    localServer: (program: string) => `Runs a local server with ${program}`,
    remoteServer: (host: string) => `Connects to ${host || 'a remote server'}`,
    packagedServer: 'Runs a packaged server',
    downloadedServer: (host: string) => `Downloads a packaged server from ${host}`,
    lspServer: (program: string, extensions: string) => `Runs ${program}${extensions && ` for ${extensions} files`}`,
    theme: (base: string) => `Color theme${base && ` based on ${base}`}`,
  },

  removed: {
    title: (plugin: string) => `${plugin} was removed`,
    description: 'This plugin is no longer in the marketplace.',
    text: 'This plugin is no longer in the marketplace. Another one may do the same job.',
  },

  notFound: {
    title: 'Page not found',
    description: 'No plugin or artifact lives at this address.',
    text: 'No plugin or artifact lives at this address. Search for it by what it does.',
  },
};
