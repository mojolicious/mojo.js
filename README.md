<p align="center">
  <a href="https://mojolicious.github.io/mojo.js/">
    <img src="https://github.com/mojolicious/mojo.js/blob/main/docs/images/logo.png?raw=true" style="margin: 0 auto;">
  </a>
</p>

[![](https://github.com/mojolicious/mojo.js/workflows/test/badge.svg)](https://github.com/mojolicious/mojo.js/actions)
[![Coverage Status](https://coveralls.io/repos/github/mojolicious/mojo.js/badge.svg?branch=main)](https://coveralls.io/github/mojolicious/mojo.js?branch=main)
[![npm](https://img.shields.io/npm/v/@mojojs/core.svg)](https://www.npmjs.com/package/@mojojs/core)

The [Mojolicious](https://mojolicious.org) real-time web framework for [Node.js](https://nodejs.org/). Written in
TypeScript. Meticulously designed for hypermedia-driven backend web services using all the latest JavaScript features.

If you want to stay up to date on the
[latest developments](https://github.com/mojolicious/mojo.js/blob/main/CHANGELOG.md) join us on
[IRC](https://web.libera.chat/#mojo).

## Features

* 3x faster than Express.js and 15x faster than Mojolicious.
* A **real-time web framework**, allowing you to easily grow single file prototypes into well-structured MVC web
  applications.
  * Powerful out of the box with RESTful routes, WebSockets, plugins, commands, logging, templates, content negotiation,
    session management, form and JSON validation, testing framework, static file server, cluster mode, CGI detection,
    first class Unicode support and much more for you to discover.
* A powerful **web development toolkit**, that you can use for all kinds of applications, independently of the web
  framework.
  * High performance HTTP and WebSocket client/server implementation with support for HTTPS/WSS, cookies, redirects,
    urlencoded/multi-part forms, file uploads, JSON/YAML, HTML/XML, mocking, API testing, HTTP/SOCKS proxies, UNIX
    domain sockets and gzip compression.
  * HTML/XML parser with CSS selector support.
* No frontend framework, mojo.js is for the **backend**.
* Written in [TypeScript](https://www.typescriptlang.org), with very clean `class` and `async`/`await` based APIs.
* Very few dependencies, hidden behind mojo.js APIs, to avoid supply chain attacks and allow for "Perl-grade" long term
  support and **backwards compatibility**.
* Fresh code based upon decades of experience developing [Mojolicious](https://mojolicious.org) and
  [Catalyst](http://catalyst.perl.org), free and open source.

## Installation

All you need is Node.js 22.19.0 (or newer).

```
$ npm install @mojojs/core
```

Maybe take a look at our high quality spin-off projects [@mojojs/dom](https://www.npmjs.com/package/@mojojs/dom),
[@mojojs/path](https://www.npmjs.com/package/@mojojs/path), [@mojojs/pg](https://www.npmjs.com/package/@mojojs/pg) and
[@mojojs/template](https://www.npmjs.com/package/@mojojs/template).

## Getting Started

  These four lines are a whole web application.

```js
import mojo from '@mojojs/core';

const app = mojo();

app.get('/', ctx => ctx.render({text: 'I ♥ Mojo!'}));

app.start();
```

  Use the built-in command system to start your web server.

```
$ node index.mjs server
[77264] Web application available at http://127.0.0.1:3000/
```

  Test it with any HTTP client you prefer.

```
$ curl http://127.0.0.1:3000/
I ♥ Mojo!
```

## Duct Tape for the Web

  Use all the latest Node.js and HTML features in convenient single file prototypes like this one, and grow them easily
  into well-structured **Model-View-Controller** web applications.

```js
import mojo from '@mojojs/core';

const app = mojo();

app.get('/', async ctx => {
  await ctx.render({inline: inlineTemplate});
});

app.websocket('/title', ctx => {
  ctx.plain(async ws => {
    for await (const url of ws) {
      const res   = await ctx.ua.get(url);
      const html  = await res.html();
      const title = html.at('title').text();
      await ws.send(title);
    }
  });
});

app.start();

const inlineTemplate = `
<script>
  const ws = new WebSocket('<%= ctx.urlFor('title') %>');
  ws.onmessage = event => { document.body.innerHTML += event.data };
  ws.onopen    = event => { ws.send('https://mojolicious.org') };
</script>
`;
```

## Want to know more?

Take a look at our excellent [documentation](https://mojolicious.github.io/mojo.js/)!

## Packages

This repository contains all packages that make up mojo.js, they are released together with the same version.

| Package | Description |
| ------- | ----------- |
| [@mojojs/core](packages/core) | The web framework |
| [@mojojs/user-agent](packages/user-agent) | HTTP user-agent for browsers |
| [@mojojs/dom](packages/dom) | HTML/XML DOM parser with CSS selectors |
| [@mojojs/template](packages/template) | Embedded JavaScript templates |
| [@mojojs/path](packages/path) | Container class for file system paths |
| [@mojojs/util](packages/util) | Utility functions shared by all packages |
| [@mojojs/create-full-app](packages/create-full-app) | `npm create @mojojs/full-app` |
| [@mojojs/create-lite-app](packages/create-lite-app) | `npm create @mojojs/lite-app` |
| [@mojojs/create-plugin](packages/create-plugin) | `npm create @mojojs/plugin` |

## Development

```
npm ci                       # install dependencies for all packages
npm test                     # build and test everything (or: npm test -w packages/dom, after npm run build)
npm run check                # type checks and package standard
npm run lint                 # eslint and prettier
npm run docs:dev             # preview the documentation
npm run check:package        # install the packed packages into an empty project and use them
```

To make a release, run `npm run bump -- X.Y.Z`, add a `CHANGELOG.md` entry, commit, then push the tag `vX.Y.Z`. GitHub
Actions will publish all packages to npm.
