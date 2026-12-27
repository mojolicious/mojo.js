
# User-Agent

The [mojo.js](https://mojolicious.github.io/mojo.js/) toolkit contains a full featured HTTP and WebSocket user-agent.
And while its primary purpose is integration testing of web applications, it can also be used for many other things. For
browsers there is a smaller version based on `fetch`, with a very similar API, available as
[@mojojs/user-agent](https://www.npmjs.com/package/@mojojs/user-agent).

```js
import {UserAgent} from '@mojojs/core';

const ua = new UserAgent();
const res = await ua.get('https://mojolicious.org');
const content = await res.text();
```

The API is heavily inspired by the [Fetch Standard](https://fetch.spec.whatwg.org) and should feel familar if you've
used `fetch` before.

### User-Agent Options

The user-agent can be initialized with a few options, but none of them are required.

```js
const ua = new UserAgent({

  // Base URL to be used to resolve all relative request URLs with
  baseURL: 'http://127.0.0.1:3000',

  // Cookie jar to use, or `null` to disable cookies, defaults to a new cookie jar
  cookieJar: new CookieJar(),

  // Maximum number of redirects to follow, default to none
  maxRedirects: 5,

  // Name of user-agent to send with `User-Agent` header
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

  // URL of request target as a string or URL object, may be be relative to `ua.baseURL`
  url: new URL('https://mojolicious.org'),

  // Headers to include in request
  headers: {Accept: '*/*', Authorization: 'token 123456789abcdef'},

  // Object with key/value pairs to be sent with the query string
  query: {fieldA: 'first value', fieldB: 'second value'},

  // Request body as a string, `Buffer`, `Uint8Array` or `stream.Readable` object
  body: 'Some content to send with request',

  // Data structure to be sent in JSON format, or for WebSockets a `true` value to enable JSON mode
  json: {hello: ['world']},

  // Data structure to be sent in YAML format
  yaml: {hello: ['world']},

  // Object with key/value pairs to be sent in `application/x-www-form-urlencoded` format
  form: {fieldA: 'first value', fieldB: 'second value'},

  // Object with key/value pairs and a file upload, or `FormData` object, to be sent in `multipart/form-data` format
  formData: {fieldA: 'first value', fieldB: 'second value', fieldC: {content: 'Hello Mojo!', filename: 'test.txt'}},

  // Basic authentication
  auth: 'user:password',

  // Disable TLS certificate validation
  insecure: true,

  // Override the trusted CA certificates (defaults to CAs curated by Mozilla that ship with Node)
  ca: ['...', '...'],

  // Server name for the SNI (Server Name Indication) TLS extension
  servername: 'localhost',

  // Path to UNIX domain socket (UNIX only)
  socketPath: '/var/lib/run/myapp.sock',

  // An `AbortSignal` to abort the request
  signal: controller.signal,

  // Alternative `http.Agent` object to use, for keep-alive or SOCKS proxy support with `proxy-agent`
  agent: new http.Agent({keepAlive: true})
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
const contentType = res.get('Content-Type');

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

The reponse body can be received in various formats. Most of them will result once again in a new `Promise`, resolving
to different results however.

```js
// String
const text = await res.text();

// Buffer
const buffer = await res.buffer();

// Pipe content to `stream.Writable` object
await res.pipe(process.stdout);

// Parsed JSON
const data = await res.json();

// Parsed YAML
const data = await res.yaml();

// Parsed HTML via `@mojojs/dom`
const dom = await res.html();
const title = dom.at('title').text();

// Parsed XML via `@mojojs/dom`
const dom = await res.xml();

// Async iterator
const parts = [];
for await (const chunk of res) {
  parts.push(chunk);
}
const buffer = Buffer.concat(parts);
```

For HTML and XML parsing [@mojojs/dom](https://www.npmjs.com/package/@mojojs/dom) will be used. Making it very easy to
extract information from documents with just a CSS selector and almost no code at all.

### Cookies

Every user-agent has its own cookie jar for state keeping, but you can also share one between multiple user-agents.

```js
import {CookieJar, UserAgent} from '@mojojs/core';

const cookieJar = new CookieJar();
const ua1 = new UserAgent({cookieJar});
const ua2 = new UserAgent({cookieJar});
```

Cookies can be added with the value of a `Set-Cookie` header, and removed again at any time.

```js
await ua.cookieJar.storeCookies(new URL('https://mojolicious.org'), ['theme=dark; Path=/']);
await ua.cookieJar.clear();
```

Of course you can also just disable cookies completely.

```js
const ua = new UserAgent({cookieJar: null});
```

Or just for a single request, including redirects. Cookies are then neither sent from the cookie jar, nor stored in it.
Note that this feature is **EXPERIMENTAL** and might change without warning!

```js
const res = await ua.get('https://mojolicious.org', {withJar: false});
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

### WebSockets

For WebSocket handshakes there are also quite a few options available.

```js
const ws = await ua.websocket('wss://mojolicious.org', {

  // Headers to include in handshake
  headers: {Accept: '*/*', Authorization: 'token 123456789abcdef'},

  // Object with key/value pairs to be sent with the query string
  query: {fieldA: 'first value', fieldB: 'second value'},

  // Enable JSON mode (encoding and decoding all messages automatically)
  json: true,

  // Basic authentication
  auth: 'user:password',

  // WebSocket subprotocols
  protocols: ['foo', 'bar'],

  // Path to UNIX domain socket (UNIX only)
  socketPath: '/var/lib/run/myapp.sock'
});
```

The subprotocol selected by the server is available as `ws.protocol`, or `null` if there is none.

You can choose between multiple API styles.

```js
// Async iterator
const ws = await ua.websocket('/ws');
await ws.send('something');
for await (const message of ws) {
  console.log(message);
}

// Events
const ws = await ua.websocket('/ws');
await ws.send('something');
ws.on('message', message => {
  console.log(message);
});
```

With support for `ping` and `pong` frames, every `ping` is answered automatically.

```js
// Handshake with authentication headers
const ws = await ua.websocket('/ws', {headers: {Authorization: 'token 123456789abcdef'}});
ws.on('pong', data => {
  console.log(data.toString());
});
await ws.ping(Buffer.from('Hello Mojo!'));
```

Cookies from the cookie jar will of course also be available for the handshake, so you can rely on them for things like
authentication. And cookies from the handshake response will be stored in the cookie jar.

### Server-Sent Events

Server-Sent Events can be consumed with an async iterator. Note that this feature is EXPERIMENTAL and might change
without warning!

```js
const res = await ua.get('https://mojolicious.org/events');
for await (const event of res.sse()) {
  const {id, type, text} = event;
  console.log(`${type}: ${text}`);
}
```

Events always have `id`, `type` and `text` values, with `type` defaulting to `message` and `id` to `null`. Comments
will be skipped automatically.

### Hooks

Hooks can be used to extend the user-agent and run code for every HTTP request or WebSocket handshake.

```js
// Add a header to every HTTP request
ua.addHook('request', async (ua, config) => {
  config.headers['X-Bender'] = 'Bite my shiny metal ass!';
});

// Add a query parameter to every WebSocket handshake
ua.addHook('websocket', async (ua, config) => {
  config.url.searchParams.append('hello', 'mojo');
});
```

### Testing

For web application testing there is also a more specialised subclass available that adds various test methods using
[assert](https://nodejs.org/api/assert.html) to integrate seamlessly into most testing frameworks.

```js
import {TestUserAgent} from '@mojojs/core';

const ua = new TestUserAgent({baseURL: 'https://mojolicious.org'});
(await ua.getOk('/')).statusIs(200).headerLike('Content-Type', /html/).bodyLike(/Mojolicious/);
```

Failed assertions throw an `AssertionError`, so you can use the [Node.js test runner](https://nodejs.org/api/test.html),
or any other test framework, like [tap](https://www.npmjs.com/package/tap) and [Vitest](https://vitest.dev). To use a
different assertion library, override the `assert` method.

```js
import {TestUserAgent} from '@mojojs/core';
import test from 'node:test';

test('Mojolicious', async t => {
  const ua = new TestUserAgent({baseURL: 'https://mojolicious.org'});

  await t.test('Index', async () => {
    (await ua.getOk('/')).statusIs(200).bodyLike(/Mojolicious/);
  });
});
```

And to test [mojo.js](https://mojolicious.github.io/mojo.js/) web applications there is no need to mock anything. The
test user-agent can automatically start and manage a web server listening to a random port for you.

```js
import {app} from '../index.js';
import test from 'node:test';

test('Example application', async t => {
  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('Index', async () => {
    (await ua.getOk('/')).statusIs(200).bodyLike(/mojo.js/);
  });
});
```

There are test alternatives for all HTTP method shortcuts.

```js
await ua.deleteOk('/foo');
await ua.getOk('/foo', {headers: {Host: 'mojolicious.org'}});
await ua.headOk('/foo', {headers: {Accept: '*/*'}});
await ua.optionsOk('/foo', {auth: 'kraih:s3cret'});
await ua.patchOk('/foo', {formData: {role: 'admin'}});
await ua.postOk('/foo', {body: Buffer.from('Hello Mojo!')});
await ua.putOk('/foo', {json: {hello: 'world'}});
await ua.queryOk('/foo', {body: 'q=mojo'});

await ua.websocketOk('/ws', {protocols: ['test/1', 'test/2']});
```

All test methods return the user-agent object again to allow for easy method chaining and all state is stored inside the
user-agent object.

```js
// Status tests
(await ua.getOk('/foo'))
  .statusIs(200);

// Header tests
(await ua.getOk('/foo'))
  .typeIs('text/html')
  .typeLike(/html/)
  .headerIs('Content-Type', 'text/html')
  .headerLike('Content-Type', /html/)
  .headerExists('Content-Type')
  .headerExistsNot('X-Test');

// Body tests
(await ua.getOk('/foo'))
  .bodyIs('Hello World!')
  .bodyLike(/Hello/)
  .bodyUnlike(/Bye/);

// JSON tests
(await ua.getOk('/foo'))
  .jsonIs({hello: 'world'})
  .jsonIs('world', '/hello');

// YAML tests
(await ua.getOk('/foo'))
  .yamlIs({hello: 'world'})
  .yamlIs('world', '/hello');

// HTML tests
(await ua.getOk('/foo'))
  .elementExists('head > title')
  .elementExistsNot('body #error')
  .textLike('head > title', /Welcome/)
  .textUnlike('head > title', /Bye/);
```

Testing WebSockets is almost as easy, but all operations are async and have to return a `Promise`.

```js
await ua.websocketOk('/echo');
await ua.sendOk('hello');
assert.equal(await ua.messageOk(), 'echo: hello');
await ua.closeOk(4000);
await ua.closedOk(4000);
```

And for Server-Sent Events there are a few more test methods that can be used to check events as they arrive. Note
that these methods are EXPERIMENTAL and might change without warning!

```js
(await ua.getSSEOk('/events')).statusIs(200).typeIs('text/event-stream');
(await ua.sseOk()).sseIdIs('23').sseTypeIs('greeting').sseTextIs('Hello World!');
(await ua.sseOk()).sseTypeIsnt('greeting').sseTextLike(/Bye/).sseTextUnlike(/Hello/);

// Wait for the server to close the connection
await ua.sseFinishedOk();

// Or close the connection yourself
await ua.sseFinishOk();
```

We also support explicit resource management with `await using` for a little less boilerplate. Note that this requires
Node.js 24 (or newer), or a TypeScript build step that transpiles it, because type stripping does not.

```ts
import {app} from '../index.js';
import test from 'node:test';

test('Example application', async t => {
  await using ua = await app.newTestUserAgent();

  await t.test('Index', async () => {
    (await ua.getOk('/')).statusIs(200).bodyLike(/mojo.js/);
  });
});
```

And while the test user-agent is very efficient for testing backend services, for frontend testing we recommend
combining it with [playwright](https://www.npmjs.com/package/playwright).

For more information take a look at the [Testing](Testing.md) guide.

### Introspection

You can set the `MOJO_CLIENT_DEBUG` environment variable to get some advanced diagnostics information printed to
`stderr`.

```
$ MOJO_CLIENT_DEBUG=1 node myapp.js
-- Client >>> Server
GET / HTTP/1.1\x0d
Accept-Encoding: gzip\x0d
Host: 127.0.0.1:3000\x0d
Connection: close\x0d
\x0d
-- Client <<< Server
HTTP/1.1 200 OK\x0d
Content-Type: text/plain; charset=utf-8\x0d
Content-Length: 12\x0d
Date: Mon, 02 May 2022 23:32:34 GMT\x0d
Connection: close\x0d
\x0d
Hello World!
```

**Be aware:** The exact output format is likely to change over time as more protocols are supported.

## More

A lot more documentation and examples by many different authors can be found in the
[mojo.js wiki](https://github.com/mojolicious/mojo.js/wiki).

## Support

If you have any questions the documentation might not yet answer, don't hesitate to ask in the
[Forum](https://github.com/mojolicious/mojo.js/discussions), or on [IRC](https://web.libera.chat/#mojo).
