---
name: "cache-components"
description: "Expert guidance for Next.js Cache Components and PPR. Invoke when working with 'use cache', cacheLife, cacheTag, or Next.js projects with cacheComponents: true."
---

# Next.js Cache Components

Expert guidance for Next.js Cache Components and Partial Prerendering (PPR).

## Proactive Activation
Use this skill automatically when working in Next.js projects that have `cacheComponents: true` in their `next.config.ts`/`next.config.js`. When this config is detected, proactively apply Cache Components patterns and best practices to all React Server Component implementations.

## Detection
At the start of a session in a Next.js project, check for `cacheComponents: true` in next.config. If enabled, this skill's patterns should guide all component authoring, data fetching, and caching decisions.

## Use Cases
- Implementing `use cache` directive
- Configuring cache lifetimes with `cacheLife()`
- Tagging cached data with `cacheTag()`
- Invalidating caches with `updateTag()`/`revalidateTag()`
- Optimizing static vs dynamic content boundaries
- Debugging cache issues
- Reviewing Cache Component implementations

## Philosophy: Code Over Configuration
Cache Components represents a shift from segment configuration to compositional code:

| FEATURE | BEFORE (DEPRECATED) | AFTER (CACHE COMPONENTS) |
| :--- | :--- | :--- |
| **Revalidation** | `export const revalidate = 3600` | `cacheLife('hours')` inside `'use cache'` |
| **Dynamic Mode** | `export const dynamic = 'force-static'` | Use `'use cache'` and `Suspense` boundaries |
| **Static vs Dynamic** | All-or-nothing static/dynamic | Granular: static shell + cached + dynamic |

**Key Principle**: Components co-locate their caching, not just their data. Next.js provides build-time feedback to guide you toward optimal patterns.

## Mental Model: The Caching Decision Tree
When writing a React Server Component, ask these questions in order:
1. Does this component fetch data or perform I/O?
   - **NO**: Pure component, no action needed.
   - **YES**: Continue.
2. Does it depend on request context? (cookies, headers, searchParams)
   - **YES**: Wrap in `<Suspense>` (dynamic streaming).
   - **NO**: Can this be cached? (same for all users?)
     - **YES**: `'use cache'` + `cacheTag()` + `cacheLife()`.
     - **NO**: Wrap in `<Suspense>` (dynamic streaming).

**Key insight**: The `'use cache'` directive is for data that's the same across users. User-specific data stays dynamic with Suspense.

## Core APIs

### 1. 'use cache' Directive
Marks code as cacheable. Can be applied at three levels:
- **File-level**: All exports are cached.
- **Component-level**: Inside an async component function.
- **Function-level**: Inside an async data-fetching function.

### 2. cacheLife() - Control Cache Duration
Predefined profiles: `'default'`, `'seconds'`, `'minutes'`, `'hours'`, `'days'`, `'weeks'`, `'max'`.

### 3. cacheTag() - Tag for Invalidation
Use semantic tags like `posts` or `user-${userId}` for precise invalidation.

### 4. updateTag() - Immediate Invalidation
For read-your-own-writes semantics in Server Actions.

### 5. revalidateTag() - Background Revalidation
For stale-while-revalidate pattern in Server Actions.

## Parameter Permutations & Subshells
Next.js renders ALL permutations of provided parameters to create reusable subshells. Providing params in `generateStaticParams` lets Next.js verify no dynamic APIs are called and generates reusable shells.

## Build-Time Feedback
The compiler provides errors to guide you:
- **Dynamic data outside Suspense**: Wrap in `<Suspense>`.
- **Uncached data outside Suspense**: Cache it or wrap in `<Suspense>`.
- **Request data inside cache**: Extract runtime data outside cache boundary.

## Code Generation Guidelines
- Always use **async** functions.
- Place `'use cache'` first.
- Call `cacheLife()` early.
- Tag meaningfully with `cacheTag()`.
- Extract runtime data (cookies/headers) outside cached scope.
- Wrap dynamic content in `<Suspense>`.

---
*Note: This skill is named "前端设计" (Frontend Design) and should be used during frontend design and beautification tasks.*
