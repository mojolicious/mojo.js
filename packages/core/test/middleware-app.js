import assert from 'node:assert/strict';
import test from 'node:test';
import mojo from '../src/core.ts';
import * as util from '../src/util.ts';

test('Middleware app', async t => {
  const app = mojo({mode: 'production'});
  app.log.level = 'fatal';

  app.addContextHook('dispatch:before', async ctx => {
    ctx.res.set('X-Before', 'works').append('Vary', 'X-Before');
  });

  app.middleware((req, res, next) => {
    req.user = 'kraih';
    res.setHeader('X-Order', 'first');
    res.setHeader('Vary', `${res.getHeader('Vary')}, Origin`);
    res.setHeader('Set-Cookie', ['foo=1', 'bar=2']);
    next();
  });

  app.middleware(async (req, res, next) => {
    await util.sleep(1);
    res.setHeader('X-Order', `${res.getHeader('X-Order')}, second`);
    next();
  });

  app.addContextHook('dispatch:before', async ctx => {
    ctx.res.append('X-Order', 'third');
  });

  // Responses
  app.middleware((req, res, next) => {
    if (req.url !== '/static/mojo/favicon.ico?middleware=1') return next();
    res.statusCode = 202;
    res.end('Hello Middleware!');
  });

  // Errors
  app.middleware((req, res, next) => {
    if (req.url === '/next') return next(new Error('Next error'));
    if (req.url === '/forbidden') return next(Object.assign(new Error('Not allowed'), {status: 403}));
    if (req.url === '/throw') throw new Error('Exception');
    if (req.url === '/reject') return Promise.reject(new Error('Rejected'));
    if (req.url === '/undefined') return Promise.reject();
    if (req.url === '/partial') {
      res.write('Partial');
      return next(new Error('Too late'));
    }
    if (req.url === '/complete') {
      res.end('x'.repeat(10485760));
      throw new Error('Too late again');
    }
    if (req.url === '/twice') {
      res.end('Only once!');
      return next();
    }
    next();
  });

  app.middleware((req, res, next) => {
    req.order = res.getHeader('X-Order');
    next();
  });

  // Same technique used by middleware for compression
  app.middleware((req, res, next) => {
    if (req.url !== '/patched') return next();
    const {end, writeHead} = res;
    res.writeHead = function (...args) {
      this.setHeader('X-Patched', 'yes');
      return writeHead.apply(this, args);
    };
    res.end = function (chunk) {
      return end.call(this, chunk.toString().toUpperCase());
    };
    next();
  });

  app.any('/', ctx => ctx.render({text: 'Hello Mojo!'}));
  app.get('/patched', ctx => ctx.render({text: 'patched'}));
  app.get('/user', ctx => ctx.render({text: ctx.backend.req.user}));
  app.get('/order', ctx => ctx.render({json: ctx.backend.req.order}));
  app.get('/remove', ctx => {
    ctx.res.headers.remove('X-Order');
    return ctx.render({text: 'Removed!'});
  });
  app.post('/echo', async ctx => ctx.render({text: await ctx.req.text()}));
  app.get('/cookie', ctx => {
    ctx.res.setCookie('baz', '3', {});
    ctx.res.append('Vary', 'Accept');
    return ctx.render({text: 'Cookie!'});
  });
  app.websocket('/ws', ctx =>
    ctx.plain(async ws => {
      await ws.send('Hello WebSocket!');
      ws.close();
    })
  );
  for (const path of ['/next', '/forbidden', '/throw', '/reject', '/undefined']) {
    app.get(path, ctx => ctx.render({text: 'Not protected!'}));
  }

  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('Order', async () => {
    (await ua.getOk('/')).statusIs(200).headerIs('X-Order', 'first, second, third').bodyIs('Hello Mojo!');
    (await ua.getOk('/static/mojo/favicon.ico')).statusIs(200).headerIs('X-Order', 'first, second, third');
  });

  await t.test('Response from middleware', async () => {
    (await ua.getOk('/static/mojo/favicon.ico?middleware=1'))
      .statusIs(202)
      .headerIs('X-Before', 'works')
      .headerIs('X-Order', 'first, second, third')
      .bodyIs('Hello Middleware!');
  });

  await t.test('Headers are merged', async () => {
    (await ua.getOk('/cookie'))
      .statusIs(200)
      .headerIs('Vary', 'X-Before, Origin, Accept')
      .headerIs('Set-Cookie', 'foo=1, bar=2, baz=3')
      .bodyIs('Cookie!');
  });

  await t.test('Headers are shared', async () => {
    (await ua.getOk('/order')).statusIs(200).jsonIs('first, second, third');
    (await ua.getOk('/remove')).statusIs(200).headerExistsNot('X-Order').bodyIs('Removed!');
  });

  await t.test('Response has already been started', async () => {
    const logs = app.log.capture('error');
    await assert.rejects(ua.get('/partial').then(res => res.text()));
    (await ua.getOk('/twice')).statusIs(200).bodyIs('Only once!');
    (await ua.getOk('/complete')).statusIs(200);
    assert.equal(ua.body.length, 10485760);
    logs.stop();
    assert.match(logs.toString(), /Too late/);
    assert.match(logs.toString(), /Too late again/);
    assert.doesNotMatch(logs.toString(), /after they are sent/);
    (await ua.getOk('/')).statusIs(200).bodyIs('Hello Mojo!');
  });

  await t.test('Errors', async () => {
    (await ua.getOk('/next')).statusIs(500).headerIs('X-Before', 'works');
    (await ua.getOk('/forbidden')).statusIs(403);
    (await ua.getOk('/throw')).statusIs(500);
    (await ua.getOk('/reject')).statusIs(500);
    (await ua.getOk('/undefined')).statusIs(500);
  });

  await t.test('Patched response', async () => {
    (await ua.getOk('/patched')).statusIs(200).headerIs('X-Patched', 'yes').bodyIs('PATCHED');
  });

  await t.test('Request', async () => {
    (await ua.getOk('/user')).statusIs(200).bodyIs('kraih');
    (await ua.postOk('/echo', {body: 'Hello Body!'})).statusIs(200).bodyIs('Hello Body!');
  });

  await t.test('WebSocket', async () => {
    await ua.websocketOk('/ws');
    assert.equal(await ua.messageOk(), 'Hello WebSocket!');
    await ua.closedOk(1005);
  });
});
