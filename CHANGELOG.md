# Changelog

All packages in this repository are released together with the same version and strictly follow
[Semantic Versioning](https://semver.org). Changelogs for earlier versions can be found in `packages/*/CHANGELOG.md`.

## v5.1.0 (unreleased)

### Features

  * Added `htmlUnescape` and `htmlAttrUnescape` functions to `@mojojs/util`.
  * Improved routing and rendering performance by keeping recently used entries in the cache, so popular routes are not
    removed from the cache by many distinct paths, like `/user/:id` with many ids.

### Bug Fixes

  * Fixed `@mojojs/dom` to decode all HTML character references, including hexadecimal, decimal and named references
    like `&#x27;`, `&#65;` and `&nbsp;`, like Mojo::DOM does. (#212)
  * Fixed a security issue in `@mojojs/dom` where deeply nested markup could make the HTML/XML parser block the event
    loop for a very long time. Elements are now limited to 512 levels of nesting, deeper ones are added as siblings,
    like in browsers.
  * Fixed a bug in `@mojojs/dom` where many unclosed comments, CDATA sections, processing instructions or RCDATA
    elements could make parsing extremely slow.
  * Fixed a security issue where multipart requests with many tiny parts could use large amounts of memory. The number
    of parts is now limited to 1000 by default.
  * Fixed a bug in `@mojojs/dom` where selectors like `p + p`, `p ~ p` and `:nth-child()` could make selection
    extremely slow for elements with thousands of siblings.
  * Fixed a bug in `@mojojs/dom` where CSS selectors could be slow on documents with many elements, because collecting
    all elements took quadratic time.
  * Fixed a bug in the static file server where `If-Modified-Since` was not ignored when `If-None-Match` was present.
    This now also applies to `isFresh` calls without an ETag.
  * Fixed a bug in the static file server where invalid `Range` headers like `bytes=-` were not ignored. Responses with
    status 416 now include a `Content-Range` header.
  * Fixed a bug where the `Basic` authentication scheme was case-sensitive and matched anywhere in the `Authorization`
    header.
  * Fixed a bug where `q=0` values in `Accept` and `Accept-Encoding` headers were treated as acceptable.
  * Fixed a bug where responses that already had a `Content-Encoding` header were compressed a second time.
  * Fixed a bug where routes added, removed or renamed after the first lookup were not found by `urlFor`.
  * Fixed a bug where `_method` values containing `:` could change the routes cached for other paths.
  * Fixed unknown route conditions failing with an unhelpful `TypeError`, they now fail with a clear error message.

## v5.0.0 (2026-12-05)

### Breaking Changes

  * All mojo.js packages are now developed in a single repository and released together with the same version.
    `@mojojs/core`, `@mojojs/util`, `@mojojs/path`, `@mojojs/dom`, `@mojojs/template`, `@mojojs/user-agent`,
    `@mojojs/create-full-app`, `@mojojs/create-lite-app` and `@mojojs/create-plugin` all jump to version 5.0.0.
  * Removed support for Node.js versions older than 22.19.

### Features

  * `@mojojs/create-full-app`, `@mojojs/create-lite-app` and `@mojojs/create-plugin` are now written in TypeScript and
    use the current version of `@mojojs/core`.
  * TypeScript applications generated with `create-full-app --ts` and plugins generated with `create-plugin --ts` now
    use TypeScript 7.
  * All packages are now published from GitHub Actions with npm provenance.
