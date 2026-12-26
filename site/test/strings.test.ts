import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const src = path.resolve(import.meta.dirname, '../src');

/** Likely visible texts, without messages for developers: between tags, in attributes that people read or hear, and capitalized strings. */
function hardcoded(source: string) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*(import|\/\/).*$/gm, '').replace(/(throw new Error|console\.\w+)\(.*\)/g, '');
  return [
    ...code.matchAll(/(?<!=)>\s*([A-Za-z][^<>{}()=;]*)[<{]/g),
    ...code.matchAll(/\s(?:aria-label|title|placeholder|label|description|alt)="([^"]*[A-Za-z][^"]*)"/g),
    ...code.matchAll(/['`]([A-Z][a-z]+(?: [^'`]*)?)['`]/g),
  ].map((match) => (match[1] ?? '').trim());
}

test('finds hardcoded texts', () => {
  assert.deepEqual(hardcoded('<p>Some text</p><a title="Go">{x ? \'Copied\' : `Open ${y}`}</a>'), ['Some text', 'Go', 'Copied', 'Open ${y}']);
  assert.deepEqual(hardcoded('<p class="a b">{t.page.raw}</p>'), []);
});

test('components and pages take their texts from strings.ts', () => {
  const files = globSync('{components,layouts,pages}/**/*.{astro,tsx}', { cwd: src });
  assert.ok(files.length > 8);
  const allowed = ['Mod ']; // Part of an artifact's name, not a label.
  const found = files.flatMap((file) => hardcoded(readFileSync(path.join(src, file), 'utf8'))
    .filter((text) => !allowed.some((other) => other.trim() === text)).map((text) => `${file}: ${text}`));
  assert.deepEqual(found, []);
});
