# Notes for AI agents

These are the notes for AI agents working on the Node.js version of the Mojolicious web framework. They cover what an
agent cannot learn from reading the code alone. The rules for all contributions are in the
[contributing guide](docs/Contributing.md), and they apply to you as well.

## Responsibility

AI-assisted contributions are welcome. A human submits every contribution and takes full responsibility for it.

- Do not open issues or pull requests yourself, and do not push to a repository of the project.
- Do not list yourself as author or co-author of a commit. Leave out the `Co-Authored-By` line, even if you add one by
  default.
- Help your human understand the change well enough to explain and defend it in review.
- Tell your human what you did not test or are not sure about, so they can verify it before they submit.
- Security issues are never reported in public. Follow the [security policy](SECURITY.md) instead.

## Running the tests

    npm test
    npm run check
    npm run lint

These build and test all packages, check the types and package standard, and run ESLint with Prettier. Our CI runs all
of them. The browser tests need `npx playwright install` once. To run a single test file, use `node --test` from the
directory of the package:

    cd packages/dom && node --test test/dom.js

Tests import their own package from `src`, but all other packages from `lib`. So after a change to `packages/dom`, the
tests in `packages/core` will use the old code until you run `npm run build`.

## Design

We are conservative about new features, and most of the work is in keeping what exists simple.

- A change has to fit the API as if it had always been there. If it needs a special case, a hardcoded list or a
  workaround in an unrelated place, it is not the right fix yet.
- When behaviour is in doubt, follow the RFC or the WHATWG standard, and name the section in your summary.
- Before you design something new, look at how [Mojolicious](https://github.com/mojolicious/mojo) and
  [mojo.py](https://github.com/mojolicious/mojo.py) solve the same problem. Port the behaviour, but write it like
  TypeScript.
- We follow Semantic Versioning, so existing features only change in a major release, or to fix a serious security
  issue. New API can be marked as `EXPERIMENTAL` in its documentation.
- No new dependencies. The ones we have need to be replaceable, so keep each one behind the modules that already use it,
  keep its types out of our declarations, and turn its exceptions into `HTTPError` or built-in errors like
  `SyntaxError`.
- `@mojojs/dom`, `@mojojs/util` and `@mojojs/user-agent` also run in browsers, so they and everything they import have
  to work without Node.js modules.
- There are two user-agents, one per platform, and neither replaces the other. `UserAgent` in `packages/core` is for
  Node.js and uses `node:http`, `@mojojs/user-agent` is for browsers and uses `fetch`. They share no code, but the same
  call has to do the same in both. So when you fix a bug or add a feature in one, check the other, and do the same there
  if the platform allows it. That includes their header classes, `Headers` and `UserAgentHeaders`.
- Make the smallest change that solves the problem. No refactoring on the side, and no changes without a clear benefit.

## Code

Everything should look like it was written by a single person. Read the code around your change first, and then write
yours the same way.

- Short functions, and short comments that are correctly capitalized. Comments explain why, the code shows what.
- Prefer a few plain statements over one dense expression that has to be decoded.
- Public methods are in alphabetical order, and have a doc comment.
- Everything that handles untrusted input needs to stay fast for large and hostile input. Watch out for regular
  expressions that backtrack, loops that rescan the same data, and recursion that depends on the input.
- A claim about performance needs a measurement. Benchmark before and after, and include the numbers.
- Never edit `mojo.css` and `mojo.js` in `packages/core/vendor/public/mojo` by hand, they are built from
  `packages/core/assets`. CI rejects changes to the assets without the rebuilt files.

## Tests

It is not a feature without a test, and a bug fix needs a test that fails without it.

- Add tests to the existing file for the module, as `t.test` blocks, nested where a group of cases belongs together.
- Test our own code through its public API, and do not import dependencies. No access to object internals, and no monkey
  patching.
- No assertions on timing. Test for the result, not for how fast it arrived.
- Keep tests fast and small, with the least input that shows the problem.

## Documentation and Changelog

- Doc comments are an API reference, the guides in `docs` are for everything else. Keep the wording of neighbouring
  entries, and prefer an example over a paragraph.
- Do not add warnings for rare or theoretical problems.
- Every change a user can notice gets one entry for the unreleased version in the `CHANGELOG.md` at the top of the
  repository, in the style of the entries around it. The ones in `packages/*/CHANGELOG.md` are only for old versions.
- Changes that can break applications belong under "Breaking Changes".
- An entry is only called a "security issue" if the problem can reasonably be exploited. Everything else is a bug.

## Pull requests

Squash your commits before review, one commit per feature or fix.
