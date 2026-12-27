import assert from 'node:assert/strict';
import test from 'node:test';
import mojo, {mountPlugin} from '../src/core.ts';
import {app} from './support/js/mount-app/embedded.js';

test('Mount app', async t => {
  const ua = await app.newTestUserAgent();

  await t.test('Home directory', async () => {
    assert.ok(app.home);
    assert.ok(await app.home.exists());
    assert.ok(await app.home.child('embedded.js').exists());
  });

  await t.test('Mode', async () => {
    const outer = mojo({mode: 'production'});
    const inner = mojo({mode: 'development'});
    outer.plugin(mountPlugin, {app: inner, path: '/inner'});
    assert.equal(inner.mode, 'production');

    // Mounted before the parent application gets mounted
    const parent = mojo({mode: 'development'});
    const nested = mojo({mode: 'development'});
    parent.plugin(mountPlugin, {app: nested, path: '/nested'});
    outer.plugin(mountPlugin, {app: parent, path: '/parent'});
    await outer.warmup();
    assert.equal(nested.mode, 'production');
  });

  await t.test('Hello World', async () => {
    (await ua.getOk('/')).statusIs(200).bodyIs('Hello MountApp!');
  });

  await t.test('Full app', async () => {
    (await ua.getOk('/mount/full')).statusIs(200).bodyIs('Hello Mojo!');
    (await ua.getOk('/mount/full/foo')).statusIs(200).bodyIs('Action works!');
    (await ua.getOk('/mount/full/foo/baz')).statusIs(200).bodyIs('Multiple levels');
    (await ua.getOk('mount/full/variants?device=tablet')).statusIs(200).bodyIs('Variant: Tablet!\n\n');
    (await ua.getOk('mount/full/not/found'))
      .typeIs('text/plain; charset=utf-8')
      .headerIs('X-Not', 'found')
      .statusIs(404)
      .bodyIs('Not Found');

    (await ua.getOk('mount/full/static/test.txt'))
      .statusIs(200)
      .headerExists('Content-Length')
      .bodyLike(/Static file\r?\n/);
    (await ua.getOk('/mount/full/does/not/exist')).statusIs(404);

    (await ua.getOk('/mount/full/url?target=/foo')).statusIs(200).bodyIs('/mount/full/foo');
    (await ua.getOk('/mount/full/url?target=websocket_echo'))
      .statusIs(200)
      .bodyLike(/ws:.+\d+\/mount\/full\/echo.json/);
  });

  await t.test('Full app (mounted again)', async () => {
    (await ua.getOk('/mount/full-two')).statusIs(200).bodyIs('Hello Mojo!');
    (await ua.getOk('mount/full-two/variants?device=tablet')).statusIs(200).bodyIs('Variant: Tablet!\n\n');
    (await ua.getOk('mount/full-two/not/found'))
      .typeIs('text/plain; charset=utf-8')
      .headerIs('X-Not', 'found')
      .statusIs(404)
      .bodyIs('Not Found');
    (await ua.getOk('mount/full-two/static/test.txt'))
      .statusIs(200)
      .headerExists('Content-Length')
      .bodyLike(/Static file\r?\n/);
    (await ua.getOk('/mount/full/does/not/exist')).statusIs(404);

    (await ua.getOk('/mount/full-two/url?target=/foo')).statusIs(200).bodyIs('/mount/full-two/foo');
    (await ua.getOk('/mount/full-two/url?target=websocket_echo'))
      .statusIs(200)
      .bodyLike(/ws:.+\d+\/mount\/full-two\/echo.json/);
  });

  await t.test('Full app (host)', async () => {
    (await ua.getOk('/')).statusIs(200).bodyIs('Hello MountApp!');
    (await ua.getOk('/', {headers: {Host: 'test1.example.com'}})).statusIs(200).bodyIs('Hello Mojo!');
    (await ua.getOk('/mount/full-three', {headers: {Host: 'test1.example.com'}})).statusIs(404);
    (await ua.getOk('/mount/full-three', {headers: {Host: 'test2.example.com'}})).statusIs(200).bodyIs('Hello Mojo!');

    (await ua.getOk('/url?target=/foo', {headers: {Host: 'test1.example.com'}})).statusIs(200).bodyIs('/foo');
    (await ua.getOk('/url?target=websocket_echo', {headers: {Host: 'test1.example.com'}}))
      .statusIs(200)
      .bodyLike(/ws:\/\/test1\.example\.com\/echo.json/);
    (await ua.getOk('/mount/full-three/url?target=/foo', {headers: {Host: 'test2.example.com'}}))
      .statusIs(200)
      .bodyIs('/mount/full-three/foo');
    (await ua.getOk('/mount/full-three/url?target=websocket_echo', {headers: {Host: 'test2.example.com'}}))
      .statusIs(200)
      .bodyLike(/ws:\/\/test2\.example\.com\/mount\/full-three\/echo.json/);
    (await ua.getOk('/mount/full-three/url?target=websocket_echo', {headers: {Host: 'some-test2.example.com'}}))
      .statusIs(200)
      .bodyLike(/ws:\/\/some-test2\.example\.com\/mount\/full-three\/echo.json/);
  });

  await t.test('Full app (extended)', async () => {
    (await ua.getOk('/mount/full/extended')).statusIs(200).bodyIs('sharing works!');

    let called = false;
    app.addContextHook('send:before', () => {
      called = true;
    });
    const logs = app.log.capture();
    (await ua.getOk('/mount/full/fails'))
      .typeIs('text/plain; charset=utf-8')
      .statusIs(500)
      .bodyLike(/Error: Intentional error/);
    logs.stop();
    assert.match(logs.toString(), /\[error\].+Intentional error/);
    assert.deepEqual(called, true);
  });

  await t.test('Full app (reset paths)', async () => {
    let outerContext;
    app.addContextHook('dispatch:before', async ctx => {
      outerContext = ctx;
    });
    (await ua.getOk('/mount/full/FOO')).statusIs(200).bodyIs('Action works!');
    assert.equal(outerContext.req.basePath, '');
    assert.equal(outerContext.req.path, '/mount/full/FOO');
  });

  await t.test('Full app (shared session)', async () => {
    (await ua.getOk('/session/members')).statusIs(200).bodyIs('Member: not logged in');
    (await ua.getOk('/mount/full/session/login/kraih')).statusIs(200).bodyIs('Login: kraih');
    (await ua.getOk('/session/members')).statusIs(200).bodyIs('Member: kraih');
    (await ua.getOk('/mount/full/session/logout')).statusIs(200).bodyIs('Logout: kraih');
  });

  await t.test('Full app (WebSocket)', async () => {
    await ua.websocketOk('/mount/full/echo.json', {json: true});
    await ua.sendOk({hello: 'world'});
    assert.deepEqual(await ua.messageOk(), {hello: 'world!'});
    await ua.sendOk({hello: 'mojo'});
    assert.deepEqual(await ua.messageOk(), {hello: 'mojo!'});
    await ua.closeOk(1000);
    await ua.closedOk(1000);
  });

  await t.test('Config app', async () => {
    (await ua.getOk('/config')).statusIs(200).bodyIs('My name is Bond. James Bond.');
    (await ua.getOk('/config/foo')).statusIs(404);
  });

  await t.test('Base path', async t => {
    const outer = mojo();
    const middle = mojo();
    const inner = mojo();
    inner.any('/', ctx => ctx.render({text: ctx.urlFor('/foo')}));
    middle.plugin(mountPlugin, {app: inner, path: '/inner'});
    outer.plugin(mountPlugin, {app: inner, path: '/mount/inner'});
    outer.plugin(mountPlugin, {app: middle, path: '/middle'});
    outer.log.level = 'fatal';
    outer.addContextHook('dispatch:before', async ctx => {
      if (ctx.req.query.has('proxy')) ctx.req.basePath = '/proxy';
    });

    const ua = await outer.newTestUserAgent();
    t.after(() => ua.stop());
    (await ua.getOk('/mount/inner')).statusIs(200).bodyIs('/mount/inner/foo');
    (await ua.getOk('/mount/inner/')).statusIs(200).bodyIs('/mount/inner/foo');
    (await ua.getOk('/middle/inner')).statusIs(200).bodyIs('/middle/inner/foo');
    (await ua.getOk('/mount/inner?proxy=1')).statusIs(200).bodyIs('/proxy/mount/inner/foo');

    const outer2 = mojo();
    outer2.plugin(mountPlugin, {app: inner, path: '/:name'});
    outer2.log.level = 'fatal';
    const ua2 = await outer2.newTestUserAgent();
    t.after(() => ua2.stop());
    (await ua2.getOk('/a%3Fb%2523/')).statusIs(200).bodyIs('/a%3Fb%2523/foo');
  });

  await t.test('Middleware', async t => {
    const handler = (req, res, next) => {
      if (req.url === '/next') return next();
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify([req.baseUrl, req.url, req.originalUrl]));
    };

    const outer = mojo();
    const inner = mojo();
    inner.plugin(mountPlugin, {app: handler, path: '/deep'});
    outer.plugin(mountPlugin, {app: handler, host: /^test\.example\.com$/});
    outer.plugin(mountPlugin, {app: handler, path: '/two/levels'});
    outer.plugin(mountPlugin, {app: inner, path: '/inner'});
    outer.log.level = 'fatal';
    outer.addContextHook('dispatch:before', async ctx => {
      ctx.res.set('X-Hook', 'works');
    });

    const ua = await outer.newTestUserAgent();
    t.after(() => ua.stop());
    (await ua.getOk('/two/levels'))
      .statusIs(200)
      .headerIs('X-Hook', 'works')
      .jsonIs(['/two/levels', '/', '/two/levels']);
    (await ua.getOk('/two/levels/')).statusIs(200).jsonIs(['/two/levels', '/', '/two/levels/']);
    (await ua.getOk('/two/levels/a%2Fb/%E2%99%A5/?c=/d'))
      .statusIs(200)
      .jsonIs(['/two/levels', '/a%2Fb/%E2%99%A5/?c=/d', '/two/levels/a%2Fb/%E2%99%A5/?c=/d']);
    (await ua.getOk('/two%2Flevels%2Fa/b')).statusIs(200).jsonIs(['/two%2Flevels', '/a/b', '/two%2Flevels%2Fa/b']);
    (await ua.getOk('/two/levels/a%ff')).statusIs(200).jsonIs(['/two/levels', '/a%ff', '/two/levels/a%ff']);
    (await ua.getOk('/two/levels/next')).statusIs(404);
    (await ua.getOk('/two/other')).statusIs(404);
    (await ua.getOk('/inner/deep/foo')).statusIs(200).jsonIs(['/inner/deep', '/foo', '/inner/deep/foo']);
    (await ua.getOk('/foo', {headers: {Host: 'test.example.com'}})).statusIs(200).jsonIs(['', '/foo', '/foo']);

    await assert.rejects(ua.websocket('/two/levels'));
  });

  await t.test('WebSocket handshake', async t => {
    const outer = mojo();
    const inner = mojo();
    outer.log.level = 'fatal';
    outer.addContextHook('dispatch:before', async ctx => {
      await ctx.session();
    });
    outer.get('/user', async ctx => ctx.render({text: `User: ${(await ctx.session()).user}`}));
    inner.websocket('/login', async ctx => {
      (await ctx.session()).user = 'kraih';
      ctx.plain(() => {});
    });
    inner.websocket('/protocol', ctx => {
      const protocol = ctx.withProtocols('foo');
      ctx.plain(ws => ws.send(`Protocol: ${protocol}`));
    });
    inner.websocket('/accept', async ctx => {
      (await ctx.session()).user = 'bender';
      const ws = await ctx.accept({json: true, protocols: ['foo']});
      for await (const message of ws) {
        if (message === null) throw new Error('Mounted WebSocket test exception');
        await ctx.ws.send([ws.protocol, message]);
      }
    });
    outer.plugin(mountPlugin, {app: inner, path: '/inner'});

    const ua = await outer.newTestUserAgent();
    t.after(() => ua.stop());
    await ua.websocketOk('/inner/login');
    await ua.closeOk();
    (await ua.getOk('/user')).statusIs(200).bodyIs('User: kraih');

    await ua.websocketOk('/inner/protocol', {protocols: ['foo']});
    assert.equal(await ua.messageOk(), 'Protocol: foo');
    await ua.closeOk();

    await ua.websocketOk('/inner/accept', {json: true, protocols: ['foo']});
    await ua.sendOk({hello: 'world'});
    assert.deepEqual(await ua.messageOk(), ['foo', {hello: 'world'}]);
    await ua.sendOk(null);
    await ua.closedOk(1011);
    (await ua.getOk('/user')).statusIs(200).bodyIs('User: bender');
  });

  await ua.stop();

  await t.test('Full app (hooks)', async t => {
    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());
    (await ua.getOk('/mount/full/hooks'))
      .statusIs(200)
      .jsonIs([
        'app:start: Full',
        'app:warmup: Full',
        'app:warmup: Full',
        'app:warmup: Full',
        'app:warmup: Full',
        'app:stop: Full',
        'app:start: Full',
        'app:warmup: Full',
        'app:warmup: Full',
        'app:warmup: Full',
        'app:warmup: Full'
      ]);
  });
});
