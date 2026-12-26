# Releases

Each plugin has its own version and is released on its own. The marketplace itself has no version.

Versions follow [Semantic Versioning](https://semver.org): `MAJOR.MINOR.PATCH`, such as `1.4.2`. CI rejects any other form, including pre-releases such as `1.0.0-beta.1`.

## Which number to raise

| Part | Raise it when | Examples |
| :- | :- | :- |
| MAJOR | Existing users must change something, or the plugin can do noticeably more on their machine | Rename or remove a skill, agent or command; add a required setting; add a hook or MCP server that starts on its own |
| MINOR | You add something and existing use keeps working | New skill or agent; new optional setting |
| PATCH | You fix or refine existing behavior | Bug fix; clearer instructions in a skill |

- Reset the lower numbers when you raise a higher one: `1.4.2` → `1.5.0` → `2.0.0`.
- If a release has several changes, the biggest one decides.
- `0.x.y` means the plugin is still taking shape. Raise MINOR for breaking changes and PATCH for everything else.
- Release `1.0.0` when you are ready to keep the plugin's names and settings stable.

Renaming or removing a whole plugin also needs a `renames` entry. See [CONTRIBUTING.md](../CONTRIBUTING.md).

## Release a plugin

1. On your pull request branch, raise the version:

   ```bash
   python3 scripts/release.py bump <plugin-name> minor -m "Add the review skill"
   ```

   This updates `version` in `plugin.json` and adds a row to the [release history](#release-history). If the plugin has a `CHANGELOG.md`, it also adds an entry there. A new plugin's first version needs no bump, so add its row by hand.
2. Merge into `main`. This is the release: users get the new version the next time they update.
3. The `Tag releases` workflow then creates a tag such as `example--v0.1.0`. Plugins that depend on a version range of this plugin need these tags, and so do rollbacks.

If the workflow fails, re-run it from the **Actions** tab. To tag by hand instead, check out the release commit and run `claude plugin tag plugins/<plugin-name> --push`.

Never reuse a version or move a published tag.

## Roll back a release

A rollback is a new release with older files. Users who already updated get it as a normal update.

1. On a new branch from an up-to-date `main`, run:

   ```bash
   git fetch --tags
   python3 scripts/release.py rollback <plugin-name> 1.2.0 -m "The review skill fails on large diffs"
   ```

   If the current version is `1.3.0`, this restores the plugin's files from the tag `<plugin-name>--v1.2.0` and sets the version to `1.3.1`. Going back to a different major version raises MAJOR instead. Use `--level` to choose the number yourself.
2. Check that the plugin's entries in `marketplace.json` and the root `README.md` still match. The script doesn't change them.
   The plugin's `CHANGELOG.md` isn't rolled back: it keeps every entry and gets a new one.
3. Open a pull request and merge it. The new version is tagged like any other release.

The script needs a tag for the version you go back to. Both commands only edit files: they never commit, tag or push.

## Stable channel

[`channels/stable.json`](../channels/stable.json) lists one released version of each plugin. When it changes on `main`, the `Deploy site` workflow builds a separate marketplace, `dev-digest-ai-stable`, and publishes it next to the catalog site.

The channel is made of zip files, not git references. Claude Code resolves a dependency with a git source to the newest matching tag, even if the catalog pins a `ref` or `sha`. A zip has no tags to look up, so `^1.0.0` stays at the version in the file.

To move the channel to another version, forward or back:

1. Edit `channels/stable.json`. Each version needs a tag, and the versions must fit each other's dependency ranges. The build fails otherwise.
2. Run the smoke eval against exactly what the channel will ship. It makes a few model requests, so it doesn't run in CI:

   ```bash
   git fetch --tags
   bash scripts/smoke_eval.sh --runs 3
   ```

3. Only if it passes, open a pull request with the result in its description.

Users of the channel get the change the next time they update.

## Which kind of rollback

- **One user has a problem:** they [switch to the stable channel](../README.md#going-back-to-a-verified-version). Nothing is released.
- **The release is bad for everyone:** [roll it back](#roll-back-a-release) with a new version, and leave the stable channel as it is.
- **The stable version is bad:** move `channels/stable.json` to another version.

## Release history

Newest first. Start the summary of a breaking release with **Breaking:** and say what users need to do.

| Date | Plugin | Version | Changes |
| :- | :- | :- | :- |
| 2026-12-26 | `sdd-engineering` | `1.0.1` | `/sdd-engineering:run-plan` without arguments lists unfinished runs and the plans you can start |
| 2026-12-26 | `sdd-engineering` | `1.0.0` | First version, with four agents, the `run-plan`, `workflow-retro` and `spec-writing` skills, and a hook that limits what `spec-creator` can write. Depends on the other three plugins in `^1.0.0` |
| 2026-12-26 | `architecture-review` | `1.0.0` | First version, with the read-only `architecture-reviewer` agent. Depends on `engineering-paved-path` `^1.0.0` |
| 2026-12-26 | `research-tools` | `1.0.0` | First version, with the read-only `researcher` agent |
| 2026-12-26 | `engineering-paved-path` | `1.0.0` | First version, with 13 skills for React, Next.js, Fastify, Drizzle, PostgreSQL, Zod, TypeScript, architecture, testing, security and UX review |
| 2026-12-26 | `example` | `0.1.0` | First version, with the `/example:hello` skill |
