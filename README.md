# JumpBlocks (free) — source

Human-readable source for the free **JumpBlocks** WordPress plugin, published so the
built files in the wordpress.org release can be reviewed and rebuilt.

- `packages/jumpblocks` — the plugin (PHP, block sources in `src/`, compiled output in `build/`)
- `packages/controls` — shared editor controls the plugin bundles
- `packages/header-setup` — the Header Setup wizard the plugin bundles

## Build

Requires Node 20+.

```
npm ci
npm run build
```

The compiled plugin is written to `packages/jumpblocks/build/`.

This repository is a snapshot published with each release; development happens elsewhere.
Plugin site: https://jumpstarterlabs.com

## License

GPL-2.0-or-later. See `LICENSE`.
