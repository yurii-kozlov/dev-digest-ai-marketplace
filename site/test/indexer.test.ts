import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { type TestContext, test } from 'node:test';
import { type Artifact, buildCatalog, IndexError, slug } from '../src/indexer/index.ts';

type Files = Record<string, unknown>;

/** Writes a marketplace to a temporary directory. Objects are written as JSON. */
async function repo(t: TestContext, files: Files) {
  const root = await mkdtemp(path.join(tmpdir(), 'indexer-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, typeof content === 'string' ? content : JSON.stringify(content));
  }
  return root;
}

/** Writes a marketplace with one plugin, `demo`. File names are relative to the plugin. */
function demo(t: TestContext, files: Files, manifest: object = {}, entry: object = {}) {
  return repo(t, {
    '.claude-plugin/marketplace.json': {
      name: 'test', plugins: [{ name: 'demo', source: './plugins/demo', category: 'quality', tags: ['tag'], ...entry }],
    },
    'plugins/demo/.claude-plugin/plugin.json': {
      name: 'demo', version: '1.2.3', description: 'Demo plugin', keywords: ['key'], ...manifest,
    },
    ...Object.fromEntries(Object.entries(files).map(([name, content]) => [`plugins/demo/${name}`, content])),
  });
}

const md = (fields: string, body = 'Body') => `---\n${fields}\n---\n\n${body}\n`;
const names = (artifacts: Artifact[], type: string) => artifacts.filter((a) => a.type === type).map((a) => a.name).sort();
const hook = (matcher?: string) => [{ matcher, hooks: [{ type: 'command', command: 'run' }] }];

async function index(t: TestContext, ...args: [Files, object?, object?]) {
  return buildCatalog(await demo(t, ...args));
}

test('indexes every component type from its default location', async (t) => {
  const { artifacts, warnings } = await index(t, {
    'README.md': '# Demo readme',
    'skills/review/SKILL.md': md('description: Reviews code', 'Read the diff'),
    'commands/db/migrate.md': md('description: Migrates'),
    'agents/review/security.md': md('name: audit\ndescription: Audits'),
    'hooks/hooks.json': { hooks: { PostToolUse: hook('Write|Edit') }, modules: ['./register.js'] },
    'hooks/register.js': 'export function register() {}',
    '.mcp.json': { mcpServers: { db: { command: '/usr/bin/node' } } },
    '.lsp.json': { go: { command: 'gopls', extensionToLanguage: { '.go': 'go' } } },
    'output-styles/plain.md': md('name: Plain\ndescription: Short'),
    'workflows/audit.js': "export const meta = {\n  name: 'release-audit',\n  description: 'Audits a release',\n};\n",
    'themes/dracula.json': { name: 'Dracula', base: 'dark' },
    'monitors/monitors.json': [{ name: 'log', command: 'tail', description: 'Watches the log' }],
  });

  assert.deepEqual(warnings, []);
  assert.deepEqual(artifacts.map((a) => [a.id, a.invocation, a.description]), [
    ['demo', null, 'Demo plugin'],
    ['demo/skill/review', '/demo:review', 'Reviews code'],
    ['demo/command/db-migrate', '/demo:db:migrate', 'Migrates'],
    ['demo/agent/review-audit', 'demo:review:audit', 'Audits'],
    ['demo/hook/posttooluse-write-edit', null, 'Runs on PostToolUse for Write|Edit'],
    ['demo/hook/mod-hooks-register-js', null, 'Runs a JavaScript module inside Claude Code'],
    ['demo/mcp-server/db', 'plugin:demo:db', 'Runs a local server with node'],
    ['demo/lsp-server/go', null, 'Runs gopls for .go files'],
    ['demo/output-style/plain', 'demo:Plain', 'Short'],
    ['demo/workflow/release-audit', '/demo:release-audit', 'Audits a release'],
    ['demo/theme/dracula', null, 'Color theme based on dark'],
    ['demo/monitor/log', null, 'Watches the log'],
  ]);
  assert.equal(artifacts[0]?.body, '# Demo readme');
  assert.deepEqual(artifacts[1], {
    id: 'demo/skill/review', type: 'skill', name: 'review', invocation: '/demo:review', description: 'Reviews code',
    plugin: 'demo', version: '1.2.3', keywords: ['key'], category: 'quality', tags: ['tag'], body: 'Read the diff',
    sourcePath: 'plugins/demo/skills/review/SKILL.md', externalUrl: null,
  });
});

test('manifest keys add to, replace or merge with the default location', async (t) => {
  const { artifacts } = await index(t, {
    'skills/one/SKILL.md': md('description: One'),
    'more/two/SKILL.md': md('description: Two'),
    'single/SKILL.md': md('description: Single'),
    'commands/ignored.md': md('description: Ignored'),
    'extra/used.md': md('description: Used'),
    'agents/ignored.md': md('description: Ignored'),
    'custom/deep/agent.md': md('description: Agent'),
    'hooks/hooks.json': { hooks: { Stop: hook() } },
    'config/hooks.json': { hooks: { Stop: hook('*'), PreToolUse: hook('Bash') } },
    '.mcp.json': { a: { command: 'old' }, b: { command: 'b' } },
    'themes/ignored.json': {},
    'colors/used.json': {},
  }, {
    skills: ['./more/', './single', './skills'],
    commands: './extra/',
    agents: './custom/deep/agent.md',
    hooks: ['./config/hooks.json', { SessionStart: hook() }],
    mcpServers: { a: { command: 'new' } },
    experimental: { themes: './colors', monitors: [{ name: 'inline', command: 'x', description: 'Inline' }] },
  });

  assert.deepEqual(names(artifacts, 'skill'), ['one', 'single', 'two']);
  assert.deepEqual(names(artifacts, 'command'), ['used']);
  assert.deepEqual(names(artifacts, 'agent'), ['agent']);
  assert.deepEqual(names(artifacts, 'hook'), ['PreToolUse Bash', 'SessionStart', 'Stop']);
  assert.deepEqual(names(artifacts, 'mcp-server'), ['a', 'b']);
  assert.equal(artifacts.find((a) => a.id === 'demo/mcp-server/a')?.description, 'Runs a local server with new');
  assert.deepEqual(names(artifacts, 'theme'), ['used']);
  assert.deepEqual(names(artifacts, 'monitor'), ['inline']);
});

test('reads commands defined in the manifest', async (t) => {
  const { artifacts } = await index(t, { 'docs/status.md': md('description: From file') }, {
    commands: { status: { source: './docs/status.md' }, about: { content: 'Explain', description: 'Inline' } },
  });
  const commands = artifacts.filter((a) => a.type === 'command');
  assert.deepEqual(commands.map((a) => [a.name, a.description, a.sourcePath]), [
    ['status', 'From file', 'plugins/demo/docs/status.md'],
    ['about', 'Inline', 'plugins/demo/.claude-plugin/plugin.json'],
  ]);
});

test('uses a root SKILL.md only without skills/ and a skills key', async (t) => {
  const root = { 'SKILL.md': md('name: solo\ndescription: Solo') };
  assert.deepEqual(names((await index(t, root)).artifacts, 'skill'), ['solo']);
  const both = { ...root, 'skills/one/SKILL.md': md('description: One') };
  assert.deepEqual(names((await index(t, both)).artifacts, 'skill'), ['one']);
});

test('never puts server or hook configuration in the index', async (t) => {
  const { artifacts } = await index(t, {
    '.mcp.json': {
      local: { command: 'node', args: ['--key', 'SECRET'], env: { TOKEN: 'SECRET' } },
      remote: { type: 'http', url: 'https://user:SECRET@api.example.com/SECRET?key=SECRET', headers: { Auth: 'SECRET' } },
    },
    '.lsp.json': { x: { command: 'x-server', env: { TOKEN: 'SECRET' } } },
    'hooks/hooks.json': { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'curl SECRET' }] }] } },
    'monitors/monitors.json': [{ name: 'm', command: 'run SECRET', description: 'Monitor' }],
  }, { mcpServers: 'https://user:SECRET@example.com/tool.mcpb' });
  assert.doesNotMatch(JSON.stringify(artifacts), /SECRET/);
  assert.equal(artifacts.find((a) => a.name === 'remote')?.description, 'Connects to api.example.com');
  assert.equal(artifacts.find((a) => a.name === 'tool')?.description, 'Downloads a packaged server from example.com');
});

test('warns about missing descriptions and broken frontmatter, and still indexes', async (t) => {
  const { artifacts, warnings } = await index(t, {
    'skills/broken/SKILL.md': md('description: [unclosed', 'Still searchable'),
    'agents/quiet.md': 'No frontmatter',
  });
  assert.equal(artifacts.find((a) => a.name === 'broken')?.body, 'Still searchable');
  assert.deepEqual(names(artifacts, 'agent'), ['quiet']);
  assert.equal(warnings.length, 3);
  assert.match(warnings.join('\n'), /demo: plugins\/demo\/skills\/broken\/SKILL\.md: frontmatter was ignored/);
});

test('fails on broken plugins and names the plugin and file', async (t) => {
  const cases: [string, RegExp, Files, object?, object?][] = [
    ['invalid JSON', /^demo: plugins\/demo\/\.mcp\.json: invalid JSON/, { '.mcp.json': '{' }],
    ['missing file', /^demo: plugins\/demo\/\.claude-plugin\/plugin\.json: path not found: \.\/nope\.md/, {}, { agents: './nope.md' }],
    ['path outside', /path is outside the plugin directory/, {}, { commands: './../../secret' }],
    ['absolute path', /path must start with "\.\/"/, {}, { commands: '/etc' }],
    ['agents directory', /agents must list \.md files/, { 'team/a.md': 'x' }, { agents: './team' }],
    ['unwrapped hooks', /hooks\/hooks\.json: needs a top-level "hooks" key/, { 'hooks/hooks.json': { Stop: hook() } }],
    ['duplicate id', /duplicate id "demo\/skill\/same" in .*one\/SKILL\.md and .*two\/SKILL\.md/, {
      'skills/one/SKILL.md': md('name: same\ndescription: x'), 'skills/two/SKILL.md': md('name: same\ndescription: x'),
    }],
    ['components in the catalog', /marketplace\.json: move hooks to plugin\.json/, {}, {}, { hooks: {} }],
    ['missing plugin', /^demo: directory not found/, {}, {}, { source: './plugins/other' }],
  ];
  for (const [name, message, ...args] of cases) {
    await t.test(name, async (t) => assert.rejects(index(t, ...args), (error) => {
      assert.ok(error instanceof IndexError);
      assert.match(error.message, message);
      return true;
    }));
  }
});

test('reports every broken plugin at once', async (t) => {
  const root = await repo(t, {
    '.claude-plugin/marketplace.json': { plugins: ['a', 'b'].map((name) => ({ name, source: `./plugins/${name}` })) },
    'plugins/a/.claude-plugin/plugin.json': '{',
    'plugins/b/.claude-plugin/plugin.json': '{',
  });
  await assert.rejects(buildCatalog(root), /a: .*invalid JSON.*\nb: .*invalid JSON/);
});

test('refuses symlinks that leave the plugin and survives symlink loops', async (t) => {
  const looping = await demo(t, { 'commands/a.md': md('description: A') });
  await symlink('.', path.join(looping, 'plugins/demo/commands/loop'));
  assert.deepEqual(names((await buildCatalog(looping)).artifacts, 'command'), ['a']);

  const escaping = await demo(t, { 'commands/a.md': md('description: A') });
  await writeFile(path.join(escaping, 'secret.md'), 'secret');
  await symlink('../../../secret.md', path.join(escaping, 'plugins/demo/commands/leak.md'));
  await assert.rejects(buildCatalog(escaping), /leak\.md: links outside the plugin directory/);
});

test('indexes only the catalog entry of external plugins', async (t) => {
  const sha = 'a'.repeat(40);
  const plugin = (name: string, source: object) => ({ name, source, description: 'External' });
  const root = await repo(t, {
    '.claude-plugin/marketplace.json': {
      plugins: [
        plugin('one', { source: 'github', repo: 'org/one', sha }),
        plugin('two', { source: 'git-subdir', url: 'org/mono', path: './tools/two', sha }),
        plugin('three', { source: 'url', url: 'javascript:alert(1)', sha }),
      ],
    },
  });
  const { artifacts } = await buildCatalog(root);
  assert.deepEqual(artifacts.map((a) => [a.id, a.sourcePath, a.externalUrl]), [
    ['one', null, `https://github.com/org/one/tree/${sha}`],
    ['two', null, `https://github.com/org/mono/tree/${sha}/tools/two`],
    ['three', null, null],
  ]);
});

test('keeps ids of similar names different', () => {
  assert.equal(slug('PreToolUse Bash'), 'pretooluse-bash');
  assert.notEqual(slug('PreToolUse Bash.*'), slug('PreToolUse Bash'));
  assert.match(slug('Тема'), /^[0-9a-f]{6}$/);
});

test('indexes this repository', async () => {
  const { artifacts } = await buildCatalog(path.resolve(import.meta.dirname, '../..'));
  assert.ok(artifacts.some((a) => a.type === 'plugin'));
});
