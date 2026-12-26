# Marketplace site: v1 specification

Status: draft, 2026-12-26

A static site on GitHub Pages where people find a plugin, skill, agent or other artifact in this marketplace by describing what they need, check what it does, and copy the install command.

Address: `https://yurii-kozlov.github.io/dev-digest-ai-marketplace/`

## Goals

- Find an artifact from a plain-language query in English or Ukrainian.
- Show what a plugin contains and what it can run before the user installs it.
- Turn failed searches into plugin requests.
- Need no extra upkeep: everything shown comes from files already in this repository.

## Non-goals for v1

- A Ukrainian interface. The UI is English only, but search accepts Ukrainian queries.
- Semantic (embedding) search or an AI chat.
- Install counts, ratings, accounts or analytics.
- Contents of plugins hosted in other repositories (see [External plugins](#external-plugins)).

## Constraints

GitHub Pages serves static files only. So:

- All data is prepared at build time, and search runs in the browser.
- The site holds no secrets and makes no runtime calls to the GitHub API.
- The site lives under `/dev-digest-ai-marketplace/`, so every link and asset must respect that base path.
- Data is as fresh as the last successful deploy from `main`.

## Architecture

```text
marketplace.json + plugins/**  →  indexer  →  search index (JSON)  →  search in the browser
                                         →  static pages          →  plugin and artifact pages
```

| Part | Choice |
| :- | :- |
| Site generator | Astro, static output |
| Interactive parts | React components inside Astro pages: search, filters, theme switch and copy buttons |
| Search | MiniSearch, in the browser |
| Language | TypeScript, Node 24 (same as the current CI) |
| Location | `site/`, with its own `package.json` and committed lockfile |

The design prototype is in `site/public/design/` and is served at `/design/`. It is an unmodified export with sample data (only `index.html` was added), so don't build the site on its files. Until the real site exists, `site/public/index.html` redirects to the prototype. Remove that file when Astro generates the home page.

The indexer only reads and parses files. It must never execute or import anything from `plugins/`, because pull requests can contain untrusted code.

## Indexing

### Artifact types

Each row becomes one searchable artifact. The plugin itself is an artifact too.

| Type | Default location | Manifest key | Key's effect on the default |
| :- | :- | :- | :- |
| Skill | `skills/<name>/SKILL.md` | `skills` | Adds |
| Command | `commands/` | `commands` | Replaces |
| Agent | `agents/`, recursive | `agents` | Replaces |
| Hook | `hooks/hooks.json` | `hooks` | Merges |
| MCP server | `.mcp.json` | `mcpServers` | Merges |
| LSP server | `.lsp.json` | `lspServers` | Merges |
| Output style | `output-styles/` | `outputStyles` | Replaces |
| Workflow | `workflows/` | `workflows` | Replaces |
| Theme | `themes/` | `experimental.themes` | Replaces |
| Monitor | `monitors/monitors.json` | `experimental.monitors` | Replaces |

Rules:

- Follow the [manifest reference](https://code.claude.com/docs/en/plugins-reference) for path forms, inline definitions and naming. A single `SKILL.md` at the plugin root also counts as a skill when there is no `skills/` directory and no `skills` key.
- Show the name users type: `/<plugin>:<skill>` for skills and commands, `<plugin>:<agent>` for agents, including subfolders.
- Names in an `id` are lowercase and URL-safe. A short hash is added when that would lose characters, so `Bash` and `Bash.*` stay different.
- One hook artifact is one event and matcher pair. A hooks module (`modules` in `hooks.json`) is also listed as a hook, labelled "Mod".
- Component fields inside a `marketplace.json` entry are not supported in v1. The build fails and asks to move them to `plugin.json`.

### Artifact record

| Field | Source |
| :- | :- |
| `id` | `<plugin>` for plugins, otherwise `<plugin>/<type>/<name>`. Unique and stable, also used in the page URL |
| `type`, `name`, `invocation` | Component |
| `description` | Frontmatter or manifest. For hooks and servers, generated, such as "Runs on PostToolUse for Write\|Edit" |
| `plugin`, `version`, `keywords` | `plugin.json` |
| `category`, `tags` | `marketplace.json` |
| `body` | Markdown text without frontmatter. Empty for hooks and servers, whose configuration can contain secrets |
| `sourcePath` | Repository path, for the GitHub link. `externalUrl` replaces it for external plugins |

### Errors

- The build **fails** on invalid JSON, a missing referenced file, a path outside the plugin directory or a duplicate `id`. The message names the plugin and file.
- The build **warns** and continues when a description is missing or frontmatter doesn't parse. The artifact is indexed by name and body.

### External plugins

`check_marketplace.py` allows plugins from other repositories if they are pinned to a commit. v1 indexes only their `marketplace.json` entry. The plugin page links to the source and says: "This plugin is hosted in another repository. Its contents are not shown here."

## Search

### Query processing

Example: `Мені треба скіл для рев'ю коду` → type `Skill`, words `review`, `code`.

1. Lowercase, and unify or remove apostrophes, so `рев'ю`, `рев’ю` and `ревю` are equal.
2. Drop filler words in both languages ("I need", "for", "мені", "треба", "для").
3. Turn a type word ("skill", "скіл", "agent", "агент") into a type filter, shown as a removable chip. If the filter leaves no results, drop it and search for the word as text.
4. Expand the remaining words with synonyms. The original word is always kept.

If nothing is left after these steps, show all artifacts of the selected type.

### Synonyms

Synonyms live in `site/data/synonyms.json`, which contributors can edit without touching code. Keys are word stems, to cover Ukrainian inflection:

```json
{
  "ревю": ["review"],
  "тест": ["test", "testing"],
  "безпек": ["security"],
  "розгорта": ["deploy", "deployment"]
}
```

A query word matches a key when it starts with it. If several keys match, the longest wins. Filler and type words live in the same folder. The first version covers at least 60 common development terms.

### Matching and ranking

- Match whole words and prefixes. Allow typos only in words of 5 or more characters.
- Field weights, highest first: name, keywords and tags, description, body. An exact name match always comes first.
- Artifacts that match every query word come first. The rest follow under a "Partial matches" heading.
- Ties are ordered by name, so results are stable.

### Results

Each card shows the type, name, description, parent plugin and version, a text excerpt with the match highlighted, and a button that copies the install command. The button label names the plugin ("Install `example`"), because a skill or agent can't be installed on its own.

- Results update while typing, without a page reload.
- Filters: type and category, several values each, with result counts.
- `q`, `type` and `category` are kept in the URL, so a search can be shared and the Back button works.
- With an empty query, the page shows all plugins.

### Nothing found

Show the query, a "Clear filters" button if any are active, and **Request a plugin**. That opens a new GitHub issue with the query filled in, using the `plugin-request.yml` issue form. Nothing is sent until the user submits the issue on GitHub.

## Pages

| Page | Path |
| :- | :- |
| Search | `/` |
| Plugin | `/plugins/<plugin>/` |
| Artifact | `/plugins/<plugin>/<type>/<name>/` |
| Not found | `/404.html`, with a search link |

For each `renames` entry in `marketplace.json`, the old plugin path redirects to the new page or, for `null`, says that the plugin was removed.

### Plugin page

- Name, description, version, author, license, category and keywords.
- Install commands with copy buttons: add the marketplace, then install the plugin.
- List of artifacts, grouped by type.
- "What this plugin can run" (below).
- Rendered `README.md` and a link to the source on GitHub.

### Artifact page

- Name, type, description, invocation, parent plugin and install command.
- Relevant settings, such as `model` and allowed tools.
- The file's content, switchable between rendered and raw. Hooks and servers show their JSON configuration.
- Link to the source file on GitHub.

### What this plugin can run

This block summarizes what the plugin's files declare:

| Item | What to show |
| :- | :- |
| Hooks | Event, matcher, hook type, and the command, URL or prompt |
| Mods | Path of the hooks module |
| MCP servers | Command and arguments, or remote URL |
| LSP servers and monitors | Command |
| Skills and commands | Pre-approved tools, hooks in frontmatter, and shell commands that run when the skill loads |
| Agents | Allowed tools, or "Inherits all tools" when no list is set |
| Bundled scripts | Paths of executable and script files, linked to GitHub |
| Network and dependencies | Declared `network.hosts` and `dependencies` |

- Show environment variable and header names, but never their values.
- If nothing is found, say "No hooks, servers or scripts found". Never call a plugin "safe" or "verified".
- Always show: "Generated from the plugin's files. It is not a security review. Read the source before you install."

## Quality requirements

**Security**
- Treat all plugin content as untrusted. Sanitize rendered Markdown with an allowlist: no scripts, event handlers, iframes, forms or `javascript:` links.
- Insert names, excerpts and queries as text, never as HTML.
- Load no third-party scripts, fonts or trackers. Set a Content Security Policy that allows scripts only from the site itself, plus the hashes of Astro's own inline scripts.

**Accessibility**
- Meet WCAG 2.2 AA. Everything works from the keyboard, focus is visible, and the result count is announced to screen readers.
- Support light and dark themes from the system setting, and screens from 360 px wide.

**Performance**
- With 500 artifacts, results appear within 100 ms of a keystroke on a mid-range laptop.
- The search index stays under 1 MB gzipped. The build warns above that. The first fix is to truncate `body`.

**Without JavaScript**, the plugin list, plugin pages and artifact pages stay readable. Only search and copy buttons need it.

## Build and deployment

- **Pull requests:** a new job in `validate.yml` installs dependencies from the lockfile, runs the tests and builds the site. It has read-only permissions and doesn't deploy.
- **`main`:** a new `pages.yml` workflow builds and deploys. Only its deploy job gets `pages: write` and `id-token: write`.
- Pin actions to a commit SHA, as `validate.yml` already does.
- A failed build leaves the previous version online.

One-time setup by the repository owner: push the first commit to `main`, then set **Settings → Pages → Source** to **GitHub Actions**.

## Tests

- **Indexer:** fixture plugins covering every artifact type, the adds/replaces/merges rules, inline definitions and each build error. Fixtures live in `site/`, not in `plugins/`.
- **Search:** a table of queries with expected top results, in both languages, with typos and filler words. New synonyms should come with a row here.
- **Security:** a fixture with malicious Markdown and a fixture with secret-like values in `env`.
- **Browser:** search, filter, open a plugin, copy a command and restore a search from its URL, all under the real base path.

## Acceptance criteria

1. Adding a plugin under the existing contribution rules makes it searchable after merge, with no changes in `site/`.
2. On the fixture catalog, `Мені треба скіл для рев'ю коду` and `I need a skill for code review` return the same first result.
3. A one-letter typo in a word of 5 or more characters still finds the artifact.
4. Opening a copied search URL restores the query, filters and results.
5. Every card and page shows the correct install command for the parent plugin.
6. A plugin with a hook, an MCP server and a script shows all three under "What this plugin can run", with no environment values.
7. The malicious Markdown fixture runs no script.
8. A search with no results opens a GitHub issue form containing the query.
9. A broken plugin fails the pull request check with a message naming the file.
10. Automated accessibility checks report no WCAG A or AA violations on the search, plugin and artifact pages.

## Delivery order

1. Indexer with fixtures and tests.
2. Plugin and artifact pages, including "What this plugin can run".
3. Search, filters and synonyms.
4. Issue form, pull request check and deployment.
5. Link to the site from the root `README.md`, and a note on synonyms in `CONTRIBUTING.md`.

## Later

**v2**
- Plugin sets: select several plugins and copy one command block or a `settings.json` fragment for a team.
- Version history per plugin and an RSS feed.
- Estimated context size of each plugin.

**v3**
- Feedback through giscus (GitHub Discussions).
- Contents of external plugins, fetched at their pinned commit.
- Semantic search, if the search tests or plugin requests show that synonyms are not enough.
