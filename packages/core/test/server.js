import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import {PassThrough, Readable} from 'node:stream';
import test from 'node:test';
import mojo, {Logger, Server} from '../src/core.ts';
import {captureOutput} from '@mojojs/util';

test('Server', async t => {
  const app = mojo({mode: 'production'});

  app.get('/', ctx => ctx.render({text: 'Hello World!'}));

  app.get('/teapot', ctx => ctx.render({text: 'Teapot!', status: 418}));

  app.get('/stream/error', async ctx => {
    const stream = new Readable({
      read() {
        this.push('Hello');
        this.destroy(new Error('Stream error'));
      }
    });
    await ctx.res.status(200).send(stream);
  });

  app.get('/bad/status', ctx => ctx.res.status('invalid').send());

  let aborted;
  app.get('/stream/abort', async ctx => {
    aborted = new Readable({
      read() {
        this.push('x'.repeat(1024));
      }
    });
    await ctx.res.status(200).send(aborted);
  });

  await t.test('listenArgsforURL', () => {
    assert.deepEqual(Server.listenArgsForURL(new URL('http://*')), [undefined, '0.0.0.0']);
    assert.deepEqual(Server.listenArgsForURL(new URL('http://*:3000')), [3000, '0.0.0.0']);
    assert.deepEqual(Server.listenArgsForURL(new URL('http://*:4000')), [4000, '0.0.0.0']);
    assert.deepEqual(Server.listenArgsForURL(new URL('http://0.0.0.0:8000')), [8000, '0.0.0.0']);
    assert.deepEqual(Server.listenArgsForURL(new URL('http://127.0.0.1:8080')), [8080, '127.0.0.1']);

    assert.deepEqual(Server.listenArgsForURL('http://*'), [undefined, '0.0.0.0']);
    assert.deepEqual(Server.listenArgsForURL('http://*:80'), [80, '0.0.0.0']);
    assert.deepEqual(Server.listenArgsForURL('https://*:443'), [443, '0.0.0.0']);
    assert.deepEqual(Server.listenArgsForURL('http://[::1]:80'), [80, '::1']);
    assert.deepEqual(Server.listenArgsForURL('https://127.0.0.1:443?cert=/a:80'), [443, '127.0.0.1']);
    assert.deepEqual(Server.listenArgsForURL('https://*?cert=/a:80'), [undefined, '0.0.0.0']);

    assert.deepEqual(Server.listenArgsForURL('http://127.0.0.1'), [undefined, '127.0.0.1']);
    assert.deepEqual(Server.listenArgsForURL('http://[::1]'), [undefined, '::1']);
    assert.deepEqual(Server.listenArgsForURL('http://127.0.0.1?fd=3'), [{fd: 3}]);

    assert.deepEqual(Server.listenArgsForURL(new URL('http://*?fd=3')), [{fd: 3}]);
    assert.deepEqual(Server.listenArgsForURL(new URL('http://[::1]:5000')), [5000, '::1']);

    assert.deepEqual(Server.listenArgsForURL(new URL(`http+unix:///var/run/myapp.sock`)), [
      {path: '/var/run/myapp.sock'}
    ]);
    assert.deepEqual(Server.listenArgsForURL(new URL(`http+unix://foo:23/myapp.sock`)), [{path: 'foo:23/myapp.sock'}]);
    assert.deepEqual(Server.listenArgsForURL(new URL(`http+unix://myapp.sock`)), [{path: 'myapp.sock'}]);
    assert.deepEqual(Server.listenArgsForURL(new URL(`http+unix://foo/bar.sock`)), [{path: 'foo/bar.sock'}]);
  });

  await t.test('Teapot', async t => {
    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());

    (await ua.getOk('/teapot')).statusIs(418);
    assert.equal(ua.res.statusMessage, "I'm a Teapot");
  });

  await t.test('MOJO_SERVER_DEBUG', async t => {
    process.env.MOJO_SERVER_DEBUG = 1;
    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());
    delete process.env.MOJO_SERVER_DEBUG;

    let res;
    const output = await captureOutput(
      async () => {
        res = await ua.get('/');
      },
      {stderr: true, stdout: false}
    );
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'Hello World!');
    assert.match(output.toString(), /Server <<< Client/);
    assert.match(output.toString(), /GET \//);
    assert.match(output.toString(), /Host: /);
    assert.match(output.toString(), /Server >>> Client/);
    assert.match(output.toString(), /Content-Length: /);
    assert.match(output.toString(), /Hello World!/);

    // Keep-alive connections keep working
    const keepAlive = new http.Agent({keepAlive: true});
    await captureOutput(
      async () => {
        for (let i = 0; i < 3; i++) {
          const res = await ua.get('/', {agent: keepAlive});
          assert.equal(await res.text(), 'Hello World!');
        }
      },
      {stderr: true, stdout: false}
    );
    keepAlive.destroy();
  });

  await t.test('Warmup once for multiple listen locations', async () => {
    const warmupApp = mojo({mode: 'production'});
    let warmups = 0;
    warmupApp.addAppHook('app:warmup', async () => warmups++);
    const server = new Server(warmupApp, {listen: ['http://127.0.0.1', 'http://127.0.0.1'], quiet: true});
    await server.start();
    assert.equal(server.urls.length, 2);
    assert.equal(warmups, 1);
    await server.stop();
  });

  await t.test('Stream errors', async t => {
    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());

    const {log} = app;
    app.log = new Logger({destination: new PassThrough(), historySize: 10, level: 'error'});

    // The connection gets closed early, but the server keeps running
    await ua.get('/stream/error').catch(() => {});
    (await ua.getOk('/')).statusIs(200).bodyIs('Hello World!');
    assert.match(app.log.history[0].msg, /Response stream failed: Error: Stream error/);
    app.log = log;
  });

  await t.test('Invalid response headers', async t => {
    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());
    const {log} = app;
    app.log = new Logger({destination: new PassThrough(), historySize: 10, level: 'error'});

    // The connection gets closed right away, instead of the client waiting for a response that will never come
    await assert.rejects(ua.get('/bad/status'));
    (await ua.getOk('/')).statusIs(200).bodyIs('Hello World!');
    assert.match(app.log.history[0].msg, /Invalid status code: invalid/);
    app.log = log;
  });

  await t.test('Aborted stream', async t => {
    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());
    const {log} = app;
    app.log = new Logger({destination: new PassThrough(), historySize: 10, level: 'error'});

    await new Promise(resolve => {
      const req = http.get(new URL('/stream/abort', ua.server.urls[0]), res => {
        res.once('data', () => req.destroy());
      });
      req.on('error', () => {}).on('close', resolve);
    });
    await new Promise(resolve => (aborted.destroyed === true ? resolve() : aborted.on('close', resolve)));
    assert.equal(aborted.destroyed, true);
    assert.deepEqual(app.log.history, []);
    app.log = log;
  });

  await t.test('Path starting with two slashes', async () => {
    const app = mojo({mode: 'production'});
    app.get('/*path', ctx => ctx.render({text: `${ctx.req.path} ${ctx.urlFor('current')}`}));
    const server = new Server(app, {listen: ['http://127.0.0.1'], quiet: true});
    await server.start();
    const {port} = server.urls[0];
    const get = async path => {
      const res = await new Promise((resolve, reject) => {
        http.get({agent: false, host: '127.0.0.1', path, port}, resolve).on('error', reject);
      });
      return Buffer.concat(await res.toArray()).toString();
    };

    assert.equal(await get('//example.com/foo?bar'), '//example.com/foo /.//example.com/foo');
    assert.equal(await get('/%2Fexample.com/foo'), '//example.com/foo /.//example.com/foo');

    // Browsers treat backslashes like slashes, and ignore tabs
    assert.equal(await get('/%5Cexample.com/foo'), '/\\example.com/foo /%5Cexample.com/foo');
    assert.equal(await get('/%09/example.com/foo'), '/\t/example.com/foo /%09/example.com/foo');
    assert.equal(await get('http://example.com/foo?bar'), '/foo /foo');
    await server.stop();
  });

  await t.test('Unusual paths', async t => {
    const app = mojo({mode: 'production'});
    app.log.level = 'fatal';
    let hooks = 0;
    app.addContextHook('dispatch:before', async () => {
      hooks++;
    });
    app.get('/', ctx => ctx.render({text: 'index'}));
    app.get('/*path', ctx => ctx.render({text: ctx.req.path}));
    const server = new Server(app, {listen: ['http://127.0.0.1'], quiet: true});
    await server.start();
    t.after(() => server.stop());
    const {port} = server.urls[0];
    const get = async path => {
      const res = await new Promise((resolve, reject) => {
        http.get({agent: false, host: '127.0.0.1', path, port}, resolve).on('error', reject);
      });
      return [res.statusCode, Buffer.concat(await res.toArray()).toString()];
    };

    for (const path of [
      '/foo/../bar',
      '/foo/.',
      '/foo%2F..%2Fbar',
      '/foo/%2e%2E/bar',
      'http://example.com/foo/../bar'
    ]) {
      assert.equal((await get(path))[0], 400);
    }
    assert.equal(hooks, 0);
    assert.deepEqual(await get('/.../..foo?a=/../'), [200, '/.../..foo']);

    // Invalid encoding
    assert.deepEqual(await get('/foo%ff'), [200, '/foo%ff']);
  });

  await t.test('WebSocket handshake with closed connection', async t => {
    const app = mojo({mode: 'production'});
    const started = Promise.withResolvers();
    const closed = Promise.withResolvers();
    app.get('/', ctx => ctx.render({text: 'works'}));
    app.websocket('/ws', async ctx => {
      started.resolve();
      await closed.promise;
      ctx.plain(() => {});
    });
    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());

    const socket = net.connect(ua.server.urls[0].port, '127.0.0.1');
    socket.write(
      'GET /ws HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n' +
        'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n'
    );
    await started.promise;
    socket.resetAndDestroy();
    (await ua.getOk('/')).statusIs(200).bodyIs('works');
    closed.resolve();
    (await ua.getOk('/')).statusIs(200).bodyIs('works');
  });

  await t.test('Failed WebSocket handshake (accepted by the action)', async t => {
    const app = mojo({mode: 'production'});
    const started = Promise.withResolvers();
    const closed = Promise.withResolvers();
    let failed = 0;
    const accept = async ctx => {
      try {
        await ctx.accept();
      } finally {
        failed++;
      }
    };
    app.get('/', ctx => ctx.render({text: 'works'}));
    app.websocket('/closed', async ctx => {
      started.resolve();
      await closed.promise;
      await accept(ctx);
    });
    app.websocket('/invalid', accept);
    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());
    const {port} = ua.server.urls[0];
    const logs = app.log.capture('error');

    const headers = 'Host: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\n';
    const socket = net.connect(port, '127.0.0.1');
    socket.write(`GET /closed HTTP/1.1\r\n${headers}Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`);
    await started.promise;
    socket.resetAndDestroy();
    (await ua.getOk('/')).statusIs(200).bodyIs('works');
    closed.resolve();
    (await ua.getOk('/')).statusIs(200).bodyIs('works');
    assert.equal(failed, 1);

    const socket2 = net.connect(port, '127.0.0.1');
    socket2.write(`GET /invalid HTTP/1.1\r\n${headers}\r\n`);
    assert.match(Buffer.concat(await socket2.toArray()).toString(), /^HTTP\/1\.1 400 .+Sec-WebSocket-Key/s);
    assert.equal(failed, 2);

    logs.stop();
    assert.equal(logs.length, 0);
  });

  await t.test('Insecure default secret', async t => {
    for (const secrets of [undefined, ['s3cret']]) {
      const app = mojo({mode: 'production', secrets});
      app.log.level = 'fatal';
      app.get('/', async ctx => {
        (await ctx.session()).user = 'kraih';
        await ctx.render({text: 'works'});
      });
      const ua = await app.newTestUserAgent();
      t.after(() => ua.stop());
      const logs = app.log.capture('warn');
      (await ua.getOk('/')).statusIs(200);
      (await ua.getOk('/')).statusIs(200);
      logs.stop();
      assert.equal(logs.length, secrets === undefined ? 1 : 0);
      if (secrets === undefined) assert.match(logs.toString(), /Your secret passphrase needs to be changed/);
    }
  });
});
