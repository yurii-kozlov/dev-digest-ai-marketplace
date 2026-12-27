# Dev Digest AI Marketplace

A [Claude Code](https://code.claude.com/docs/en/plugins) plugin marketplace with a Spec Driven Development workflow, read-only research and review agents, and engineering skills for TypeScript apps. The plugins work in any repository.

**[Browse the catalog](https://yurii-kozlov.github.io/dev-digest-ai-marketplace/)** to search every plugin, skill, agent and hook in English or Ukrainian, and to see what each plugin can run before you install it.

- [Quick start](#quick-start)
- [Plugins](#plugins)
- [Usage](#usage)
- [Principles](#principles)
- [Repository layout](#repository-layout)
- [Contributing](#contributing)
- [Security](#security)

## Quick start

Add the marketplace once, then install a plugin from it:

```bash
claude plugin marketplace add https://github.com/yurii-kozlov/dev-digest-ai-marketplace.git
claude plugin install sdd-engineering@dev-digest-ai
```

This gives you the latest version. To get only versions that passed the smoke eval, use the [stable channel](#latest-or-stable).

Inside Claude Code, the same commands start with `/plugin` instead of `claude plugin`. If a session is already open, run `/reload-plugins` or start a new one.

## Plugins

| Plugin | Description |
| :- | :- |
| [sdd-engineering](plugins/sdd-engineering/README.md) | Spec Driven Development workflow: turn an idea into a spec, a plan, reviewed and verified code, and a retrospective |
| [architecture-review](plugins/architecture-review/README.md) | Read-only reviewer agent that checks a change against your project's architectural boundaries and reports findings with evidence |
| [research-tools](plugins/research-tools/README.md) | Read-only researcher agent that answers a concrete question from your repository or the web, with evidence for every claim |
| [engineering-paved-path](plugins/engineering-paved-path/README.md) | Shared engineering skills for TypeScript apps: React, Next.js, Fastify, Drizzle, PostgreSQL, Zod, architecture, testing, security and UX review |
| [example](plugins/example/README.md) | Starter plugin with one greeting skill, used as a template for new plugins |

`sdd-engineering` installs the other three engineering plugins with it, and `architecture-review` installs `engineering-paved-path`. `research-tools` and `engineering-paved-path` need nothing else.

## Usage

### Which plugin to start with

| You want to | Install | Then |
| :- | :- | :- |
| Build a feature from idea to checked code | `sdd-engineering` | Ask for the `spec-creator` agent, as shown below |
| Check that a change keeps your architecture | `architecture-review` | "Use the architecture-reviewer agent on my changes" |
| Get an answer with sources | `research-tools` | "Use the researcher agent: where do we validate webhook signatures?" |
| Give Claude better habits in a TypeScript app | `engineering-paved-path` | Work as usual. Claude picks a skill when the task matches it |

### Calling skills and agents

- **Skills** have the form `/<plugin>:<skill>`, such as `/engineering-paved-path:security`. Claude also starts most of them by itself when they fit the task.
- **Agents** have the form `<plugin>:<agent>`, such as `research-tools:researcher`. Ask for one in plain words, or type `@` and pick it.

### Example: from idea to code

1. **Spec.** "Use the spec-creator agent to write a spec for saved filters on the orders page." Answer its questions, then approve the spec.
2. **Plan.** "Use the implementation-planner agent on `docs/specs/saved-filters.md` and save the plan to `docs/plans/saved-filters.md`." Read the plan before you go on.
3. **Run.** `/sdd-engineering:run-plan docs/plans/saved-filters.md` implements, reviews and verifies it.
4. **Commit.** Review the diff and commit it yourself. The workflow never commits or pushes.

The [sdd-engineering README](plugins/sdd-engineering/README.md) has the full walkthrough, requirements and options.

### Sharing plugins with your team

By default, a plugin is installed for you in all your projects. To save it in the current project's `.claude/settings.json`, which you can commit, use the project scope:

```bash
claude plugin install architecture-review@dev-digest-ai --scope project
```

### Latest or stable

| Channel | Marketplace name | What you get |
| :- | :- | :- |
| Latest | `dev-digest-ai` | Every release, as soon as it is merged |
| Stable | `dev-digest-ai-stable` | The versions in [`channels/stable.json`](channels/stable.json), which passed the smoke eval. Dependencies are held at the listed versions too |

To install from the stable channel:

```bash
claude plugin marketplace add https://yurii-kozlov.github.io/dev-digest-ai-marketplace/stable/marketplace.json
claude plugin install sdd-engineering@dev-digest-ai-stable
```

Use one channel at a time: both have the same plugins under the same names.

### Updating

An update has two steps. The first downloads the new catalog and changes no plugin. The second updates the plugin:

```bash
claude plugin marketplace update dev-digest-ai
claude plugin update sdd-engineering@dev-digest-ai
```

Then run `/reload-plugins` or start a new session. `claude plugin list` shows the version you have. If you installed with `--scope project` or `--scope local`, run the commands in that project and add the same `--scope` to `update`.

Auto-update is off by default for third-party marketplaces. To turn it on, run `/plugin` in Claude Code, open **Marketplaces**, select `dev-digest-ai` and enable auto-update.

### Going back to a verified version

If a new release causes problems, switch to the stable channel:

```bash
claude plugin uninstall sdd-engineering@dev-digest-ai --prune
claude plugin marketplace add https://yurii-kozlov.github.io/dev-digest-ai-marketplace/stable/marketplace.json
claude plugin install sdd-engineering@dev-digest-ai-stable
claude plugin list
```

`--prune` also removes the dependencies that nothing else needs, so that they come from the stable channel too. Your specs, plans and `.sdd/` runs stay in your project. To return to the latest version, do the same with the two names swapped.

To go back to one particular version of the whole marketplace, such as `v1.0.0`, [pin the marketplace to it](docs/releases.md#go-back-to-a-marketplace-version).

### Removing

```bash
claude plugin uninstall sdd-engineering@dev-digest-ai --prune
```

[Releases](docs/releases.md) lists what changed in each version.

### SSH or HTTPS

The commands above use HTTPS and need no GitHub account or SSH key.

If you added the marketplace as `yurii-kozlov/dev-digest-ai-marketplace`, Claude Code looks up the versions of dependencies over SSH. Without an SSH key for GitHub, the install still works, but it warns that `Looking up the released versions … failed` and uses the copy from the catalog. To fix it, do one of these:

- Remove the marketplace and add it again with the `https://` address. This also uninstalls its plugins, so install them again:

  ```bash
  claude plugin marketplace remove dev-digest-ai
  claude plugin marketplace add https://github.com/yurii-kozlov/dev-digest-ai-marketplace.git
  claude plugin install sdd-engineering@dev-digest-ai
  ```

- Set `CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1` in your shell profile.
- [Add an SSH key to GitHub](https://docs.github.com/en/authentication/connecting-to-github-with-ssh) and check it with `ssh -T git@github.com`.

## Principles

- **Your project's rules win.** Plugins contain no paths, names or rules of one particular repository. When a skill and your `CLAUDE.md` disagree, your file decides.
- **People decide.** You approve the spec and the plan, and you commit the result.
- **The one who writes doesn't judge.** Separate agents review and verify the code. They have no edit tools, and the implementer can't approve its own work.
- **Claims need evidence.** Researchers and reviewers point to a line, a source or a check result, and say what they could not confirm.
- **Small parts, no copies.** Each skill lives in one plugin. Other plugins depend on it instead of copying it.
- **Nothing hidden.** The catalog shows the hooks, servers, scripts and tool permissions that a plugin declares.
- **Predictable updates.** Each plugin has its own [semantic version](docs/releases.md). Users get a change only when that version goes up, and the [stable channel](#latest-or-stable) holds verified versions.

## Repository layout

```text
.claude-plugin/marketplace.json   The list of plugins that Claude Code reads
plugins/<name>/                   One directory per plugin
├── .claude-plugin/plugin.json    Name, version and dependencies
├── README.md                     What it does and how to use it
├── skills/  agents/  hooks/      Components, only those the plugin has
└── scripts/  evals/              Bundled scripts and eval cases, if any
channels/stable.json              Versions in the stable channel
evals/                            Eval cases that need several plugins together
docs/releases.md                  Versioning, releases, channels, rollbacks and history
docs/cost-baseline.md             What the plugins cost in tokens, eval results and the cost experiment
docs/specs/                       Specifications of the site and the SDD plugins
scripts/                          Marketplace checks, releases, the stable channel and smoke tests
tests/                            Tests of the scripts and hooks
site/                             The catalog site, built with Astro and React
.github/workflows/                Checks, version tags and site deployment
```

There is no separate index to maintain. After a merge to `main`, GitHub Actions rebuilds the catalog from the plugin files and publishes it.

## Contributing

Found a problem or missing a plugin? [Open an issue](https://github.com/yurii-kozlov/dev-digest-ai-marketplace/issues).

To add a plugin:

1. Copy `plugins/example` to `plugins/<plugin-name>` and edit its `plugin.json` and `README.md`.
2. Add it to `.claude-plugin/marketplace.json` and to the [plugin table](#plugins) above.
3. Run the checks, then open a pull request:

   ```bash
   python3 scripts/check_marketplace.py
   claude plugin validate . --strict
   ```

To change an existing plugin, also raise its version, or installed users won't get the change. The marketplace version goes up with it:

```bash
python3 scripts/release.py bump <plugin-name> patch -m "What changed"
python3 scripts/release.py bump marketplace patch -m "Release <plugin-name> 1.0.1"
```

[CONTRIBUTING.md](CONTRIBUTING.md) has all the rules, the tests to run, and how to work on the site.

## Security

Plugins can run code with your user privileges. Review a plugin's hooks, MCP servers and scripts before you install it. The "What this plugin can run" section on its catalog page is a good start, but it is generated from the plugin's files and is not a security review.

[SECURITY.md](SECURITY.md) says what each plugin can do on your machine and how to report a vulnerability.

## License

[MIT](LICENSE). Some skills come from other open source projects. Their notices are in the `THIRD_PARTY_NOTICES.md` of the plugin that includes them.
