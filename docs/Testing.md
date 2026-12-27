# Testing

This guide is an introduction to testing web applications with the test user-agent of
[mojo.js](https://mojolicious.github.io/mojo.js/). It can be used to test any web application, but has shortcuts
designed to make testing [mojo.js](https://mojolicious.github.io/mojo.js/) applications easy and pain-free.

A test file for a simple web application might look like this.

```js
import {app} from '../index.js';
import assert from 'node:assert/strict';
import test from 'node:test';

test('Celestial', async t => {
  // Start the application with a test user-agent
  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('Post a JSON document', async () => {
    (await ua.postOk('/notifications', {json: {event: 'full moon'}}))
      .statusIs(201)
      .jsonIs('notification created', '/message');
  });

  await t.test('Perform GET requests and look at the responses', async () => {
    (await ua.getOk('/sunrise')).statusIs(200).bodyLike(/ am$/);
    (await ua.getOk('/sunset')).statusIs(200).bodyLike(/ pm$/);
  });

  await t.test('Post a URL-encoded form', async () => {
    (await ua.postOk('/insurance', {form: {name: 'Jimmy', amount: '€3.000.000'}}))
      .statusIs(200)
      .textLike('div#thanks', /thank you/);

    // Use "node:assert" to check the response
    assert.equal(ua.res.statusMessage, 'OK');
  });
});
```

In the rest of this guide we'll explore these concepts and others related to the test user-agent.

## Concepts

Essentials every [mojo.js](https://mojolicious.github.io/mojo.js/) developer should know.

### Test User-Agent at a Glance

The [node:assert](https://nodejs.org/api/assert.html) module that ships with Node.js includes several primitive
assertions, such as `equal`, `deepEqual` and `match`. The test user-agent supplies additional assertions organized
around HTTP requests and responses, as well as WebSocket connections.

All methods that perform a request are async, and resolve with the test user-agent itself. The assertions for the
response are not async, and return the test user-agent as well. So rather than grouping related assertions like this:

```js
await ua.getOk('/frogs');
ua.statusIs(200);
ua.bodyLike(/bullfrog/);
ua.bodyLike(/hypnotoad/);
```

Method chaining allows us to connect assertions that belong together. Just remember the parentheses around the request,
because it has to be awaited first.

```js
(await ua.getOk('/frogs'))
  .statusIs(200)
  .bodyLike(/bullfrog/)
  .bodyLike(/hypnotoad/);
```

Failed assertions throw an `AssertionError`, so a test stops at the first one that fails. That also means you can use
any test framework you like. We will stick with the [Node.js test runner](https://nodejs.org/api/test.html) for this
guide, because it requires no additional dependencies.

Occasionally it makes sense to break up a test to perform more complex assertions on a response. The response is
available as `ua.res`, and its body, which has already been received, as a `Buffer` with `ua.body`.

```js
(await ua.putOk('/bees', {json: {type: 'worker', name: 'Karl'}}))
  .statusIs(202)
  .jsonHas('/id');

// Pull out the id from the response
const {id} = JSON.parse(ua.body.toString());

// Make a new request with data from the previous response
(await ua.getOk(`/bees/${id}`))
  .statusIs(200)
  .jsonIs('Karl', '/name');
```

The test user-agent is stateful. As long as we haven't started a new request by invoking another one of the `*Ok`
methods, the previous response remains available.

```js
// First request
(await ua.getOk('/frogs', {query: {q: 'bullfrog'}, headers: {Accept: 'application/json'}}))
  .statusIs(200)
  .jsonIs('Rana catesbeiana', '/0/species');

// Still first request
ua.typeLike(/json/);

// Second request
(await ua.getOk('/frogs', {query: {q: 'banjo'}, headers: {Accept: 'text/html'}}))
  .statusIs(200)
  .bodyLike(/interioris/);

// Still second request
ua.typeLike(/html/);
```

Cookies are remembered between requests too, which allows us to test applications that depend on sessions.

### The Test User-Agent Object

With a `baseURL`, the test user-agent can test any running web application, no matter what it was written in.

```js
import {TestUserAgent} from '@mojojs/core';

const ua = new TestUserAgent({baseURL: 'https://mojolicious.org'});
(await ua.getOk('/')).statusIs(200).bodyLike(/Mojolicious/);
```

`TestUserAgent` is a subclass of `UserAgent`, so you can also make requests without triggering any assertions.

```js
const res = await ua.get('/frogs', {query: {q: 'hypnotoad'}});
const dom = await res.html();
for (const link of dom.find('a.result')) {
  console.log(link.text());
}
```

See the [User-Agent](User-Agent.md) guide for all available options and response methods.

### Testing mojo.js Applications

To test a [mojo.js](https://mojolicious.github.io/mojo.js/) application, export `app` from your application script, and
import it in your test file. The `app.start()` call does nothing when the script is imported.

```js
import {app} from '../index.js';
import test from 'node:test';

test('Frogs', async t => {
  // Listens on a random port
  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  // Relative URLs are sent to the application
  (await ua.getOk('/frogs')).statusIs(200);
});
```

The `app.newTestUserAgent()` method starts a real web server with your application, listening on a random unused port.
So your tests will never conflict with running applications, including the application you're testing. Remember to stop
the server with `ua.stop()` once the tests have completed, or the test process will not exit.

The options for `app.newTestUserAgent()` are the same as for every other
[user-agent](User-Agent.md#user-agent-options).

#### An Example

Let's generate a [mojo.js](https://mojolicious.github.io/mojo.js/) application. We will get a working application, and
a `test` directory with a working test file.

```
$ mkdir myapp && cd myapp
$ npm create @mojojs/full-app
$ npm install
```

The generated test file `test/example.js` looks like this.

```js
import {app} from '../index.js';
import test from 'node:test';

app.log.level = 'debug';

test('Example application', async t => {
  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('Index', async () => {
    (await ua.getOk('/')).statusIs(200).bodyLike(/mojo.js/);
  });
});
```

Let's run the tests.

```
$ npm test
...
▶ Example application
  ✔ Index (9.301708ms)
✔ Example application (13.553375ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
...
```

#### Testing with Configuration Data

We can alter the behavior of our application through configuration values. Let's modify our application and add a
"feature flag", so a new feature is only available when the `enableWeather` configuration value is set.

```js
app.get('/weather', async ctx => {
  if (ctx.config.enableWeather !== true) return ctx.notFound();
  await ctx.render({text: "It's hot! 🔥"});
});
```

To test this new feature, we don't even need to change a configuration file, we can simply modify `app.config`.

```js
await t.test('Weather', async () => {
  (await ua.getOk('/weather')).statusIs(404);

  app.config.enableWeather = true;
  (await ua.getOk('/weather')).statusIs(200).bodyLike(/🔥/);
});
```

The [Node.js test runner](https://nodejs.org/api/test.html) runs every test file in a separate process, so this change
will not affect your other test files. Feature flags like this allow us to do soft rollouts of features, targeting a
small audience for a period of time. Once the feature has been proven, we can remove the condition and make it a full
release.

Values that are already needed while your application is being loaded can be set with a
[mode specific config file](Cookbook.md#adding-a-configuration-file) instead. The generated application would load
`config.test.yml` in addition to `config.yml` for the mode `test`.

```
$ NODE_ENV=test npm test
```

#### Testing Helpers

Let's say we add a helper to our application to generate an HTTP Basic authentication header.

```js
app.addHelper('basicAuth', (ctx, user, password) => {
  const credentials = Buffer.from(`${user}:${password}`).toString('base64');
  return {Authorization: `Basic ${credentials}`};
});
```

Helpers are called on a context object, and with `app.newMockContext()` we can get one without making a request.

```js
const ctx = app.newMockContext();
assert.deepEqual(ctx.basicAuth('bif', "Bif's Passwerdd"), {Authorization: 'Basic YmlmOkJpZidzIFBhc3N3ZXJkZA=='});
```

Everything else that belongs to the application, such as `app.models`, can be tested through the application object as
well.

## Assertions

This section describes the basic assertions for HTTP requests, response status, headers and content. WebSockets are
covered in [Testing WebSockets](#testing-websockets), and a list with examples for all of them can be found in the
[User-Agent](User-Agent.md#testing) guide.

### HTTP Requests

There is a method for every common HTTP request method, including `getOk`, `postOk`, `putOk` and `deleteOk`. To post a
URL-encoded form to the `/calls` endpoint of an application, we simply use the `form` option.

```js
await ua.postOk('/calls', {form: {to: '+43.55.555.5555'}});
```

Which will create a request like this.

```
POST /calls HTTP/1.1
Content-Type: application/x-www-form-urlencoded
Content-Length: 20

to=%2B43.55.555.5555
```

The methods accept the same options as their `UserAgent` counterparts. This allows us to set headers and build query
strings for authentic test situations.

```js
await ua.getOk('/internal/personnel', {
  headers: {Authorization: 'Token secret-password'},
  query: {q: 'Professor Plum'}
});
```

Which will create a request like this.

```
GET /internal/personnel?q=Professor+Plum HTTP/1.1
Authorization: Token secret-password
```

These methods only fail if there was a problem with the connection. They tell us little about how well the application
handled the request, it might have returned any content type, body, or status code, and we wouldn't know it. For that we
need the assertions in the following sections.

### Response Status

Testing the status code is as simple as adding the `statusIs` assertion.

```js
(await ua.postOk('/doorbell', {form: {action: 'ring once'}})).statusIs(200);
```

For more elaborate tests, you can access the response directly.

```js
await ua.postOk('/doorbell', {form: {action: 'ring twice'}});
assert.ok(ua.res.isRedirect);
assert.equal(ua.res.statusMessage, 'Moved Permanently');
```

### Response Headers

The `Content-Type` header is commonly tested and has its own assertion.

```js
(await ua.getOk('/map-of-the-world.pdf')).typeIs('application/pdf');
```

This is equivalent to the more verbose:

```js
(await ua.getOk('/map-of-the-world.pdf')).headerIs('Content-Type', 'application/pdf');
```

We can test multiple headers of a single response using method chaining.

```js
(await ua.getOk('/map-of-the-world.pdf'))
  .typeIs('application/pdf')
  .headerExists('Content-Length')
  .headerExistsNot('Content-Encoding')
  .headerIsnt('Cache-Control', 'no-store')
  .headerLike('Content-Disposition', /world\.pdf/);
```

### Response Content

The `body*` assertions look at the body of the response as plain text.

```js
(await ua.getOk('/scary-things/spiders.json')).bodyIs('{"arachnid":"brown recluse"}');
```

Although this is a JSON document, `bodyIs` treats it as if it were a text document. This may be useful for situations
where we're looking for a particular string, and are not concerned with the structure of the document. We can do the
same thing with an HTML document.

```js
(await ua.getOk('/scary-things/spiders.html')).bodyLike(/<title>All The Spiders<\/title>/);
```

But there are also more specialized assertions that know about the structure of JSON, YAML, HTML and XML documents.

#### JSON

Values in JSON documents can be selected with a [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901).

```js
(await ua.getOk('/animals/friendly.json')).jsonHas('/beings/jeremiah/age');
```

This assertion tells us that the document contains a value at the location `/beings/jeremiah/age`. We can also check
the value itself, or the whole document if we leave out the JSON Pointer.

```js
(await ua.getOk('/animals/friendly.json'))
  .jsonIs(42, '/beings/jeremiah/age')
  .jsonIs({age: 42, species: 'bullfrog'}, '/beings/jeremiah')
  .jsonIs({beings: {jeremiah: {age: 42, species: 'bullfrog'}}});
```

For YAML documents there are `yamlHas` and `yamlIs`, which work exactly the same.

#### HTML and XML

Elements in HTML and XML documents can be selected with CSS selectors, without resorting to typically verbose and
inflexible DOM traversal methods.

```js
(await ua.getOk('/scary-things/spiders.html'))
  .elementExists('ul#spiders > li')
  .elementExistsNot('.error')
  .textLike('head > title', /Spiders/)
  .textUnlike('ul#spiders > li', /bullfrog/);
```

The text assertions always use the first matching element. All supported selectors are listed in the documentation of
[@mojojs/dom](https://www.npmjs.com/package/@mojojs/dom).

## Advanced Topics

This section describes some complex (but common) testing situations.

### Redirects

Redirects are not followed by default, so they can be tested like any other response. Let's say we have a web service
that redirects `/1` to `/2`, `/2` to `/3`, `/3` to `/4`, and `/4` to `/5`, which returns the data we wanted. Every
request here is for `/1`, but we vary the number of redirects the user-agent should follow.

```js
(await ua.getOk('/1')).statusIs(302).headerLike('Location', /\/2$/);

ua.maxRedirects = 1;
(await ua.getOk('/1')).statusIs(302).headerLike('Location', /\/3$/);

ua.maxRedirects = 2;
(await ua.getOk('/1')).statusIs(302).headerLike('Location', /\/4$/);

ua.maxRedirects = 4;
(await ua.getOk('/1')).statusIs(200).jsonIs('this is five', '/message');
```

The value stays set until we change it again. If you want to follow redirects in all your tests, it can also be passed
to `app.newTestUserAgent()`.

```js
const ua = await app.newTestUserAgent({maxRedirects: 4});
```

Note that `ctx.redirectTo()` generates absolute URLs, and the port changes with every test run. That's why these
examples use `headerLike` and not `headerIs`.

### Cookies and Sessions

The test user-agent saves and sends cookies automatically, just like common web browsers. So we can test applications
that keep session state in cookies.

```js
await t.test('Session', async () => {
  // No session cookie
  (await ua.getOk('/')).statusIs(401).bodyIs('Please log in');

  // Application sets a session cookie
  (await ua.postOk('/login', {form: {password: 'let me in'}}))
    .statusIs(200)
    .headerExists('Set-Cookie')
    .bodyIs('You are logged in');

  // Sends the cookie from the previous response
  (await ua.getOk('/')).statusIs(200).bodyLike(/You logged in at \d+/);

  // Clear the cookies
  await ua.cookieJar.storage.removeAllCookies();

  // No session cookie again
  (await ua.getOk('/')).statusIs(401).bodyIs('Please log in');
});
```

To test multiple users at the same time, just create more than one test user-agent, each has its own cookies.

### Forms with CSRF Protection

The CSRF token is stored in the session, so all you have to do is to extract it from the form first.

```js
import DOM from '@mojojs/dom';

await t.test('Transfer', async () => {
  (await ua.getOk('/')).statusIs(200).elementExists('input[name=csrf_token]');
  const token = new DOM(ua.body.toString()).at('input[name=csrf_token]').attr.value;

  (await ua.postOk('/transfer', {form: {csrf_token: token}})).statusIs(200).bodyIs('Money transferred.');
  (await ua.postOk('/transfer')).statusIs(403).bodyIs('Bad CSRF token!');
});
```

### Custom Requests

Let's say we have an application that requires a secret token for every request. We could pass the header to each method
individually, but with a [hook](User-Agent.md#hooks) we only have to do it once.

```js
ua.addHook('request', async (ua, config) => {
  config.headers.Authorization = "Token don't-tell-anybody";
});

(await ua.getOk('/doorbell')).statusIs(200).jsonIs('ding dong', '/status');
```

The hook runs before every request, and can change everything about it.

### Testing WebSockets

While the message flow on WebSocket connections can be rather dynamic, it more often than not is quite predictable,
which allows them to be tested one message at a time.

```js
await t.test('Echo', async () => {
  await ua.websocketOk('/echo');
  await ua.sendOk('Hello Mojo!');
  assert.equal(await ua.messageOk(), 'echo: Hello Mojo!');
  await ua.closeOk(1000);
});

await t.test('JSON echo', async () => {
  await ua.websocketOk('/echo.json', {json: true});
  await ua.sendOk({test: [1, 2, 3]});
  assert.deepEqual(await ua.messageOk(), {test: [1, 2, 3]});
  await ua.closeOk(1000);
});
```

To illustrate, let's walk through these tests. In the first test, we use `websocketOk` to ensure that we can connect to
the WebSocket route at `/echo`. Next we use `sendOk` to send the message `Hello Mojo!`. Then `messageOk` waits for the
next message from the server, and returns it, so we can compare it with an assertion from
[node:assert](https://nodejs.org/api/assert.html). And finally we close the connection with `closeOk`. If you expect the
server to close the connection, use `closedOk` instead, which waits for that to happen and checks the status code.

The second test is like the first, but with the `json` option all messages are automatically encoded and decoded.

Unlike the assertions for HTTP responses, none of these methods can be chained. There are also experimental assertions
for Server-Sent Events, which you can find in the [User-Agent](User-Agent.md#testing) guide.

### Extending the Test User-Agent

If you see that you're writing the same assertions over and over again, you may benefit from adding your own to a
subclass of `TestUserAgent`. Let's say we want to test the path of the `Location` header after a redirect.

```js
import {TestUserAgent} from '@mojojs/core';

export class MyTestUserAgent extends TestUserAgent {
  locationIs(path) {
    const {pathname} = new URL(this.res.get('Location') ?? '', this.baseURL);
    this.assert('strictEqual', [pathname, path], `Location: ${path}`, this.locationIs);
    return this;
  }
}
```

The `assert` method calls the function with the given name from [node:assert](https://nodejs.org/api/assert.html), with
the arguments and description we pass along. The last argument is the method itself, it gets removed from the stack
trace, so failures point to your test. And by returning `this` we allow for method chaining.

Now we just have to start our application with the new class.

```js
const ua = await new MyTestUserAgent().start(app);
t.after(() => ua.stop());

(await ua.postOk('/redirect/mojo', {json: {message: 'Mojo, here I come!'}}))
  .statusIs(302)
  .locationIs('/mojo');
```

## More

A lot more documentation and examples by many different authors can be found in the
[mojo.js wiki](https://github.com/mojolicious/mojo.js/wiki).

## Support

If you have any questions the documentation might not yet answer, don't hesitate to ask in the
[Forum](https://github.com/mojolicious/mojo.js/discussions), or on [IRC](https://web.libera.chat/#mojo).
