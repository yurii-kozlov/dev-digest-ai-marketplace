import MiniSearch from 'minisearch';
import fillerWords from '../data/filler-words.json' with { type: 'json' };
import synonymsFile from '../data/synonyms.json' with { type: 'json' };
import typeWordsFile from '../data/type-words.json' with { type: 'json' };
import type { Artifact } from './indexer/index.ts';

export interface Match {
  score: number;
  /** Every query word was found. */
  full: boolean;
  exactName: boolean;
  /** Words of the artifact that matched, for highlighting. */
  terms: Set<string>;
}

export interface SearchResult {
  /** Type named in the query, such as "skill" or "скіл". */
  type: string | null;
  /** What was searched for, in English where a synonym is known. */
  words: string[];
  /** By artifact id. Null if the query has no words to search for. */
  matches: Map<string, Match> | null;
}

const FILLER = new Set(fillerWords);
const SYNONYMS = new Map<string, string[]>(Object.entries(synonymsFile));
const TYPE_WORDS = Object.entries(typeWordsFile);
const WORD = /[\p{L}\p{N}'’ʼ`]+/gu;
const FUZZY_LENGTH = 5;

const normalize = (text: string) => text.normalize('NFC').toLowerCase().replace(/['’ʼ`]/g, '');
export const words = (text: string) => normalize(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/** English type words match with a plural "s", Ukrainian ones with any short ending. */
function typeOf(word: string) {
  return TYPE_WORDS.find(([stem]) => (/^[a-z]/.test(stem)
    ? word === stem || word === `${stem}s`
    : word.startsWith(stem) && word.length - stem.length <= 3))?.[1] ?? null;
}

/** Same, or one letter added, missing, changed or swapped with its neighbor. */
function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function synonyms(word: string, typos = false) {
  const keys = [...SYNONYMS.keys()].filter((key) => (typos
    ? key.length >= FUZZY_LENGTH && [-1, 0, 1].some((extra) => near(key, word.slice(0, key.length + extra)))
    : word.startsWith(key)));
  const longest = keys.sort((a, b) => b.length - a.length)[0];
  return longest === undefined ? [] : SYNONYMS.get(longest) ?? [];
}

/** The word with each pair of neighboring letters swapped, because MiniSearch counts a swap as two typos. */
const swaps = (word: string) => Array.from({ length: word.length - 1 }, (_, i) =>
  word.slice(0, i) + word.charAt(i + 1) + word.charAt(i) + word.slice(i + 2));

/** "reviews" also searches for "review", and "planning" for "plan". Other languages get only synonyms. */
function withoutEnding(word: string) {
  const stem = /^([a-z]{4,}?)(?:ing|ed|es|s)$/.exec(word)?.[1];
  return stem ? [stem, stem.replace(/([b-df-hj-np-tv-z])\1$/, '$1')] : [];
}

function parse(query: string) {
  let type: string | null = null;
  const rest: string[] = [];
  for (const word of words(query)) {
    if (FILLER.has(word)) continue;
    const named: string | null = type ? null : typeOf(word);
    if (named) type = named;
    else rest.push(word);
  }
  // "MCP server" names one type.
  return { type, words: type?.endsWith('-server') ? rest.filter((word) => !/^(servers?|сервер.{0,3})$/.test(word)) : rest };
}

/** The query without the words that `parse` read as a type. Used to remove the type chip. */
export function withoutTypeWord(query: string) {
  const { type } = parse(query);
  let removed = false;
  return query.replace(WORD, (word) => {
    const [normalized = ''] = words(word);
    if (!removed && !FILLER.has(normalized) && type && typeOf(normalized) === type) {
      removed = true;
      return '';
    }
    return type?.endsWith('-server') && /^(servers?|сервер.{0,3})$/.test(normalized) ? '' : word;
  }).replace(/\s+/g, ' ').trim();
}

export function createSearch(artifacts: Artifact[]) {
  const index = new MiniSearch({
    fields: ['name', 'keywords', 'description', 'body'],
    tokenize: words,
    processTerm: (term) => term,
    extractField: (artifact, field) => {
      if (field === 'keywords') return [...artifact.keywords, ...artifact.tags].join(' ');
      return artifact[field as 'id'];
    },
    searchOptions: { boost: { name: 8, keywords: 5, description: 3, body: 1 }, combineWith: 'OR' },
  });
  index.addAll(artifacts);
  const types = new Map(artifacts.map(({ id, type }) => [id, type]));
  const names = new Map(artifacts.map(({ id, name }) => [id, words(name).join(' ')]));

  function find(word: string) {
    const exact = (alternatives: string[]) => ({ queries: alternatives, prefix: true });
    const alternatives = synonyms(word);
    const found = index.search({
      queries: [{ queries: [word], prefix: true, fuzzy: word.length >= FUZZY_LENGTH ? 1 : false }, exact([...withoutEnding(word), ...alternatives])],
    });
    if (found.length || word.length < FUZZY_LENGTH) return { found, shown: alternatives };
    const guesses = synonyms(word, true);
    return { found: index.search(exact([...swaps(word), ...guesses])), shown: guesses };
  }

  return (query: string): SearchResult => {
    const typed = words(query).join(' ');
    let { type, words: wanted } = parse(query);
    if ([...names.values()].includes(typed)) {
      // An artifact has exactly this name, so a word such as "agent" is part of the name.
      type = null;
      wanted = words(query);
    }

    const run = () => {
      const matches = new Map<string, Match & { count: number }>();
      const shown = wanted.map((word) => {
        const { found, shown: [translation] } = find(word);
        for (const { id, score, match } of found) {
          const known = matches.get(id) ?? { score: 0, full: false, exactName: names.get(id) === typed, terms: new Set(), count: 0 };
          known.score += score;
          known.count += 1;
          known.full = known.count === wanted.length;
          for (const term of Object.keys(match)) known.terms.add(term);
          matches.set(id, known);
        }
        return /^\p{Script=Cyrillic}/u.test(word) && translation ? translation : word;
      });
      return { type, words: shown, matches };
    };

    if (!wanted.length) return { type, words: [], matches: null };
    const result = run();
    if (!type || [...result.matches.keys()].some((id) => types.get(id) === type)) return result;
    // The type filter would hide everything. Search for the type word as text instead.
    type = null;
    wanted = words(query).filter((word) => !FILLER.has(word));
    return run();
  };
}

export interface Segment {
  text: string;
  mark: boolean;
}

/** Splits text into matched and other parts. */
export function highlight(text: string, terms: Set<string>): Segment[] {
  const segments: Segment[] = [];
  let end = 0;
  for (const match of text.matchAll(WORD)) {
    if (!words(match[0]).some((word) => terms.has(word))) continue;
    if (match.index > end) segments.push({ text: text.slice(end, match.index), mark: false });
    end = match.index + match[0].length;
    segments.push({ text: match[0], mark: true });
  }
  if (end < text.length) segments.push({ text: text.slice(end), mark: false });
  return segments;
}

/** About 160 characters around the first match in Markdown text, or an empty string. */
export function excerpt(body: string, terms: Set<string>) {
  const text = body.replace(/\]\([^)]*\)/g, ']').replace(/[*_#>|[\]`]+/g, ' ').replace(/\s+/g, ' ').trim();
  const first = [...text.matchAll(WORD)].find((match) => words(match[0]).some((word) => terms.has(word)));
  if (!first) return '';
  let start = Math.max(0, first.index - 60);
  let end = Math.min(text.length, start + 160);
  if (start > 0) start = Math.min(first.index, text.indexOf(' ', start) + 1);
  if (end < text.length) end = Math.max(first.index + first[0].length, text.lastIndexOf(' ', end));
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
}
