# uuidgen.dev

[![Better Uptime Badge](https://betteruptime.com/status-badges/v1/monitor/hrau.svg)](https://betteruptime.com/?utm_source=status_badge)

A single [Hono](https://hono.dev) Worker (`index.ts`) on [Cloudflare Workers](https://workers.cloudflare.com/)
that generates UUID v4, UUID v7, and ULIDs.

```sh
curl https://uuidgen.dev/api/v4
curl https://uuidgen.dev/api/v7?n=5
curl https://uuidgen.dev/api/ulid?n=10
```

- `just dev` – run locally
- `just deploy` – deploy
