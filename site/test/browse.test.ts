import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browse, EMPTY_QUERY, readQuery, writeQuery } from '../src/browse.ts';
import type { Artifact } from '../src/indexer/index.ts';

const artifact = (type: Artifact['type'], name: string, plugin: string, category: string, body = ''): Artifact => ({
  id: type === 'plugin' ? name : `${plugin}/${type}/${name}`, type, name, plugin, category, body, invocation: null,
  description: `About ${name}`, version: '1.0.0', keywords: [], tags: [], sourcePath: null, externalUrl: null,
});
const all = [
  artifact('plugin', 'writer', 'writer', 'docs'),
  artifact('skill', 'readme', 'writer', 'docs', 'Опиши здоров’я проєкту'),
  artifact('plugin', 'audit', 'audit', 'quality'),
  artifact('skill', 'review-code', 'audit', 'quality'),
];
const names = (query: object) => browse(all, { ...EMPTY_QUERY, ...query }).results.map((a) => a.name);

test('lists only plugins until something is typed or a type is selected', () => {
  assert.deepEqual(names({}), ['audit', 'writer']);
  assert.deepEqual(names({ types: ['skill'] }), ['readme', 'review-code']);
});

test('matches every word by prefix, ignoring case and apostrophes', () => {
  assert.deepEqual(names({ q: 'COD rev' }), ['review-code']);
  assert.deepEqual(names({ q: "здоров'я" }), ['readme']);
  assert.deepEqual(names({ q: 'review missing' }), []);
});

test('each filter counts results without applying itself', () => {
  const { typeCounts, categoryCounts } = browse(all, { q: '', types: ['skill'], categories: ['docs'] });
  assert.deepEqual(typeCounts, { plugin: 1, skill: 1 });
  assert.deepEqual(categoryCounts, { docs: 1, quality: 1 });
});

test('a query survives the URL', () => {
  const query = { q: 'рев’ю & code', types: ['skill', 'agent'], categories: ['docs'] };
  assert.deepEqual(readQuery(writeQuery(query)), query);
  assert.equal(writeQuery(EMPTY_QUERY), '');
  assert.deepEqual(readQuery('?type=toString'), EMPTY_QUERY);
});
