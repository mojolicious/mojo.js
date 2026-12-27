<p align="center">
  <a href="https://mojolicious.github.io/mojo.js/">
    <img src="https://github.com/mojolicious/mojo.js/blob/main/docs/images/logo.png?raw=true" style="margin: 0 auto;">
  </a>
</p>

[![](https://github.com/mojolicious/mojo.js/workflows/test/badge.svg)](https://github.com/mojolicious/mojo.js/actions)
[![Coverage Status](https://coveralls.io/repos/github/mojolicious/mojo.js/badge.svg?branch=main)](https://coveralls.io/github/mojolicious/mojo.js?branch=main)
[![npm](https://img.shields.io/npm/v/@mojojs/user-agent.svg)](https://www.npmjs.com/package/@mojojs/user-agent)

A powerful user-agent for browsers, based on `fetch`. Written in TypeScript.

```js
import UserAgent from '@mojojs/user-agent';

const ua = new UserAgent();
const res = await ua.get('https://mojolicious.org');
const dom = await res.html();
const title = dom.at('title').text();
```

The API is heavily inspired by the [Fetch Standard](https://fetch.spec.whatwg.org) and should feel familiar if you've
used `fetch` before. It can also be used with Node.js, for example to share code with the server, but without a cookie
jar or TLS options. For a full featured Node.js version with WebSocket support, see the
[user-agent](https://mojolicious.github.io/mojo.js/User-Agent) that ships with
[@mojojs/core](https://www.npmjs.com/package/@mojojs/core).

### User-Agent Options

The user-agent can be initialized with a few options, but none of them are required.

```js
const ua = new UserAgent({

  // Base URL to be used to resolve all relative request URLs with
  baseURL: 'http://127.0.0.1:3000',

  // Name of user-agent to send with `User-Agent` header (ignored by some browsers)
  name: 'mojoUA/1.0'
});
```

### Request Config

Every request is represented by a config object that contains various properties to describe every part of the HTTP
request.

```js
const res = await ua.request({

  // HTTP method for request
  method: 'GET',

  // URL of request target as a string or URL object, may be relative to `ua.baseURL`
  url: new URL('https://mojolicious.org'),

  // Headers to include in request
  headers: {Accept: '*/*', Authorization: 'token 123456789abcdef'},

  // Object with key/value pairs to be sent with the query string
  query: {fieldA: 'first value', fieldB: 'second value'},

  // Request body as a string, `Uint8Array` or `Blob` object
  body: 'Some content to send with request',

  // Data structure to be send in JSON format
  json: {hello: ['world']},

  // Object with key/value pairs to be sent in `application/x-www-form-urlencoded` format
  form: {fieldA: 'first value', fieldB: 'second value'},

  // Object with key/value pairs or `FormData` object to be sent in `multipart/form-data` format
  formData: {fieldA: 'first value', fieldB: {content: 'second value', filename: 'foo.txt', type: 'text/plain'}},

  // Basic authentication (also taken from the URL, like `https://user:password@mojolicious.org`)
  auth: 'user:password',

  // An `AbortSignal` to abort the request
  signal: controller.signal
});
```

The `request` method returns a `Promise` that resolves with a response object, right after the response
status line and headers have been received. But before any data from the response body has been read, which can be
handled in a separate step later on.

### Request Shortcuts

Since every request includes at least `method` and `url` values, there are HTTP method specific shortcuts you can use
instead of `request`.

```js
const res = await ua.delete('https://mojolicious.org');
const res = await ua.get('https://mojolicious.org');
const res = await ua.head('https://mojolicious.org');
const res = await ua.options('https://mojolicious.org');
const res = await ua.patch('https://mojolicious.org');
const res = await ua.post('https://mojolicious.org');
const res = await ua.put('https://mojolicious.org');
const res = await ua.query('https://mojolicious.org');
```

All remaining config values can be passed with a second argument to any one of the shortcut methods.

```js
const res = await ua.post('/search', {form: {q: 'mojo'}});
```

### Response Headers

Status line information and response headers are available right away with the response object.

```js
// Status code and message
const statusCode = res.statusCode;
const statusMessage = res.statusMessage;

// Headers
const contentType = res.type;
const server = res.get('Server');

// 2xx
const isSuccess = res.isSuccess;

// 3xx
const isRedirect = res.isRedirect;

// 4xx
const isClientError = res.isClientError;

// 5xx
const isServerError = res.isServerError;

// 4xx or 5xx
const isError = res.isError;
```

### Response Body

The response body can be received in various formats. Most of them will result once again in a new `Promise`, resolving
to different results however.

```js
// ReadableStream
const stream = res.body;

// String
const text = await res.text();

// Uint8Array
const data = await res.data();

// Parsed JSON
const data = await res.json();

// Parsed HTML via `@mojojs/dom`
const dom = await res.html();
const title = dom.at('title').text();

// Parsed XML via `@mojojs/dom`
const dom = await res.xml();
```

For HTML and XML parsing [@mojojs/dom](https://www.npmjs.com/package/@mojojs/dom) will be used. Making it very easy to
extract information from documents with just a CSS selector and almost no code at all.

### Hooks

Hooks can be used to extend the user-agent and run code for every HTTP request.

```js
// Add a header to every HTTP request
ua.addHook('request', async (ua, config) => {
  config.headers['X-Bender'] = 'Bite my shiny metal ass!';
});

// Add a query parameter to every HTTP request
ua.addHook('request', async (ua, config) => {
  config.url.searchParams.append('hello', 'mojo');
});
```

### Timeouts

You can use an `AbortController` to make sure a request does not take longer than a certain amount of time. Once
aborted the promise returned by `ua.get()` will reject.

```js
const controller = new AbortController();
const signal = controller.signal;
setTimeout(() => controller.abort(), 3000);
const res = await ua.get('https://mojolicious.org', {signal});
```

### Compression

Responses with `gzip` or `deflate` content encoding will be decompressed transparently.

## Installation

All you need is Node.js 22.19.0 (or newer), and a bundler like esbuild, Vite or webpack.

```
$ npm install @mojojs/user-agent
```

## Support

If you have any questions the documentation might not yet answer, don't hesitate to ask in the
[Forum](https://github.com/mojolicious/mojo.js/discussions), on [Matrix](https://matrix.to/#/#mojo:matrix.org), or
[IRC](https://web.libera.chat/#mojo).
