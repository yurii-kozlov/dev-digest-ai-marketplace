# Contributing

## Add a plugin

1. Copy `plugins/example` to `plugins/<plugin-name>`. Use kebab-case, and don't start the name with `claude-`, `anthropic-` or `cc-plugin-`.
2. Edit `.claude-plugin/plugin.json`. Its `name` must equal the directory name.
3. Add an entry to `.claude-plugin/marketplace.json` with `"source": "./plugins/<plugin-name>"`.
4. Describe every skill, agent and command in the plugin's `README.md`, and link the plugin from the root `README.md`.

## Rules

- **Bump `version` in `plugin.json` on every plugin change.** Installed users don't receive a change until the version goes up. For a change that users don't need, such as a typo, a maintainer can add the `no-version-bump` label to the PR. See [Releases](docs/releases.md) for which number to raise and the scripts for releases and rollbacks.
- Set a plugin's `version` only in its `plugin.json`, never in its `marketplace.json` entry.
- **Raise the marketplace `version`** at the top of `marketplace.json` when you release a plugin or change the catalog, once per pull request: `python3 scripts/release.py bump marketplace patch -m "What changed"`.
- Don't reuse or silently drop a plugin name. When you rename or remove a plugin, add it to `renames` in `marketplace.json`: `"old": "new"`, or `"old": null` if it's gone.
- Keep only `plugin.json` in a plugin's `.claude-plugin/`. Components such as `skills/`, `agents/` and `hooks/` go in the plugin root.
- Plugins are copied when installed, so don't reference files outside the plugin directory. Use `${CLAUDE_PLUGIN_ROOT}` for bundled files in hooks and MCP configs, and `${CLAUDE_PLUGIN_DATA}` for data that must survive updates.
- Put executables in `scripts/`, not in a top-level `bin/`, which claude.ai and Cowork reject.
- Skills and agents are public and must work in any project: no paths, names or rules of one particular repository. Call a skill of another plugin by its full name and list that plugin in `dependencies`.
- Never commit secrets, and don't use Git LFS for plugin files.

## Check your change

```bash
python3 scripts/check_marketplace.py
claude plugin validate . --strict
```

Once your work is committed, check the version bump against `main` too:

```bash
python3 scripts/check_marketplace.py --base origin/main
```

Run the tests of the scripts and hooks:

```bash
python3 -m unittest discover tests
node --test tests/*.test.mjs
```

If you add or rename an agent or skill, also check that Claude Code finds everything under its full name, such as `sdd-engineering:run-plan`. This starts one short model session:

```bash
bash scripts/smoke_plugins.sh
```

### Evals

Evals check what Claude does with the plugins. They call a model, so run them by hand before a release and put the result in your pull request. From the root of the repository:

```bash
claude plugin eval . --scaffold --no-publish --model claude-sonnet-5-6 -j 4 \
  --max-cost-usd 10 --allow-tools Bash Write Edit
```

This runs every case three times with the plugins and three times without them. The latest results and what a run costs are in the [cost baseline](docs/cost-baseline.md). To run less, add one of these before `--allow-tools`:

- `--case refactor-fat-component`: one case.
- `--tag negative`: cases where the plugin must hold back, such as a typo that must not start the whole workflow.
- `--runs 1 --ablation none`: a quick look. Don't draw conclusions from a single run.

A case that needs one plugin goes in `plugins/<plugin-name>/evals/`. A case that needs several goes in `evals/<plugin-name>/` and lists them under `plugins:`, because Claude Code doesn't load a plugin whose dependencies are missing. A change to eval cases only doesn't need a new version: ask for the `no-version-bump` label.

When you write a grader, ask only for what the prompt asks for, and check files or the final answer rather than the whole trace.

The smoke eval checks the versions in the [stable channel](docs/releases.md#stable-channel), or your working copy with `--current`:

```bash
bash scripts/smoke_eval.sh
```

### Try it

To try a plugin from your working copy:

```bash
claude plugin marketplace add ./
claude plugin install <plugin-name>@dev-digest-ai
```

## Work on the site

The site in `site/` is built from the plugin files with Astro and React. It needs Node 24.

```bash
cd site
npm ci
npm run dev
```

Texts that visitors see live in `site/src/strings.ts`, not in components.

Before you open a pull request, run `npm test`, `npm run check` and `npm run build`. Every plugin change is also checked by the site build, which fails on broken files. See the [specification](docs/specs/marketplace-site.md).

If a search misses a word that people use, add it to `site/data/synonyms.json`. A key is the beginning of a word, and its values are the English words to search for. Add a row for it to the table in `site/test/search.test.ts`.
