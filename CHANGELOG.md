# Changelog

All packages in this repository are released together with the same version and strictly follow
[Semantic Versioning](https://semver.org). Changelogs for earlier versions can be found in `packages/*/CHANGELOG.md`.

## v5.1.0 (unreleased)

### Features

  * Added `htmlUnescape` and `htmlAttrUnescape` functions to `@mojojs/util`.

### Bug Fixes

  * Fixed `@mojojs/dom` to decode all HTML character references, including hexadecimal, decimal and named references
    like `&#x27;`, `&#65;` and `&nbsp;`, like Mojo::DOM does. (#212)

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
