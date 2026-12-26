import { useEffect, useMemo, useState } from 'react';
import { browse, EMPTY_QUERY, type Query, readQuery, TYPE_LABELS, writeQuery } from '../browse.ts';
import type { Artifact } from '../indexer/index.ts';
import { pageUrl, REPO_URL, url } from '../site.ts';
import { useCopy } from './useCopy.ts';

interface Props {
  /** Artifacts without `body`, which is loaded later from the search index. */
  artifacts: Artifact[];
  marketplace: string;
}

const toggled = (values: string[], value: string) =>
  values.includes(value) ? values.filter((other) => other !== value) : [...values, value];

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

  const { results, typeCounts, categoryCounts } = useMemo(() => browse(artifacts, query), [artifacts, query]);
  const types = useMemo(() => {
    const present = new Set<string>(artifacts.map((artifact) => artifact.type));
    return Object.entries(TYPE_LABELS).filter(([type]) => present.has(type));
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

  const filterCount = query.types.length + query.categories.length;
  const clearFilters = () => update({ types: [], categories: [] });
  const searching = query.q.trim() !== '';
  const noun = !searching && query.types.every((type) => type === 'plugin') ? 'plugin' : 'artifact';
  const countText = results.length ? `${results.length} ${noun}${results.length === 1 ? '' : 's'}` : 'No matches';

  const filter = (label: string, count: number, on: boolean, toggle: () => void, type?: string) => (
    <button key={label} type="button" className="filter" aria-pressed={on} onClick={toggle}>
      {type && <span className="dot" data-type={type} aria-hidden="true" />}
      <span>{label}</span>
      <span className="count">{count}</span>
    </button>
  );

  return (
    <div className="catalog">
      <search className="search">
        <label htmlFor="q" className="sr-only">Search the catalog</label>
        <input
          id="q" type="search" autoComplete="off" placeholder="Describe what you need" value={query.q}
          onChange={(event) => update({ q: event.target.value }, 'replaceState')}
        />
      </search>

      <button
        type="button" className="button filters-toggle" aria-expanded={filtersOpen} aria-controls="filters"
        onClick={() => setFiltersOpen(!filtersOpen)}
      >
        {filtersOpen ? 'Hide filters' : 'Filters'}{filterCount > 0 && ` (${filterCount})`}
      </button>

      <aside id="filters" className="filters" data-open={filtersOpen} aria-label="Filters">
        <div className="filters-head">
          <h2>Filters</h2>
          {filterCount > 0 && <button type="button" className="ghost" onClick={clearFilters}>Clear filters</button>}
        </div>
        <div role="group" aria-labelledby="filter-type">
          <h3 id="filter-type">Type</h3>
          {types.map(([type, label]) => filter(
            label, typeCounts[type] ?? 0, query.types.includes(type),
            () => update({ types: toggled(query.types, type) }), type,
          ))}
        </div>
        {categories.length > 0 && (
          <div role="group" aria-labelledby="filter-category">
            <h3 id="filter-category">Category</h3>
            {categories.map((category) => filter(
              category, categoryCounts[category] ?? 0, query.categories.includes(category),
              () => update({ categories: toggled(query.categories, category) }),
            ))}
          </div>
        )}
      </aside>

      <section className="results" aria-labelledby="results-title">
        <div>
          <h1 id="results-title">{searching ? 'Search results' : 'Browse the catalog'}</h1>
          <p className="muted" role="status">{countText}</p>
        </div>

        {results.length > 0 ? (
          <ul className="cards">
            {results.map((artifact) => {
              const command = `/plugin install ${artifact.plugin}@${marketplace}`;
              return (
                <li key={artifact.id} className="card">
                  <div className="card-top">
                    <span className="badge" data-type={artifact.type}>{TYPE_LABELS[artifact.type]}</span>
                    <span className="mono muted">
                      {[artifact.type !== 'plugin' && artifact.plugin, artifact.version].filter(Boolean).join(' ')}
                    </span>
                  </div>
                  <h2>{artifact.name}</h2>
                  <p>{artifact.description}</p>
                  {artifact.keywords.length > 0 && (
                    <p className="mono muted">{artifact.keywords.map((keyword) => `#${keyword}`).join('  ')}</p>
                  )}
                  <div className="card-actions">
                    <button type="button" className="ghost" title={command} onClick={() => copy(artifact.id, command)}>
                      {copied === artifact.id ? 'Command copied' : `Install ${artifact.plugin}`}
                    </button>
                    <a className="button primary" href={pageUrl(artifact.id)} aria-label={`Open ${artifact.name}`}>Open</a>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="card empty">
            <h2>{searching ? `Nothing found for “${query.q.trim()}”` : 'Nothing found'}</h2>
            <p>
              Try fewer or different words. If the marketplace doesn’t have it yet, ask for it on GitHub.
              Nothing is sent until you submit the issue there.
            </p>
            <div className="card-actions">
              {filterCount > 0 && <button type="button" className="button" onClick={clearFilters}>Clear filters</button>}
              <a
                className="button primary"
                href={`${REPO_URL}/issues/new?${new URLSearchParams({ title: `Plugin request: ${query.q.trim()}` })}`}
              >
                Request a plugin
              </a>
            </div>
          </div>
        )}
        <span className="sr-only" role="status">{copied && 'Install command copied'}</span>
      </section>
    </div>
  );
}
