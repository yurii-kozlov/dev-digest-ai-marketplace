---
name: next-best-practices
description: "Next.js App Router rules for writing and reviewing code: how to find documentation that matches the installed version, and the mistakes models make most often (async params and cookies, server/client boundaries, caching and revalidation, middleware vs proxy, Server Actions, Route Handlers, errors and loading states). Use whenever you create, change or review files in a Next.js `app/` directory, `proxy.ts`/`middleware.ts` or `next.config.*`. Not for where code should live (see frontend-ui-architecture) or general React patterns (see react-best-practices)."
metadata:
  version: "1.0.0"
  updated: "2026-12-26"
---

# Next.js best practices (App Router)

Next.js changes between major versions, and what you remember may describe another one. So the
first rule is about sources, and the rest is a list of places where memory is usually wrong.

## 1. Read the docs that match the installed version

1. Find the version: `next` in the `package.json` of the app (in a monorepo, not the root one).
2. Find the matching docs:

| Installed version | Where to read |
|---|---|
| 16.2 or later | `node_modules/next/dist/docs/` (search `llms.txt` there when it exists, else the Markdown files) |
| Older | `.next-docs/` if the project has it, else [nextjs.org/docs](https://nextjs.org/docs) with its version switcher |

3. Read the page for the API you are about to use **before** you write the code. If the docs
   and this skill disagree, the docs win.
4. Follow the project's `AGENTS.md` or `CLAUDE.md`. Next.js may manage a block in it.

For an older version without local docs, you can suggest `npx @next/codemod@canary agents-md` to
the user. It downloads the docs and edits `AGENTS.md`, so don't run it unasked.

## 2. Request data is asynchronous

- `params`, `searchParams`, `cookies()`, `headers()` and `draftMode()` return promises: `await`
  them. Synchronous access was deprecated in 15 and removed in 16.
- In a Client Component, unwrap a promise prop with React's `use()`.
- Reading any of them makes that part of the page render per request. Read them as deep in the
  tree as you can, inside a `<Suspense>` boundary, so that the rest can stay static.

## 3. Server and client boundaries

- Components are Server Components by default. Add `'use client'` only for state, effects,
  event handlers or browser APIs, and as low in the tree as possible.
- Everything that a `'use client'` module imports becomes client code. To put server-rendered
  content inside a client component, pass it as `children`.
- Props that cross the boundary must be serializable: no functions (except Server Actions) and
  no class instances. Pass only the fields the client needs, never a whole database record.
- Client Components can't be `async`.
- Protect modules that read secrets or the database with `import 'server-only'`. Only variables
  prefixed `NEXT_PUBLIC_` reach the browser, and they are public.

## 4. Reading data

- Fetch in Server Components, straight from the data source. Don't call your own Route Handler
  from a Server Component: it adds a network hop to the same process.
- Start independent requests together (`Promise.all`), or give each its own `<Suspense>`.
- Don't fetch through a Server Action. Actions are for mutations and run one after another.

## 5. Caching

Caching depends on both the version and the configuration, so check two things first: the
installed version, and whether `cacheComponents` is on in `next.config`.

- With Cache Components, caching is opt-in through `'use cache'`, with `cacheLife` and `cacheTag`.
- Without it, the older model applies: `fetch` options and route segment settings.
- Never cache output that depends on the signed-in user under a key that other users share.
- In Next.js 16, `revalidateTag(tag, profile)` takes a second argument and serves stale content
  while it refreshes. When users must see their own change at once, use `updateTag(tag)` in the
  Server Action.

## 6. Mutations and endpoints

- A Server Action is a public endpoint. In **every** action, validate the input and check that
  the user may do this. A check in a page or layout doesn't protect it.
- Call `redirect()` and `notFound()` outside `try/catch`: they work by throwing.
- Use Route Handlers for webhooks, public APIs and proxies. A `route.ts` can't sit in the same
  segment as a `page.tsx`.
- `middleware.ts` is deprecated in 16 in favour of `proxy.ts`, which runs on Node.js only. Use
  either one for redirects and rewrites, not as the only authorization check.

## 7. Loading, errors and assets

- `error.tsx` must be a Client Component, and it doesn't catch errors from the `layout.tsx` of its
  own segment. `global-error.tsx` handles the root layout and renders its own `<html>` and `<body>`.
- Call `notFound()` for missing data, so the response gets the right UI and status.
- In 16, every parallel route slot needs a `default.js`, or the build fails.
- `useSearchParams` in a statically rendered page needs a `<Suspense>` boundary around it.
- Use `next/image` with known dimensions or `fill` plus `sizes`, `next/font` for fonts, and
  the `metadata` export instead of `<head>` tags. `metadata` works only in Server Components.
- Avoid hydration mismatches: no `Date.now()`, `Math.random()`, locale formatting or `window`
  checks during render.

## 8. Before you finish

- [ ] You read the version-matched page for each Next.js API you used.
- [ ] Request data is awaited, and `'use client'` is as low as it can be.
- [ ] Each Server Action and Route Handler validates input and checks access.
- [ ] Each cached value has a deliberate lifetime and a way to be refreshed.
- [ ] The project's typecheck and `next build` pass.
