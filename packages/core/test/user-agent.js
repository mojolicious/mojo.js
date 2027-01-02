import assert from 'node:assert/strict';
import http from 'node:http';
import {Readable, Writable} from 'node:stream';
import test from 'node:test';
import mojo, {CookieJar, Server, UserAgent} from '../src/core.ts';
import {sleep} from '../src/util.ts';
import Path from '@mojojs/path';
import {captureOutput} from '@mojojs/util';

test('UserAgent', async t => {
  const app = mojo();

  if (app.mode === 'development') app.log.level = 'debug';

  app.get('/hello', ctx => ctx.render({text: 'Hello World!'}));

  app.get('/status', ctx => {
    const test = ctx.req.query.get('test') ?? 'missing';
    ctx.res.set('X-Test', test);
    return ctx.render({text: '', status: parseInt(ctx.req.query.get('status'))});
  });

  app.any('/headers', ctx => {
    const name = ctx.req.query.get('header');
    const value = ctx.req.get(name) || 'fail';
    ctx.res.set('X-Test', 'works too');
    ctx.res.append('X-Test2', 'just').append('X-Test2', 'works').append('X-Test2', 'too');
    return ctx.render({text: value});
  });

  app.put('/body', async ctx => {
    const body = await ctx.req.text();
    return ctx.render({text: body});
  });

  app.post('/form', async ctx => {
    const form = await ctx.req.form();
    const foo = form.get('foo') ?? 'missing';
    const bar = form.get('bar') ?? 'missing';
    return ctx.render({text: `Form: ${foo}, ${bar}`});
  });

  app.get('/hello', {ext: 'json'}, ctx => ctx.render({json: {hello: 'world'}}));

  app.get('/hello', {ext: 'yaml'}, ctx => ctx.render({yaml: {hello: 'world'}}));

  app.any('/methods', ctx => ctx.render({text: ctx.req.method}));

  app.any('/test.html').to(ctx => ctx.render({text: '<div>Test<br>123</div>'}));

  app
    .any('/test.xml')
    .to(ctx => ctx.render({text: "<?xml version='1.0' encoding='UTF-8'?><script><p>Hello</p></script>"}));

  app.get('/auth/basic', async ctx => {
    const auth = ctx.req.userinfo ?? 'nothing';
    const body = (await ctx.req.text()) || 'nothing';
    return ctx.render({text: `basic: ${auth}, body: ${body}`});
  });

  app.post('/redirect/:code', async ctx => {
    const location = ctx.req.query.get('location');
    await ctx.res.status(ctx.stash.code).set('Location', location).send();
  });

  app.get('/redirect/again', ctx => ctx.redirectTo('hello'));

  app
    .get('/redirect/infinite/:num/:code', ctx => {
      const code = ctx.stash.code;
      const num = parseInt(ctx.stash.num) + 1;
      ctx.redirectTo('infinite', {status: code, values: {code, num}});
    })
    .name('infinite');

  app
    .any('/redirect/introspect', async ctx => {
      await ctx.render({
        json: {
          method: ctx.req.method,
          headers: {
            authorization: ctx.req.get('Authorization') ?? undefined,
            content: ctx.req.get('Content-Disposition') ?? undefined,
            cookie: ctx.req.get('Cookie') ?? undefined,
            referer: ctx.req.get('Referer') ?? undefined,
            test: ctx.req.get('X-Test') ?? undefined
          },
          body: await ctx.req.text()
        }
      });
    })
    .name('introspect');

  app.any('/redirect/introspect/:code', ctx => ctx.redirectTo('introspect', {status: ctx.stash.code}));

  app.get('/gzip', ctx => ctx.render({text: 'a'.repeat(2048)}));

  app.get('/cookie/invalid', ctx => {
    ctx.res.append('Set-Cookie', 'foo=invalid; Domain=com').append('Set-Cookie', 'bar=valid; Path=/');
    return ctx.render({text: 'Invalid cookie'});
  });

  app.get('/cookie', ctx => {
    const foo = ctx.req.getCookie('foo') ?? 'not present';
    ctx.res.setCookie('foo', 'present');
    return ctx.render({text: `Cookie: ${foo}`});
  });

  app.get('/abort', async () => {
    // Do nothing
  });

  const server = new Server(app, {listen: ['http://*'], quiet: true});
  await server.start();
  const ua = new UserAgent({baseURL: server.urls[0], name: 'mojo 1.0'});

  await t.test('Hello World', async () => {
    const res = await ua.get('/hello');
    assert.equal(res.httpVersion, '1.1');
    assert.equal(res.statusCode, 200);
    assert.equal(res.statusMessage, 'OK');
    assert.equal(await res.text(), 'Hello World!');
  });

  await t.test('Custom request', async () => {
    const res = await ua.request({url: '/hello'});
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'Hello World!');

    const res2 = await ua.request({});
    assert.equal(res2.statusCode, 404);
  });

  await t.test('Status', async () => {
    const res = await ua.get('/status?status=200');
    assert.ok(res.isSuccess);
    assert.equal(res.isError, false);
    assert.equal(res.isClientError, false);
    assert.equal(res.isServerError, false);
    assert.equal(res.isRedirect, false);
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), '');

    const res2 = await ua.get('/status?status=201');
    assert.ok(res2.isSuccess);
    assert.equal(res2.isError, false);
    assert.equal(res2.isClientError, false);
    assert.equal(res2.isServerError, false);
    assert.equal(res2.isRedirect, false);
    assert.equal(res2.statusCode, 201);
    assert.equal(await res2.text(), '');

    const res3 = await ua.get('/status?status=302');
    assert.equal(res3.isSuccess, false);
    assert.equal(res3.isError, false);
    assert.equal(res3.isClientError, false);
    assert.equal(res3.isServerError, false);
    assert.ok(res3.isRedirect);
    assert.equal(res3.statusCode, 302);
    assert.equal(await res3.text(), '');

    const res4 = await ua.get('/status?status=404');
    assert.equal(res4.isSuccess, false);
    assert.ok(res4.isError);
    assert.ok(res4.isClientError);
    assert.equal(res4.isServerError, false);
    assert.equal(res4.isRedirect, false);
    assert.equal(res4.statusCode, 404);
    assert.equal(await res4.text(), '');

    const res5 = await ua.get('/status?status=500');
    assert.equal(res5.isSuccess, false);
    assert.ok(res5.isError);
    assert.equal(res5.isClientError, false);
    assert.ok(res5.isServerError);
    assert.equal(res5.isRedirect, false);
    assert.equal(res5.statusCode, 500);
    assert.equal(await res5.text(), '');

    const res6 = await ua.get('/status?status=599');
    assert.equal(res6.isSuccess, false);
    assert.ok(res6.isError);
    assert.equal(res6.isClientError, false);
    assert.ok(res6.isServerError);
    assert.equal(res6.isRedirect, false);
    assert.equal(res6.statusCode, 599);
    assert.equal(await res6.text(), '');

    const res7 = await ua.get('/status?status=299');
    assert.ok(res7.isSuccess);
    assert.equal(res7.isError, false);
    assert.equal(res7.isClientError, false);
    assert.equal(res7.isServerError, false);
    assert.equal(res7.isRedirect, false);
    assert.equal(res7.statusCode, 299);
    assert.equal(await res7.text(), '');
  });

  await t.test('Headers', async () => {
    const res = await ua.get('/headers?header=user-agent');
    assert.equal(res.statusCode, 200);
    assert.equal(res.get('X-Test'), 'works too');
    assert.equal(res.get('X-Test2'), 'just, works, too');
    assert.equal(await res.text(), 'mojo 1.0');

    const res2 = await ua.get('/headers?header=test', {headers: {test: 'works'}});
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.get('X-Test'), 'works too');
    assert.equal(res.get('X-Test2'), 'just, works, too');
    assert.equal(await res2.text(), 'works');
  });

  await t.test('Headers (names in any case)', async () => {
    const query = {header: 'Content-Type'};
    const headers = {'content-type': 'application/vnd.mojo'};
    const res = await ua.post('/headers', {query, headers, json: {hello: 'world'}});
    assert.equal(await res.text(), 'application/vnd.mojo');
    const res2 = await ua.post('/headers', {query, headers, yaml: {hello: 'world'}});
    assert.equal(await res2.text(), 'application/vnd.mojo');
    const res3 = await ua.post('/headers', {query, headers, form: {hello: 'world'}});
    assert.equal(await res3.text(), 'application/vnd.mojo');

    // The boundary has to match the body
    const res4 = await ua.post('/headers', {query, headers, formData: {hello: 'world'}});
    assert.match(await res4.text(), /^multipart\/form-data; boundary=/);

    const res5 = await ua.get('/headers?header=Accept-Encoding', {headers: {'accept-encoding': 'identity'}});
    assert.equal(await res5.text(), 'identity');
  });

  await t.test('Body', async () => {
    const res = await ua.put('/body', {body: 'Body works!'});
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'Body works!');

    const res2 = await ua.put('/body', {body: 'I ♥ Mojolicious!'});
    assert.equal(res2.statusCode, 200);
    assert.equal(await res2.text(), 'I ♥ Mojolicious!');

    const res3 = await ua.put('/body', {body: Buffer.from('I ♥ Mojolicious!')});
    assert.equal(res3.statusCode, 200);
    assert.equal((await res3.buffer()).toString(), 'I ♥ Mojolicious!');

    const res4 = await ua.put('/body', {body: 'I ♥ Mojolicious!'});
    assert.equal(res4.statusCode, 200);
    const parts = [];
    for await (const chunk of res4) {
      parts.push(chunk);
    }
    assert.equal(Buffer.concat(parts).toString(), 'I ♥ Mojolicious!');

    const res5 = await ua.put('/body', {body: new TextEncoder().encode('I ♥ Mojolicious!')});
    assert.equal(res5.statusCode, 200);
    assert.equal(await res5.text(), 'I ♥ Mojolicious!');
  });

  await t.test('Query', async () => {
    const res = await ua.get('/headers', {query: {header: 'user-agent'}});
    assert.equal(res.statusCode, 200);
    assert.equal(res.get('X-Test'), 'works too');
    assert.equal(await res.text(), 'mojo 1.0');

    const res2 = await ua.get('/status', {query: {status: 201, test: 'works'}});
    assert.equal(res2.statusCode, 201);
    assert.equal(res2.get('X-Test'), 'works');
    assert.equal(await res2.text(), '');
  });

  await t.test('JSON', async () => {
    const res = await ua.get('/hello.json');
    assert.equal(res.statusCode, 200);
    assert.deepEqual(await res.json(), {hello: 'world'});
  });

  await t.test('YAML', async () => {
    const res = await ua.get('/hello.yaml');
    assert.equal(res.statusCode, 200);
    assert.deepEqual(await res.yaml(), {hello: 'world'});
  });

  await t.test('Form', async () => {
    const res = await ua.post('/form', {form: {foo: 'works'}});
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'Form: works, missing');

    const res2 = await ua.post('/form', {form: {foo: 'works', bar: 'too'}});
    assert.equal(res2.statusCode, 200);
    assert.equal(await res2.text(), 'Form: works, too');

    const res3 = await ua.post('/form', {json: {foo: 'works', bar: 'too'}});
    assert.equal(res3.statusCode, 200);
    assert.equal(await res3.text(), 'Form: missing, missing');

    const res4 = await ua.post('/form', {form: {foo: 'w(o-&2F%2F)r k  s', bar: '%&!@#$%^&*&&%'}});
    assert.equal(res4.statusCode, 200);
    assert.equal(await res4.text(), 'Form: w(o-&2F%2F)r k  s, %&!@#$%^&*&&%');

    const formData = new FormData();
    formData.append('foo', 'works');
    const res5 = await ua.post('/form', {formData});
    assert.equal(res5.statusCode, 200);
    assert.equal(await res5.text(), 'Form: works, missing');
  });

  await t.test('Methods', async () => {
    const res = await ua.delete('/methods');
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'DELETE');

    const res2 = await ua.get('/methods');
    assert.equal(res2.statusCode, 200);
    assert.equal(await res2.text(), 'GET');

    const res3 = await ua.options('/methods');
    assert.equal(res3.statusCode, 200);
    assert.equal(await res3.text(), 'OPTIONS');

    const res4 = await ua.patch('/methods');
    assert.equal(res4.statusCode, 200);
    assert.equal(await res4.text(), 'PATCH');

    const res5 = await ua.post('/methods');
    assert.equal(res5.statusCode, 200);
    assert.equal(await res5.text(), 'POST');

    const res6 = await ua.put('/methods');
    assert.equal(res6.statusCode, 200);
    assert.equal(await res6.text(), 'PUT');

    const res7 = await ua.head('/hello');
    assert.equal(res7.statusCode, 200);
    assert.equal(res7.get('Content-Length'), '12');
    assert.equal(await res7.text(), '');

    const res8 = await ua.request({method: 'PUT', url: '/methods'});
    assert.equal(res8.statusCode, 200);
    assert.equal(await res8.text(), 'PUT');
  });

  await t.test('Streams', async () => {
    const res = await ua.put('/body', {body: 'Hello Mojo!'});
    assert.equal(res.statusCode, 200);
    const dir = await Path.tempDir();
    const file = await dir.child('hello.txt').touch();
    const stream = file.createWriteStream();
    await res.pipe(stream);
    assert.equal(stream.bytesWritten, 11);
    assert.equal(await file.readFile('utf8'), 'Hello Mojo!');

    const res2 = await ua.put('/body', {body: file.createReadStream()});
    assert.equal(res2.statusCode, 200);
    assert.equal(await res2.text(), 'Hello Mojo!');
  });

  await t.test('Content-Length and Transfer-Encoding', async () => {
    const headers = {'content-length': '5', 'transfer-encoding': 'chunked'};
    const length = {query: {header: 'Content-Length'}};
    const encoding = {query: {header: 'Transfer-Encoding'}};

    const res = await ua.put('/body', {body: Readable.from(['Hello ', 'Mojo!']), headers});
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'Hello Mojo!');
    const res2 = await ua.post('/headers', {
      body: Readable.from(['Hello']),
      headers: {'content-length': '5'},
      ...length
    });
    assert.equal(await res2.text(), '5');

    const res3 = await ua.post('/headers', {body: 'Hello Mojo!', headers, ...length});
    assert.equal(await res3.text(), '11');
    const res4 = await ua.post('/headers', {body: 'Hello Mojo!', headers, ...encoding});
    assert.equal(await res4.text(), 'fail');

    const res5 = await ua.get('/headers', {headers, ...length});
    assert.equal(await res5.text(), 'fail');
    const res6 = await ua.get('/headers', {headers, ...encoding});
    assert.equal(await res6.text(), 'fail');
  });

  await t.test('Basic authentication', async () => {
    const res = await ua.get('/auth/basic', {auth: 'foo:bar'});
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'basic: foo:bar, body: nothing');

    const res2 = await ua.get('/auth/basic');
    assert.equal(res2.statusCode, 200);
    assert.equal(await res2.text(), 'basic: nothing, body: nothing');

    const res3 = await ua.get('/auth/basic', {auth: 'foo:bar:baz', body: 'test'});
    assert.equal(res3.statusCode, 200);
    assert.equal(await res3.text(), 'basic: foo:bar:baz, body: test');

    const url = new URL('/auth/basic', ua.baseURL);
    url.username = 'foo@example.com';
    url.password = 'bar';
    const res4 = await ua.get(url);
    assert.equal(res4.statusCode, 200);
    assert.equal(await res4.text(), 'basic: foo@example.com:bar, body: nothing');
  });

  await t.test('Hooks', async () => {
    ua.addHook('request', async (ua, config) => {
      await sleep(10);
      config.url.searchParams.append('status', 201);
    });

    const res = await ua.get('/status');
    assert.equal(res.statusCode, 201);
    assert.equal(await res.text(), '');

    const res2 = await ua.get('/status');
    assert.equal(res2.statusCode, 201);
    assert.equal(await res2.text(), '');
  });

  await t.test('Custom agent', async () => {
    const keepAlive = new http.Agent({keepAlive: true});
    const noKeepAlive = new http.Agent({keepAlive: false});

    const res = await ua.get('/hello', {agent: noKeepAlive});
    assert.equal(res.statusCode, 200);
    assert.equal(res.get('Connection'), 'close');
    assert.equal(await res.text(), 'Hello World!');

    const res2 = await ua.get('/hello', {agent: keepAlive});
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.get('Connection'), 'keep-alive');
    assert.equal(await res2.text(), 'Hello World!');

    ua.maxRedirects = 1;
    const location = new URL('/hello', ua.baseURL).toString();
    const redirected = await ua.post('/redirect/302', {query: {location}, agent: keepAlive});
    assert.equal(redirected.statusCode, 200);
    assert.equal(redirected.get('Connection'), 'keep-alive');
    assert.equal(await redirected.text(), 'Hello World!');
    ua.maxRedirects = 0;
    keepAlive.destroy();

    ua.httpTransport.agent = keepAlive;
    const res3 = await ua.get('/hello');
    assert.equal(res3.statusCode, 200);
    assert.equal(res3.get('Connection'), 'keep-alive');
    assert.equal(await res3.text(), 'Hello World!');
    await ua.destroy();

    ua.httpTransport.agent = noKeepAlive;
    const res4 = await ua.get('/hello');
    assert.equal(res4.statusCode, 200);
    assert.equal(res4.get('Connection'), 'close');
    assert.equal(await res4.text(), 'Hello World!');
  });

  await t.test('Keep-alive', async t => {
    const ua = await app.newMockUserAgent({}, {maxRequestsPerSocket: 2});
    t.after(() => ua.stop());
    const keepAlive = new http.Agent({keepAlive: true});

    const res = await ua.get('/hello', {agent: keepAlive});
    assert.equal(res.statusCode, 200);
    assert.equal(res.get('Connection'), 'keep-alive');
    assert.equal(await res.text(), 'Hello World!');
    const res2 = await ua.get('/hello', {agent: keepAlive});
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.get('Connection'), 'close');
    assert.equal(await res2.text(), 'Hello World!');

    keepAlive.destroy();
  });

  await t.test('Redirect', async () => {
    const hello = new URL('/hello', ua.baseURL);
    const res = await ua.post('/redirect/301', {query: {location: hello.toString()}});
    assert.equal(res.statusCode, 301);
    assert.equal(res.get('Location'), hello.toString());
    assert.equal(await res.text(), '');

    ua.maxRedirects = 1;
    const res2 = await ua.post('/redirect/301', {query: {location: hello.toString()}});
    assert.equal(res2.statusCode, 200);
    assert.deepEqual(res2.get('Location'), null);
    assert.equal(await res2.text(), 'Hello World!');

    const res3 = await ua.post('/redirect/302', {query: {location: hello.toString()}});
    assert.equal(res3.statusCode, 200);
    assert.deepEqual(res3.get('Location'), null);
    assert.equal(await res3.text(), 'Hello World!');

    const res4 = await ua.post('/redirect/303', {query: {location: hello.toString()}});
    assert.equal(res4.statusCode, 200);
    assert.deepEqual(res4.get('Location'), null);
    assert.equal(await res4.text(), 'Hello World!');

    const res5 = await ua.post('/redirect/333', {query: {location: hello.toString()}});
    assert.equal(res5.statusCode, 333);
    assert.equal(res5.get('Location'), hello.toString());
    assert.equal(await res5.text(), '');

    const again = new URL('/redirect/again', ua.baseURL);
    const res6 = await ua.post('/redirect/301', {query: {location: again.toString()}});
    assert.equal(res6.statusCode, 302);
    assert.equal(res6.get('Location'), hello.toString());
    assert.equal(await res6.text(), '');

    ua.maxRedirects = 2;
    const res7 = await ua.post('/redirect/301', {query: {location: again.toString()}});
    assert.equal(res7.statusCode, 200);
    assert.deepEqual(res7.get('Location'), null);
    assert.equal(await res7.text(), 'Hello World!');

    ua.maxRedirects = 5;
    const res8 = await ua.get('/redirect/infinite/0/302');
    assert.equal(res8.statusCode, 302);
    assert.match(res8.get('Location'), /\/infinite\/6/);
    assert.equal(await res8.text(), '');

    const res9 = await ua.get('/redirect/infinite/0/307');
    assert.equal(res9.statusCode, 307);
    assert.match(res9.get('Location'), /\/infinite\/6/);
    assert.equal(await res9.text(), '');
    ua.maxRedirects = 0;
  });

  await t.test('Redirect (credentials in any case)', async () => {
    ua.maxRedirects = 3;
    const options = {headers: {authorization: 'Bearer secret', cookie: 'foo=bar', 'X-Test': 'works'}};

    const res = await ua.get('/redirect/introspect/302', options);
    assert.deepEqual((await res.json()).headers, {test: 'works'});

    const res2 = await ua.put('/redirect/introspect/307', {...options, body: 'works'});
    const data = await res2.json();
    assert.equal(data.method, 'PUT');
    assert.equal(data.body, 'works');
    assert.deepEqual(data.headers, {test: 'works'});

    const res3 = await ua.put('/redirect/introspect/307', {auth: 'foo:bar', body: 'works'});
    assert.deepEqual((await res3.json()).headers, {});
    const res4 = await ua.put('/redirect/introspect/308', {auth: 'foo:bar', body: 'works'});
    assert.deepEqual((await res4.json()).headers, {});

    // Options can be reused
    assert.deepEqual(options, {headers: {authorization: 'Bearer secret', cookie: 'foo=bar', 'X-Test': 'works'}});
    ua.maxRedirects = 0;
  });

  await t.test('Redirect (header removal)', async () => {
    function defaultOptions() {
      return {
        headers: {
          Authorization: 'one',
          Cookie: 'two',
          Referer: 'three',
          'Content-Disposition': 'four',
          'X-Test': 'five'
        },
        body: 'works'
      };
    }

    ua.maxRedirects = 3;
    const res = await ua.put('/redirect/introspect', defaultOptions());
    assert.equal(res.statusCode, 200);
    assert.deepEqual(await res.json(), {
      method: 'PUT',
      headers: {
        authorization: 'one',
        content: 'four',
        cookie: 'two',
        referer: 'three',
        test: 'five'
      },
      body: 'works'
    });

    const res2 = await ua.put('/redirect/introspect/301', defaultOptions());
    assert.equal(res2.statusCode, 200);
    assert.deepEqual(await res2.json(), {method: 'PUT', headers: {test: 'five'}, body: ''});

    const res3 = await ua.put('/redirect/introspect/302', defaultOptions());
    assert.equal(res3.statusCode, 200);
    assert.deepEqual(await res3.json(), {method: 'PUT', headers: {test: 'five'}, body: ''});

    const res4 = await ua.put('/redirect/introspect/303', defaultOptions());
    assert.equal(res4.statusCode, 200);
    assert.deepEqual(await res4.json(), {method: 'GET', headers: {test: 'five'}, body: ''});

    const res5 = await ua.put('/redirect/introspect/307', defaultOptions());
    assert.equal(res5.statusCode, 200);
    assert.deepEqual(await res5.json(), {method: 'PUT', headers: {content: 'four', test: 'five'}, body: 'works'});

    const res6 = await ua.put('/redirect/introspect/308', defaultOptions());
    assert.equal(res6.statusCode, 200);
    assert.deepEqual(await res6.json(), {method: 'PUT', headers: {content: 'four', test: 'five'}, body: 'works'});

    const res7 = await ua.post('/redirect/introspect/302', defaultOptions());
    assert.equal(res7.statusCode, 200);
    assert.deepEqual(await res7.json(), {method: 'GET', headers: {test: 'five'}, body: ''});
  });

  await t.test('Redirect (abort)', async () => {
    ua.maxRedirects = 1;
    const location = new URL('/abort', ua.baseURL).toString();
    await assert.rejects(ua.post('/redirect/302', {query: {location}, signal: AbortSignal.timeout(100)}), {
      name: 'AbortError'
    });
    ua.maxRedirects = 0;
  });

  await t.test('Cookie jar', async () => {
    const {baseURL} = ua;

    const ua2 = new UserAgent({baseURL});
    assert.equal(await (await ua2.get('/cookie')).text(), 'Cookie: not present');
    assert.equal(await (await ua2.get('/cookie')).text(), 'Cookie: present');

    const ua3 = new UserAgent({baseURL, cookieJar: null});
    assert.equal(await (await ua3.get('/cookie')).text(), 'Cookie: not present');
    assert.equal(await (await ua3.get('/cookie')).text(), 'Cookie: not present');

    const cookieJar = new CookieJar();
    await cookieJar.storeCookies(baseURL, ['foo=custom']);
    const ua4 = new UserAgent({baseURL, cookieJar});
    assert.equal(await (await ua4.get('/cookie')).text(), 'Cookie: custom');
    const shared = new UserAgent({baseURL, cookieJar});
    assert.equal(await (await shared.get('/cookie')).text(), 'Cookie: present');
    await cookieJar.clear();
    assert.equal(await cookieJar.loadCookies(baseURL), null);
    assert.equal(await (await ua4.get('/cookie')).text(), 'Cookie: not present');
    assert.equal(await (await shared.get('/cookie')).text(), 'Cookie: present');

    const cookieJar2 = new CookieJar();
    const ua5 = new UserAgent({baseURL, cookieJar: cookieJar2});
    assert.equal(await (await ua5.get('/cookie/invalid')).text(), 'Invalid cookie');
    assert.equal(await cookieJar2.loadCookies(baseURL), 'bar=valid');

    // Secure cookies can only be replaced with HTTPS
    const secureURL = new URL(baseURL.toString().replace('http:', 'https:'));
    const cookieJar3 = new CookieJar();
    await cookieJar3.storeCookies(secureURL, ['foo=secure; Path=/; Secure']);
    const ua6 = new UserAgent({baseURL, cookieJar: cookieJar3});
    await (await ua6.get('/cookie')).text();
    assert.equal(await cookieJar3.loadCookies(secureURL), 'foo=secure');

    const url = new URL('http://example.com/login/form');
    const wwwURL = new URL('https://www.example.com/login/form');
    for (const [secure, cookie, result] of [
      ['a=1; Path=/login', 'a=2; Path=/login', 'a=1'],
      ['a=1; Path=/login', 'a=2; Path=/login/form', 'a=1'],
      ['a=1; Path=/login', 'a=2; Domain=example.com', 'a=1'],
      ['a=1; Path=/login; Domain=example.com', 'a=2; Path=/login; Domain=example.com', 'a=1'],
      ['a=1; Path=/login', 'a=2; Path=/; Domain=example.com', 'a=1; a=2'],
      ['a=1; Path=/login', 'b=2; Path=/login; Domain=example.com', 'a=1; b=2'],
      ['a=1; Path=/login; Max-Age=0', 'a=2; Path=/login; Domain=example.com', 'a=2']
    ]) {
      const secureURL = cookie.includes('Domain') ? wwwURL : new URL('https://example.com/login/form');
      const jar = new CookieJar();
      await jar.storeCookies(secureURL, [`${secure}; Secure`]);
      await jar.storeCookies(url, [cookie]);
      assert.equal(await jar.loadCookies(secureURL), result);
    }
  });

  await t.test('HTML/XML', async () => {
    const res = await ua.get('/test.html');
    const html = await res.html();
    assert.equal(html.at('div').text(), 'Test123');

    const res2 = await ua.get('/test.xml');
    const xml = await res2.xml();
    assert.equal(xml.find('script p').length, 1);
    assert.equal(xml.at('script p').text(), 'Hello');

    const res3 = await ua.get('/test.xml');
    const html2 = await res3.html();
    assert.deepEqual(html2.at('script p'), null);
  });

  await t.test('Decompression', async () => {
    const res = await ua.get('/gzip');
    assert.equal(res.statusCode, 200);
    assert.notEqual(res.get('content-length'), '2048');
    assert.equal(res.get('content-encoding'), 'gzip');
    assert.equal(res.get('vary'), 'Accept-Encoding');
    assert.equal(await res.text(), 'a'.repeat(2048));

    const res2 = await ua.get('/gzip');
    res2.autoDecompress = false;
    assert.equal(res2.statusCode, 200);
    assert.notEqual(res2.get('content-length'), '2048');
    assert.equal(res2.get('content-encoding'), 'gzip');
    assert.equal(res2.get('vary'), 'Accept-Encoding');
    assert.notEqual(await res2.text(), 'a'.repeat(2048));

    const res3 = await ua.get('/gzip', {headers: {'Accept-Encoding': 'nothing'}});
    assert.equal(res3.statusCode, 200);
    assert.equal(res3.get('content-length'), '2048');
    assert.notEqual(res3.get('content-encoding'), 'gzip');
    assert.equal(res3.get('vary'), 'Accept-Encoding');
    assert.equal(await res3.text(), 'a'.repeat(2048));

    const res4 = await ua.get('/gzip');
    const dir = await Path.tempDir();
    const file = await dir.child('hello.txt').touch();
    await res4.pipe(file.createWriteStream());
    assert.equal(await file.readFile('utf8'), 'a'.repeat(2048));

    const res5 = await ua.get('/gzip');
    const parts = [];
    for await (const chunk of res5) {
      parts.push(chunk);
    }
    assert.equal(Buffer.concat(parts).toString(), 'a'.repeat(2048));
  });

  await t.test('Pipe to failing stream', async () => {
    const res = await ua.get('/hello');
    const writer = new Writable({
      write(chunk, encoding, cb) {
        cb(new Error('Disk full'));
      }
    });
    await assert.rejects(res.pipe(writer), /Disk full/);
  });

  const skip = parseInt(process.versions.node.split('.')[0]) > 16 ? {} : {skip: 'Timeouts require Node.js 18'};
  await t.test('Abort', skip, async () => {
    const ac = new AbortController();
    const {signal} = ac;
    setTimeout(() => ac.abort(), 100);

    let result;
    try {
      await ua.get('/abort', {signal});
    } catch (error) {
      result = error;
    }

    assert.match(result.toString(), /aborted/);
  });

  await t.test('MOJO_CLIENT_DEBUG', async t => {
    process.env.MOJO_CLIENT_DEBUG = 1;
    const ua = await app.newMockUserAgent();
    t.after(() => ua.stop());

    let res;
    const output = await captureOutput(
      async () => {
        res = await ua.get('/hello');
      },
      {stderr: true, stdout: false}
    );
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'Hello World!');
    assert.match(output.toString(), /Client <<< Server/);
    assert.match(output.toString(), /GET \/hello/);
    assert.match(output.toString(), /Host: /);
    assert.match(output.toString(), /Client >>> Server/);
    assert.match(output.toString(), /Content-Length: /);
    assert.match(output.toString(), /Hello World!/);

    // Keep-alive connections keep working
    const keepAlive = new http.Agent({keepAlive: true});
    await captureOutput(
      async () => {
        for (let i = 0; i < 3; i++) {
          const res = await ua.get('/hello', {agent: keepAlive});
          assert.equal(await res.text(), 'Hello World!');
        }
      },
      {stderr: true, stdout: false}
    );
    keepAlive.destroy();
  });

  await server.stop();
});
