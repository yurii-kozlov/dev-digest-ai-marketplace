import assert from 'node:assert/strict';
import { test } from 'node:test';
import synonyms from '../data/synonyms.json' with { type: 'json' };
import typeWords from '../data/type-words.json' with { type: 'json' };
import { browse, EMPTY_QUERY, readQuery, writeQuery } from '../src/browse.ts';
import type { Artifact } from '../src/indexer/index.ts';
import { createSearch, excerpt, highlight, withoutTypeWord, words } from '../src/search.ts';
import { t } from '../src/strings.ts';

type Row = [type: Artifact['type'], name: string, description: string, body?: string];
const plugin = (name: string, category: string, keywords: string, description: string, parts: Row[]) =>
  ([['plugin', name, description], ...parts] as Row[]).map(([type, part, text, body = '']): Artifact => ({
    id: type === 'plugin' ? name : `${name}/${type}/${part}`, type, name: part, plugin: name, category, body,
    description: text, keywords: keywords.split(' '), tags: [], invocation: null, version: '1.0.0', sourcePath: null, externalUrl: null,
  }));

const all = [
  ...plugin('code-review', 'quality', 'review pull-request security', 'Reviews changes before you open a pull request.', [
    ['skill', 'review-code', 'Reviews a diff for bugs, missing tests and unclear names.', 'Read the whole diff first.'],
    ['command', 'review-pr', 'Reviews a pull request by number.'],
    ['agent', 'security-reviewer', 'Looks for injection, leaked secrets and unsafe file access.'],
    ['mcp-server', 'pr-index', 'Runs a local server with node'],
  ]),
  ...plugin('db-migrations', 'data', 'database sql schema', 'Plans schema changes.', [
    ['skill', 'plan-migration', 'Plans a schema change in steps that can be undone.', 'Write the backfill first.'],
  ]),
  ...plugin('deploy-checks', 'deployment', 'deploy release rollback', 'Walks through a release.', [
    ['skill', 'deploy-checklist', 'Goes through the release checklist.'],
    ['command', 'rollback', 'Finds the last good release and prepares the rollback.'],
  ]),
  ...plugin('test-writer', 'quality', 'testing unit coverage', 'Adds missing tests.', [
    ['skill', 'write-tests', 'Writes unit tests for code that has none.'],
    ['agent', 'test-agent', 'Runs the tests and reports only the failures.'],
    ['skill', 'find-flaky-tests', 'Reruns a suite and lists tests that change result.'],
  ]),
];
const search = createSearch(all);
const run = (query: object) => {
  const full = { ...EMPTY_QUERY, ...query };
  return browse(all, full, search(full.q));
};
const names = (list: Artifact[]) => list.map(({ name }) => name);

const FIRST_RESULTS: [query: string, first: string][] = [
  ['Мені треба скіл для рев\'ю коду', 'review-code'],
  ['скіл для рев’ю коду', 'review-code'],
  ['ревю код скіл', 'review-code'],
  ['I need a skill for code review', 'review-code'],
  ['code-review', 'code-review'],
  ['agent for tests', 'test-agent'],
  ['агент для тестів', 'test-agent'],
  ['test-agent', 'test-agent'],
  ['deploy checklist', 'deploy-checklist'],
  ['скіл для розгортання', 'deploy-checklist'],
  ['міграція бази даних', 'plan-migration'],
  ['база даних', 'db-migrations'],
  ['агент з безпеки', 'security-reviewer'],
  ['mcp server', 'pr-index'],
  ['rollbacks', 'rollback'],
  ['planning a schema', 'plan-migration'],
  ['нестабільні тести', 'find-flaky-tests'],
  // One wrong, missing, extra or swapped letter.
  ['rollbakc', 'rollback'],
  ['rolback', 'rollback'],
  ['securiti agent', 'security-reviewer'],
  ['агент безпкеа', 'security-reviewer'],
];

for (const [query, first] of FIRST_RESULTS) {
  test(`"${query}" finds ${first} first`, () => {
    const { full, partial } = run({ q: query });
    assert.equal([...full, ...partial][0]?.name, first);
  });
}

test('separates partial matches', () => {
  const { full, partial } = run({ q: 'rollback unicorn' });
  assert.deepEqual(names(full), []);
  assert.ok(names(partial).includes('rollback'));
  assert.deepEqual(run({ q: 'zzzz' }).partial, []);
});

test('short words get no typo tolerance', () => {
  assert.deepEqual(names(run({ q: 'noda' }).full), []);
});

test('reads a type word as a filter, unless that hides everything', () => {
  assert.deepEqual(run({ q: 'agent' }).types, ['agent']);
  assert.deepEqual(names(run({ q: 'agent' }).full), ['security-reviewer', 'test-agent']);
  assert.equal(search('hook rollback').type, null);
  assert.deepEqual(search('рев\'ю агенти').words, ['review']);
  assert.equal(withoutTypeWord('скіл для рев’ю'), 'для рев’ю');
  assert.equal(withoutTypeWord('mcp server postgres'), 'postgres');
});

test('without a query lists plugins, and each filter counts without applying itself', () => {
  assert.deepEqual(names(run({}).full), ['code-review', 'db-migrations', 'deploy-checks', 'test-writer']);
  const { full, typeCounts, categoryCounts } = run({ types: ['skill'], categories: ['data'] });
  assert.deepEqual(names(full), ['plan-migration']);
  assert.deepEqual(typeCounts, { plugin: 1, skill: 1 });
  assert.deepEqual(categoryCounts, { quality: 3, data: 1, deployment: 1 });
});

test('a query survives the URL', () => {
  const query = { q: 'рев’ю & code', types: ['skill', 'agent'], categories: ['docs'] };
  assert.deepEqual(readQuery(writeQuery(query)), query);
  assert.equal(writeQuery(EMPTY_QUERY), '');
  assert.deepEqual(readQuery('?type=toString'), EMPTY_QUERY);
});

test('highlights matches and cuts an excerpt around the first one', () => {
  const terms = new Set(['review', 'ревю']);
  assert.deepEqual(highlight('A review.', terms), [{ text: 'A ', mark: false }, { text: 'review', mark: true }, { text: '.', mark: false }]);
  assert.deepEqual(highlight('рев’ю', terms), [{ text: 'рев’ю', mark: true }]);
  assert.match(excerpt(`${'word '.repeat(50)}**review** ${'word '.repeat(50)}`, terms), /^…word .*review.*word…$/);
  assert.equal(excerpt('nothing here', terms), '');
});

test('data files follow the rules', () => {
  assert.ok(Object.keys(synonyms).length >= 60);
  for (const [key, values] of Object.entries(synonyms)) {
    assert.deepEqual(words(key), [key], `"${key}" must be one lowercase word without apostrophes`);
    assert.ok(values.length && values.every((value) => words(value)[0] === value), `values of "${key}"`);
  }
  for (const type of Object.values(typeWords)) assert.ok(Object.hasOwn(t.types, type), type);
});

test('answers within 100 ms with 500 artifacts', () => {
  const many = Array.from({ length: 500 }, (_, i): Artifact =>
    ({ ...(all[i % all.length] as Artifact), id: `a${i}`, body: Array.from({ length: 400 }, (_, j) => `word${(i * j) % 5000}`).join(' ') }));
  const query = createSearch(many);
  query('warm up');
  const start = performance.now();
  browse(many, { ...EMPTY_QUERY, q: 'x' }, query('скіл для рев’ю коду deploment'));
  assert.ok(performance.now() - start < 100);
});
