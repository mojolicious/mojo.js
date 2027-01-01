# Changelog

All packages in this repository are released together with the same version and strictly follow
[Semantic Versioning](https://semver.org). Changelogs for earlier versions can be found in `packages/*/CHANGELOG.md`.

## v6.1.1 (unreleased)

### Bug Fixes

  * Fixed cluster mode, where the primary process and its workers kept running forever after they had been told to stop.
  * Fixed `route.suggestedMethod()` for nested routes, which could return a method that is not allowed by all of them, and
    made `ctx.tags.formFor()` generate forms that did not work.
  * Fixed `DOM.newTag()` and tag helpers to no longer ignore attributes with numbers and `SafeString` objects as values.
  * Fixed `dom.replaceContent()` losing content if it was the element itself or one of its ancestors.

## v6.1.0 (2026-12-27)

### Features

  * Added support for accepting WebSocket connections in the middle of an action, like in Perl Mojolicious, with
    `ctx.accept()`. Messages can be processed in a simple loop without a callback, and none are lost if they arrive before
    the application is ready for them.
  * Added `ws.protocol` with the negotiated WebSocket subprotocol.

## v6.0.0 (2026-12-27)

### Breaking Changes

  * Removed the `tap` option from the test user-agent. Failed assertions now always throw an `AssertionError`, which works
    with every test framework, including tap. Tests stop at the first failed assertion, values are always compared
    strictly by `jsonIs()` and `yamlIs()`, and assertions are no longer counted by the `plan()` method of tap. To upgrade,
    remove the option, and use `t.after(() => ua.stop())` instead of calling `ua.stop()` at the end of a test.
  * Removed the Node.js version of `@mojojs/user-agent`, the package is now only for browsers. To upgrade Node.js code,
    use `import {UserAgent} from '@mojojs/core'`. Redirects are not followed by default there, so set `maxRedirects: 20`
    for the old behavior. The `insecure` option is set per request, `keepAlive` is replaced by the `agent` request
    option, `ua.httpTransport.cookieJar` by the `cookieJar` option, and `res.data()` by `res.buffer()`. Code for
    browsers only has to change if it uses the `maxRedirects` option, which never had an effect there.
  * Fixed a security issue where placeholder values were not escaped, so user input like `../admin` could make
    `ctx.urlFor()` generate links to a different resource. To upgrade, pass all values unescaped, and use wildcard
    placeholders for values with slashes.
  * Fixed a security issue where paths with `.` and `..` segments reached the application, so access checks could be
    bypassed. Requests with such paths now get a `400` response.
  * Added `ctx.validation()`, so applications can no longer have their own helper with that name.
  * WebSocket subprotocols are no longer accepted automatically, the server used to agree to the first one requested by
    the client. To upgrade, negotiate them with `ctx.withProtocols()`, browsers close the connection otherwise.
    Applications can no longer have their own helper with that name.
  * All dependencies are now hidden behind mojo.js APIs, so they can be replaced without breaking applications. To
    upgrade, use `ua.cookieJar.clear()` instead of `ua.cookieJar.storage.removeAllCookies()`, and `new CookieJar()` from
    `@mojojs/core` for the `cookieJar` option, cookie jars from `tough-cookie` are no longer supported. Invalid YAML now
    causes a `SyntaxError` instead of a `YAMLException`, and values that cannot be serialized a `TypeError`. Options for
    `ctx.req.files()` and `ctx.req.form()` other than `limits` are now ignored.
  * Removed the `@types/ws` dependency from `@mojojs/core`, which also installed `@types/node`. To upgrade TypeScript
    projects that do not have it yet, run `npm install --save-dev @types/node`.

### Features

  * Applications and plugins generated with `create-full-app` and `create-plugin` now use the Node.js test runner, and
    no longer depend on tap.
  * The documentation has moved to <https://mojolicious.github.io/mojo.js/>, and now includes an API reference for all
    packages.
  * Added a testing guide to the documentation.
  * Added form validation with checks and filters, like in Perl Mojolicious, with `ctx.validation()`,
    `app.validator.addCheck()` and `app.validator.addFilter()`. Tag helpers add the class `field-with-error` to fields
    that failed validation, and their labels.
  * Added CSRF protection for forms and Ajax requests with `ctx.csrfToken()`, `ctx.tags.csrfField()` and the
    `csrfProtect()` validation method.
  * Added WebSocket subprotocol negotiation, like in Perl Mojolicious, with `ctx.withProtocols()`.
  * Added support for custom response headers, cookies and sessions to WebSocket handshakes. They used to be ignored.
  * Added EXPERIMENTAL support for Connect/Express style middleware with `app.middleware()`. (#66)
  * Added EXPERIMENTAL support for mounting Express applications and other Node.js request handlers with `mountPlugin`.
    (#66)
  * Added `ua.query()` and `res.type` to `@mojojs/user-agent`, as well as support for the `type` of uploads, and for
    `Uint8Array` and `Blob` request bodies.
  * Added support for `FormData` objects and `Uint8Array` request bodies to `ctx.ua`.
  * Added `CookieJar` to the exports of `@mojojs/core`, with a `clear()` method, to share cookies between user-agents.
  * Added documentation and types for the `truncated` property of uploaded files, which is set for files that exceeded
    the `fileSize` limit.

### Bug Fixes

  * Fixed listen locations with default ports, like `http://*:80` and `https://*:443`, to no longer use a random port.
    (#164)
  * Fixed listen locations without a port, like `http://127.0.0.1`, to no longer listen on all network interfaces.
  * Fixed the base path of mounted applications for requests without a trailing slash, for applications mounted in other
    mounted applications, and for custom base paths. `ctx.urlFor()` generated broken URLs in those cases.
  * Fixed a bug where exceptions could crash the server after a response has been started with the raw Node.js response
    object from `ctx.backend.res`.
  * Fixed failure messages of the test user-agent, which contained a stack trace with Node.js 26. Stack traces of failed
    assertions now start with the test.
  * Fixed `captureOutput` in `@mojojs/util` to no longer capture output from before it was called, like results of the
    Node.js test runner.
  * Fixed `ctx.req.pipe()` and `res.pipe()` to reject when writing to the stream failed. Failed uploads could be
    reported as successful.
  * Fixed WebSocket connections that were never closed after an exception in an action that had already called
    `ctx.plain()` or `ctx.json()`.
  * Fixed `ctx.ua` to store cookies from WebSocket handshakes.
  * Fixed the `cookieJar` option of the user-agent in `@mojojs/core`, which was ignored.
  * Fixed names of uploaded files and `multipart/form-data` parameters with non-ASCII characters, which were decoded as
    Latin-1 instead of UTF-8.
  * Fixed forms with an unsupported charset, which were parsed as `undefined` values. Such requests now get a `415`
    response.
  * Fixed a bug where the `agent`, `ca`, `servername`, `signal` and `socketPath` options of `ctx.ua` were ignored after
    `301`, `302` and `303` redirects. Proxies could be bypassed that way.
  * Fixed a bug where `307` and `308` redirects from HTTP to HTTPS failed with a custom `http.Agent`.
  * Fixed a bug where `Content-Type` and `Accept-Encoding` headers in lower case were replaced with the defaults of
    `ctx.ua`.
  * Fixed `@mojojs/user-agent` to no longer fail for response headers with names like `constructor`, to always send
    request methods in upper case, to use `auth` values set by `request` hooks, and to prefer `Authorization` headers
    over the `auth` option, like `ctx.ua`.
  * Fixed a bug in `@mojojs/user-agent` where `formData` requests with a `Content-Type` header were sent without a
    boundary.
  * Fixed a security issue where clients could crash the server by closing the connection during a WebSocket handshake.
  * Fixed a security issue in the static file server where paths that are not canonical, like `/static//admin/secret.txt`
    and `/staticadmin/secret.txt`, were served, so access checks could be bypassed.
  * Fixed a security issue where long paths could block the server for many seconds, if multiple placeholders in a route
    were followed by a last one with a type, or a relaxed or wildcard placeholder, like `/<a>-<b>-<c>-<d:num>`.
  * Fixed a security issue where the path was decoded twice, and the `SCRIPT_NAME` prefix could be removed twice, with
    CGI. Requests like `/%2561dmin` and `/app//app/admin` could be used to bypass access checks of the web server.
  * Fixed a security issue in `@mojojs/dom` where `strip`, `append`, `prepend` and `replace` could be extremely slow for
    elements with many children, or fragments with many nodes.
  * Fixed a security issue in `urlSplit` from `@mojojs/util` where a backslash did not end the host, so URLs like
    `http://example.com\@mojolicious.org` could pass host checks and still take browsers to a different site.
  * Fixed `ctx.urlFor()` to escape the base path of mounted applications.
  * Fixed requests with invalid percent-encoding in the path, like `/foo%ff`, being routed as `/`.
  * Fixed CGI responses without a body, like redirects, which were never sent.
  * Fixed `ctx.ua` to ignore invalid cookies, like those for another domain. They used to make the whole request fail.
  * Fixed a bug where unencrypted responses could replace secure cookies in the cookie jar of `ctx.ua`.
  * Fixed a bug in `@mojojs/dom` where the content of `<iframe>`, `<noembed>`, `<noframes>` and `<xmp>` elements was not
    parsed as text.
  * Fixed types of the tag helpers. `ctx.tags.style()` and `ctx.tag()` were missing, `ctx.tags.styleTag()` and
    `ctx.tags.tag()` do not exist, and `ctx.tags.labelFor()` had an extra `ctx` argument.
  * Fixed a memory leak in `ctx.schema()`, where inline schemas without an `$id` were compiled again for every call, and
    never removed from memory.
  * Fixed `ctx.respondTo()` to no longer send a second response, which failed and logged an error for every request with
    a matching representation.
  * Fixed `Logger.jsonFormatter` to end every message with a line break. All messages used to be logged on one line.
  * Fixed `ctx.tags.labelFor()` to no longer add a `type="hidden"` attribute to `<label>` tags.
  * Fixed the type of the async iterator for `ctx.req` and `res`, so they can be used with `for await` in TypeScript.
  * Fixed security issues where WebSocket peers could use large amounts of memory, or block the event loop for many
    seconds, by requiring at least version 8.23.4 of `ws`.
  * Fixed a security issue where cookies with prefixes like `__HOST-` and `__secure-` were not checked by the cookie jar
    of `ctx.ua`, by requiring at least version 6.1.1 of `tough-cookie`.

## v5.1.0 (2026-12-25)

### Features

  * Added `htmlUnescape` and `htmlAttrUnescape` functions to `@mojojs/util`.
  * Improved routing and rendering performance by keeping recently used entries in the cache, so popular routes are not
    removed from the cache by many distinct paths, like `/user/:id` with many ids.
  * Added EXPERIMENTAL support for the `withJar` option to `ctx.ua`, to perform requests without the cookie jar.
  * Redesigned the built-in development pages, with a dark mode, a filter for routes, and information about the
    application and request headers. The assets are now bundled with Vite.
  * Added a warning that is logged once when a session is stored with the insecure default secret.
  * Mounted applications now use the mode of the application they are mounted in.
  * Routes are now considered final once the application has started handling requests.

### Bug Fixes

  * Fixed `@mojojs/dom` to decode all HTML character references, including hexadecimal, decimal and named references
    like `&#x27;`, `&#65;` and `&nbsp;`, like Mojo::DOM does. (#212)
  * Fixed a security issue in `@mojojs/dom` where deeply nested markup could make the HTML/XML parser block the event
    loop for a very long time. Elements are now limited to 512 levels of nesting, deeper ones are added as siblings,
    like in browsers.
  * Fixed a bug in `@mojojs/dom` where many unclosed comments, CDATA sections, processing instructions or RCDATA
    elements could make parsing extremely slow.
  * Fixed a security issue where multipart requests with many tiny parts could use large amounts of memory. The number
    of parts is now limited to 1000 by default, requests with more parts result in a `413` response.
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
  * Fixed a bug where `_method` values containing `:` could change the routes cached for other paths.
  * Fixed unknown route conditions failing with an unhelpful `TypeError`, they now fail with a clear error message.
  * Fixed a security issue where the value of one encrypted cookie could be used for another one. Encrypted cookies are
    now bound to their name. Note that this invalidates all existing sessions, so users will have to log in again.
  * Fixed a security issue where the proxy helpers stored cookies from the backend in the shared cookie jar, and sent
    them with the requests of other users.
  * Fixed a security issue where clients closing the connection before a proxied response had started could crash the
    server.
  * Fixed a security issue where request targets like `//example.com/foo` were routed as `/foo`.
  * Fixed a security issue where `urlFor` could generate links to other hosts for paths starting with `//`. They are now
    prefixed with `/.`.
  * Fixed a security issue where exception messages could make the development exception page show the content of
    arbitrary files.
  * Fixed a security issue where line breaks were allowed in header values set with `set` and `append`, as well as `;`
    in the name, domain and path of cookies.
  * Fixed a security issue where paths could take cubic time to match routes with multiple placeholders in the same path
    segment, like `/<a>-<b>-<c>`.
  * Fixed a security issue where `Accept`, `Accept-Encoding`, `If-None-Match` and `X-Forwarded-For` headers with a lot
    of whitespace could take quadratic time to parse.
  * Fixed a security issue where unencoded control characters could be used to forge log output.
  * Fixed a security issue where older versions of Node.js could silently ignore headers like `X-Forwarded-For` in
    requests with very many headers.
  * Fixed a security issue in `@mojojs/util` where header values with unclosed quotes could take exponential time to
    parse with `headerParams`.
  * Fixed a security issue in `@mojojs/dom` where many incomplete tags, or tags with a lot of whitespace, could make
    parsing extremely slow.
  * Fixed a security issue in `@mojojs/dom` where many selectors with combinators, `:has()`, `:is()` or `:not()` could
    make selection extremely slow for large documents.
  * Fixed `application/x-www-form-urlencoded` forms with too many parameters using large amounts of memory. The number
    of parameters is now limited to 1000 by default, requests with more parameters result in a `413` response. This
    also applies to custom `fields` and `parts` limits, everything after the limit used to be ignored.
  * Fixed `HEAD` requests downloading the whole response body for proxied requests and static files.
  * Fixed a bug in the Server-Sent Events parser where events without data and comments were not handled correctly, and
    more than one leading space was removed. Line breaks in event types and ids are now an error.
  * Fixed a bug where request cookies were also separated by `,`.
  * Fixed a bug where replacing a value in a full cache removed another entry.
  * Fixed a bug in `@mojojs/dom` where `strip`, `replaceContent` and the parser lost every second child of an element,
    or of a `<template>`.
  * Fixed a bug in `@mojojs/dom` where the content of `<template>` elements was missing from XML documents.
  * Fixed a bug in `@mojojs/dom` where `:has()` and `:not()` with combinators could match the wrong elements.
  * Fixed a bug in `@mojojs/dom` where `<!DOCTYPE>`, CDATA sections and processing instructions were not parsed like in
    browsers for HTML documents, and internal DOCTYPE subsets were not supported for XML documents.
  * Fixed a bug in `@mojojs/dom` where tags in SVG and MathML could close HTML elements outside of them, and `<rp>` and
    `<rt>` elements were not closed correctly.
  * Fixed a bug in `@mojojs/dom` where `text({recursive: true})` failed for elements with very many children.
  * Fixed a bug where the development exception page could crash the server if the request body had already been
    consumed.
  * Fixed unescaped WebSocket messages in the chat example, the documentation and generated applications.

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
