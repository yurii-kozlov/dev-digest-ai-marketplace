import { useEffect, useMemo, useState } from 'react';
import { browse, EMPTY_QUERY, type Query, readQuery, writeQuery } from '../browse.ts';
import type { Artifact } from '../indexer/index.ts';
import { createSearch, excerpt, highlight, withoutTypeWord } from '../search.ts';
import { pageUrl, REPO_URL, url } from '../site.ts';
import { t } from '../strings.ts';
import { useCopy } from './useCopy.ts';

interface Props {
  /** Artifacts without `body`, which is loaded later from the search index. */
  artifacts: Artifact[];
  marketplace: string;
}

const toggled = (values: string[], value: string) =>
  values.includes(value) ? values.filter((other) => other !== value) : [...values, value];

function Highlighted({ text, terms }: { text: string; terms: Set<string> | undefined }) {
  if (!terms) return text;
  return highlight(text, terms).map(({ text: part, mark }, index) => (mark ? <mark key={index}>{part}</mark> : part));
}

export default function Catalog({ artifacts: initial, marketplace }: Props) {
  const [artifacts, setArtifacts] = useState(initial);
  const [query, setQuery] = useState<Query>(EMPTY_QUERY);
  const { copied, copy } = useCopy();
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    const restore = () => setQuery(readQuery(location.search));
    restore();
    window.addEventListener('popstate', restore);
    fetch(url('search-index.json'))
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
      .then(setArtifacts)
      .catch((error) => console.warn('Search covers names and descriptions only:', error));
    return () => window.removeEventListener('popstate', restore);
  }, []);

  const searching = query.q.trim() !== '';
  // Building the index takes time, so it waits for the first query.
  const search = useMemo(() => (searching ? createSearch(artifacts) : null), [artifacts, searching]);
  const found = useMemo(() => search?.(query.q) ?? { type: null, words: [], matches: null }, [search, query.q]);
  const { full, partial, types: activeTypes, typeCounts, categoryCounts } = useMemo(
    () => browse(artifacts, query, found), [artifacts, query, found],
  );
  const types = useMemo(() => {
    const present = new Set<string>(artifacts.map((artifact) => artifact.type));
    return Object.entries(t.types).filter(([type]) => present.has(type));
  }, [artifacts]);
  const categories = useMemo(
    () => [...new Set(artifacts.map((artifact) => artifact.category).filter(Boolean))].sort(),
    [artifacts],
  );

  /** Filters add a history entry. Typing doesn't, or Back would undo one letter at a time. */
  const update = (change: Partial<Query>, method: 'pushState' | 'replaceState' = 'pushState') => {
    const next = { ...query, ...change };
    setQuery(next);
    history[method](null, '', location.pathname + writeQuery(next));
  };

  const filterCount = activeTypes.length + query.categories.length;
  const dropTypeWord = found.type ? withoutTypeWord(query.q) : query.q;
  const clearFilters = () => update({ q: dropTypeWord, types: [], categories: [] });
  const toggleType = (type: string) => update(type === found.type
    ? { q: dropTypeWord, types: query.types.filter((other) => other !== type) }
    : { types: toggled(query.types, type) });
  const typeName = found.type ? t.types[found.type as keyof typeof t.types] : '';
  const total = full.length + partial.length;
  const onlyPlugins = !found.matches && activeTypes.every((type) => type === 'plugin');
  const countText = !total ? t.catalog.noMatches
    : partial.length ? t.catalog.matches(full.length, partial.length)
      : onlyPlugins ? t.catalog.plugins(total) : t.catalog.artifacts(total);

  const filter = (label: string, count: number, on: boolean, toggle: () => void, type?: string) => (
    <button key={label} type="button" className="filter" aria-pressed={on} onClick={toggle}>
      {type && <span className="dot" data-type={type} aria-hidden="true" />}
      <span>{label}</span>
      <span className="count">{count}</span>
    </button>
  );

  const card = (artifact: Artifact) => {
    const terms = found.matches?.get(artifact.id)?.terms;
    const context = terms ? excerpt(artifact.body, terms) : '';
    const command = `/plugin install ${artifact.plugin}@${marketplace}`;
    return (
      <li key={artifact.id} className="card">
        <div className="card-top">
          <span className="badge" data-type={artifact.type}>{t.types[artifact.type]}</span>
          <span className="mono muted">
            {[artifact.type !== 'plugin' && artifact.plugin, artifact.version].filter(Boolean).join(' ')}
          </span>
        </div>
        <h3>{artifact.name}</h3>
        <p><Highlighted text={artifact.description} terms={terms} /></p>
        {context && <p className="excerpt muted"><Highlighted text={context} terms={terms} /></p>}
        {artifact.keywords.length > 0 && (
          <p className="mono muted">{artifact.keywords.map((keyword) => `#${keyword}`).join('  ')}</p>
        )}
        <div className="card-actions">
          <button type="button" className="ghost" title={command} onClick={() => copy(artifact.id, command)}>
            {copied === artifact.id ? t.copy.commandCopied : t.catalog.install(artifact.plugin)}
          </button>
          <a className="button primary" href={pageUrl(artifact.id)} aria-label={t.catalog.openLabel(artifact.name)}>{t.catalog.open}</a>
        </div>
      </li>
    );
  };

  return (
    <div className="catalog">
      <search className="search">
        <label htmlFor="q" className="sr-only">{t.catalog.searchLabel}</label>
        <input
          id="q" type="search" autoComplete="off" placeholder={t.catalog.searchPlaceholder} value={query.q}
          onChange={(event) => update({ q: event.target.value }, 'replaceState')}
        />
      </search>

      <button
        type="button" className="button filters-toggle" aria-expanded={filtersOpen} aria-controls="filters"
        onClick={() => setFiltersOpen(!filtersOpen)}
      >
        {filtersOpen ? t.filters.hide : t.filters.title}{filterCount > 0 && ` (${filterCount})`}
      </button>

      <aside id="filters" className="filters" data-open={filtersOpen} aria-label={t.filters.title}>
        <div className="filters-head">
          <h2>{t.filters.title}</h2>
          {filterCount > 0 && <button type="button" className="ghost" onClick={clearFilters}>{t.filters.clear}</button>}
        </div>
        <div role="group" aria-labelledby="filter-type">
          <h3 id="filter-type">{t.filters.type}</h3>
          {types.map(([type, label]) => filter(
            label, typeCounts[type] ?? 0, activeTypes.includes(type), () => toggleType(type), type,
          ))}
        </div>
        {categories.length > 0 && (
          <div role="group" aria-labelledby="filter-category">
            <h3 id="filter-category">{t.filters.category}</h3>
            {categories.map((category) => filter(
              category, categoryCounts[category] ?? 0, query.categories.includes(category),
              () => update({ categories: toggled(query.categories, category) }),
            ))}
          </div>
        )}
      </aside>

      <section className="results" aria-labelledby="results-title">
        <div>
          <h1 id="results-title">{searching ? t.catalog.resultsTitle : t.catalog.browseTitle}</h1>
          <p className="muted" role="status">{countText}</p>
        </div>

        {(found.type || found.words.length > 0) && (
          <div className="understood">
            {found.type && (
              <button
                type="button" className="chip" aria-label={t.catalog.removeTypeChip(typeName)}
                onClick={() => update({ q: dropTypeWord })}
              >
                {t.catalog.typeChip(typeName)} <span aria-hidden="true">×</span>
              </button>
            )}
            {found.words.length > 0 && <span className="muted">{t.catalog.searchingFor} <strong>{found.words.join(', ')}</strong></span>}
          </div>
        )}

        {total > 0 ? (<>
          {full.length > 0 && (
          <ul className="cards">
            {full.map(card)}
          </ul>
          )}
          {partial.length > 0 && (<>
            <h2>{t.catalog.partialTitle}</h2>
            <ul className="cards">{partial.map(card)}</ul>
          </>)}
        </>) : (
          <div className="card empty">
            <h2>{searching ? t.nothingFound.titleFor(query.q.trim()) : t.nothingFound.title}</h2>
            <p>{t.nothingFound.hint}</p>
            <div className="card-actions">
              {filterCount > 0 && <button type="button" className="button" onClick={clearFilters}>{t.filters.clear}</button>}
              <a
                className="button primary"
                href={`${REPO_URL}/issues/new?${new URLSearchParams({ title: t.nothingFound.issueTitle(query.q.trim()) })}`}
              >
                {t.nothingFound.request}
              </a>
            </div>
          </div>
        )}
        <span className="sr-only" role="status">{copied && t.copy.installCopied}</span>
      </section>
    </div>
  );
}
