import assert from 'node:assert/strict';
import test from 'node:test';
import UserAgent from '../src/browser.ts';
import {app} from './support/test-app/index.js';
import {Server} from '@mojojs/core';

test('UserAgent (node)', async t => {
  const server = new Server(app, {listen: ['http://*'], quiet: true});
  await server.start();
  const ua = new UserAgent({baseURL: server.urls[0], name: 'mojo 1.0'});

  await t.test('Hello World', async () => {
    const res = await ua.get('/hello');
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
    assert.equal(res.type, 'text/plain; charset=utf-8');
    assert.equal(await res.text(), 'mojo 1.0');

    const res2 = await ua.get('/headers?header=test', {headers: {test: 'works'}});
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.get('X-Test'), 'works too');
    assert.equal(res2.get('X-Test2'), 'just, works, too');
    assert.equal(await res2.text(), 'works');
  });

  await t.test('Body', async () => {
    const res = await ua.put('/body', {body: 'Body works!'});
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'Body works!');

    const res2 = await ua.put('/body', {body: 'I ♥ Mojolicious!'});
    assert.equal(res2.statusCode, 200);
    assert.equal(await res2.text(), 'I ♥ Mojolicious!');

    const res3 = await ua.put('/body', {body: new TextEncoder().encode('I ♥ Mojolicious!')});
    assert.equal(res3.statusCode, 200);
    assert.equal(await res3.text(), 'I ♥ Mojolicious!');

    const res4 = await ua.put('/body', {body: new Blob(['I ♥ Mojolicious!'])});
    assert.equal(res4.statusCode, 200);
    assert.equal(await res4.text(), 'I ♥ Mojolicious!');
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

    const res2 = await ua.post('/headers', {query: {header: 'Content-Type'}, json: {hello: 'world'}});
    assert.equal(res2.statusCode, 200);
    assert.equal(await res2.text(), 'application/json');

    const options = {query: {header: 'Content-Type'}, headers: {'content-type': 'application/vnd.mojo+json'}};
    const res3 = await ua.post('/headers', {...options, json: {hello: 'world'}});
    assert.equal(res3.statusCode, 200);
    assert.equal(await res3.text(), 'application/vnd.mojo+json');

    const res4 = await ua.post('/headers', {...options, form: {hello: 'world'}});
    assert.equal(res4.statusCode, 200);
    assert.equal(await res4.text(), 'application/vnd.mojo+json');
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
  });

  await t.test('multipart/form-data', async () => {
    const res = await ua.post('/form/data', {formData: {first: 'works'}});
    assert.equal(res.statusCode, 200);
    assert.deepEqual(await res.json(), {first: 'works', second: 'missing'});

    const res2 = await ua.post('/form/data', {formData: {first: 'One', second: 'Two'}});
    assert.equal(res2.statusCode, 200);
    assert.deepEqual(await res2.json(), {first: 'One', second: 'Two'});

    const formData = new FormData();
    formData.append('first', 'works too');
    const res3 = await ua.post('/form/data', {formData});
    assert.equal(res3.statusCode, 200);
    assert.deepEqual(await res3.json(), {first: 'works too', second: 'missing'});

    // The boundary has to match the body
    const headers = {'content-type': 'multipart/form-data'};
    const res4 = await ua.post('/form/data', {headers, formData: {first: 'works'}});
    assert.equal(res4.statusCode, 200);
    assert.deepEqual(await res4.json(), {first: 'works', second: 'missing'});
  });

  await t.test('Uploads', async () => {
    const res = await ua.post('/form/upload', {
      formData: {test: {content: 'Hello!', filename: 'test.txt'}, it: 'works'}
    });
    assert.equal(res.statusCode, 200);
    const data = JSON.parse(await res.text());
    assert.deepEqual(data.uploads, [{fieldname: 'test', filename: 'test.txt', content: 'Hello!', limit: false}]);
    assert.deepEqual(data.params, {it: 'works'});

    const res2 = await ua.post('/form/upload', {formData: {test: {content: 'Hello World!', filename: 'test2.txt'}}});
    assert.equal(res2.statusCode, 200);
    const data2 = JSON.parse(await res2.text());
    assert.deepEqual(data2.uploads, [{fieldname: 'test', filename: 'test2.txt', content: 'Hello Worl', limit: true}]);
    assert.deepEqual(data2.params, {});

    const res3 = await ua.post('/form/upload', {
      formData: {
        test: {content: 'Hello', filename: 'test2.txt'},
        test2: {content: 'World', filename: 'test3.txt'},
        test3: {content: '!', filename: 'test4.txt'},
        test4: 'One',
        test5: 'Two'
      }
    });
    assert.equal(res3.statusCode, 200);
    const data3 = JSON.parse(await res3.text());
    assert.deepEqual(data3.uploads, [
      {fieldname: 'test', filename: 'test2.txt', content: 'Hello', limit: false},
      {fieldname: 'test2', filename: 'test3.txt', content: 'World', limit: false},
      {fieldname: 'test3', filename: 'test4.txt', content: '!', limit: false}
    ]);
    assert.deepEqual(data3.params, {test4: 'One', test5: 'Two'});

    const res4 = await ua.post('/form/upload', {formData: {it: 'works'}});
    assert.equal(res4.statusCode, 200);
    const data4 = JSON.parse(await res4.text());
    assert.deepEqual(data4.uploads, []);
    assert.deepEqual(data4.params, {it: 'works'});

    const res5 = await ua.post('/form/upload', {
      formData: {test: {content: new Blob(['Hello!']), filename: 'test.txt'}, it: 'works'}
    });
    assert.equal(res5.statusCode, 200);
    const data5 = JSON.parse(await res5.text());
    assert.deepEqual(data5.uploads, [{fieldname: 'test', filename: 'test.txt', content: 'Hello!', limit: false}]);
    assert.deepEqual(data5.params, {it: 'works'});
  });

  await t.test('Upload types', async () => {
    const png = new Blob(['Hello!'], {type: 'image/png'});
    const res = await ua.post('/form/types', {
      formData: {
        first: {content: 'Hello!', filename: 'first.txt'},
        second: {content: 'Hello!', filename: 'second.txt', type: 'text/plain'},
        third: {content: png, filename: 'third.png'},
        fourth: {content: png, filename: 'fourth.gif', type: 'image/gif'}
      }
    });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(await res.json(), {
      first: 'application/octet-stream',
      second: 'text/plain',
      third: 'image/png',
      fourth: 'image/gif'
    });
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

    const res9 = await ua.query('/methods');
    assert.equal(res9.statusCode, 200);
    assert.equal(await res9.text(), 'QUERY');

    const res10 = await ua.request({method: 'patch', url: '/methods'});
    assert.equal(res10.statusCode, 200);
    assert.equal(await res10.text(), 'PATCH');
  });

  await t.test('Basic authentication', async () => {
    const res = await ua.get('/auth/basic', {auth: 'foo:bar'});
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'basic: foo:bar, body: nothing');

    const res2 = await ua.get('/auth/basic');
    assert.equal(res2.statusCode, 200);
    assert.equal(await res2.text(), 'basic: nothing, body: nothing');

    const res3 = await ua.post('/auth/basic', {auth: 'foo:bar:baz', body: 'test'});
    assert.equal(res3.statusCode, 200);
    assert.equal(await res3.text(), 'basic: foo:bar:baz, body: test');

    const res4 = await ua.get('/auth/basic', {auth: 'sebastian:p€ss:100%'});
    assert.equal(res4.statusCode, 200);
    assert.equal(await res4.text(), 'basic: sebastian:p€ss:100%, body: nothing');

    const url = new URL('/auth/basic', ua.baseURL);
    url.username = 'foo';
    url.password = 'b@r';
    const res5 = await ua.get(url);
    assert.equal(res5.statusCode, 200);
    assert.equal(await res5.text(), 'basic: foo:b@r, body: nothing');
    assert.equal(url.username, 'foo');

    const res6 = await ua.get(url, {auth: 'bar:baz'});
    assert.equal(res6.statusCode, 200);
    assert.equal(await res6.text(), 'basic: bar:baz, body: nothing');
  });

  await t.test('Redirect', async () => {
    const location = new URL('/hello', ua.baseURL).toString();
    const res = await ua.post('/redirect/302', {query: {location}});
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'Hello World!');
  });

  await t.test('Options are not modified', async () => {
    const options = {headers: {'X-Test': 'works'}, auth: 'foo:bar', json: {hello: 'world'}};
    const res = await ua.put('/introspect', options);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(await res.json(), {
      method: 'PUT',
      headers: {authorization: 'Basic Zm9vOmJhcg==', test: 'works'},
      body: '{"hello":"world"}'
    });
    assert.deepEqual(options, {headers: {'X-Test': 'works'}, auth: 'foo:bar', json: {hello: 'world'}});

    const url = new URL('/introspect', ua.baseURL);
    const res2 = await ua.get(url, {query: {foo: 'bar'}});
    assert.equal(res2.statusCode, 200);
    assert.equal((await res2.json()).query, 'foo=bar');
    assert.equal(url.search, '');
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
  });

  await t.test('Hooks', async () => {
    ua.addHook('request', async (ua, config) => {
      await new Promise(resolve => {
        process.nextTick(resolve);
      });
      config.url.searchParams.append('status', 201);
    });

    const res = await ua.get('/status');
    assert.equal(res.statusCode, 201);
    assert.equal(await res.text(), '');

    const res2 = await ua.get('/status');
    assert.equal(res2.statusCode, 201);
    assert.equal(await res2.text(), '');
  });

  await t.test('Hooks (authentication)', async () => {
    const ua = new UserAgent({baseURL: server.urls[0]});
    ua.addHook('request', (ua, config) => {
      config.auth = 'foo:bar';
    });
    const res = await ua.get('/auth/basic');
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'basic: foo:bar, body: nothing');

    // Headers have a higher precedence
    ua.addHook('request', (ua, config) => {
      config.headers.authorization = 'Bearer test';
    });
    const res2 = await ua.get('/introspect');
    assert.equal(res2.statusCode, 200);
    assert.deepEqual((await res2.json()).headers, {authorization: 'Bearer test'});
  });

  await t.test('Abort', async () => {
    const ac = new AbortController();
    const signal = ac.signal;
    setTimeout(() => ac.abort(), 100);

    let result;
    try {
      await ua.get('/abort', {signal});
    } catch (error) {
      result = error;
    }

    assert.match(result.toString(), /aborted/);
  });

  await server.stop();
});
