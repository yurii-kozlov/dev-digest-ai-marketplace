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
