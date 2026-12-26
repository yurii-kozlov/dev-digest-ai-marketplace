# Dev Digest AI Marketplace

A [Claude Code](https://code.claude.com/docs/en/plugins) plugin marketplace.

## Install

Add the marketplace, then install a plugin from it:

```bash
claude plugin marketplace add yurii-kozlov/dev-digest-ai-marketplace
claude plugin install example@dev-digest-ai
```

## Plugins

| Plugin | Description |
| :- | :- |
| [sdd-engineering](plugins/sdd-engineering/README.md) | Spec Driven Development workflow: turn an idea into a spec, a plan, reviewed and verified code, and a retrospective |
| [architecture-review](plugins/architecture-review/README.md) | Read-only reviewer agent that checks a change against your project's architectural boundaries and reports findings with evidence |
| [research-tools](plugins/research-tools/README.md) | Read-only researcher agent that answers a concrete question from your repository or the web, with evidence for every claim |
| [engineering-paved-path](plugins/engineering-paved-path/README.md) | Shared engineering skills for TypeScript apps: React, Next.js, Fastify, Drizzle, PostgreSQL, Zod, architecture, testing, security and UX review |
| [example](plugins/example/README.md) | Starter plugin with one greeting skill, used as a template for new plugins |

## Updates

Auto-update is off by default for third-party marketplaces. To turn it on, run `/plugin` in Claude Code, open **Marketplaces**, select `dev-digest-ai` and enable auto-update. To update by hand:

```bash
claude plugin marketplace update dev-digest-ai
claude plugin update example@dev-digest-ai
```

## Security

Plugins can run code with your user privileges. Review a plugin's hooks, MCP servers and scripts before you install it.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
