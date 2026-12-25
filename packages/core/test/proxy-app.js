import {EventEmitter, once} from 'node:events';
import net from 'node:net';
import {Stream} from 'node:stream';
import mojo from '../src/core.ts';
import {Server} from '../src/server.ts';
import t from 'tap';

t.test('Proxy app', async t => {
  const proxyApp = mojo();
  const targetApp = mojo();

  proxyApp.log.level = 'fatal';
  targetApp.log.level = 'fatal';

  const server = new Server(targetApp, {listen: ['http://127.0.0.1'], quiet: true});
  await server.start();
  const prefix = server.urls[0];

  proxyApp.get('/proxy1/*target', async ctx => {
    return ctx.proxyGet(`${prefix}${ctx.stash.target}`).catch(async error => {
      await ctx.render({text: `Error: ${error}`});
    });
  });

  proxyApp.patch('/proxy2/*target', async ctx => {
    return ctx.proxyPost(`${prefix}${ctx.stash.target}`, {headers: {'X-Mojo-More': 'Less'}, body: 'Hello!'});
  });

  proxyApp.get('/proxy3/:method/*target', async ctx => {
    const {method, target} = ctx.stash;
    await ctx.proxyRequest({method, url: `${prefix}${target}`});
    ctx.res.headers.remove('X-Mojo-App').set('X-Mojo-Proxy1', 'just').set('X-Mojo-Proxy2', 'works!');
  });

  targetApp.get('/res1', async ctx => {
    ctx.res.set('X-Mojo-App', 'One').send('One!');
  });

  targetApp.get('/res2', async ctx => {
    await ctx.res.set('X-Mojo-App', 'Two').send(Stream.Readable.from(['Tw', 'o!']));
  });

  targetApp.any('/res3', async ctx => {
    const body = await ctx.req.text();
    ctx.res
      .set('Transfer-Encoding', 'chunked')
      .set('X-Mojo-App', 'Three')
      .set('X-Mojo-Method', ctx.req.method)
      .set('X-Mojo-More', ctx.req.get('X-Mojo-More') ?? '')
      .set('X-Mojo-Body', body.length);
    await ctx.res.send(Stream.Readable.from(['Th', 'ree!']));
  });

  targetApp.get('/res4', ctx => {
    ctx.res.set('X-Mojo-App', 'Four');
    return ctx.render({text: '', status: 204});
  });

  targetApp.get('/res5', async ctx => {
    await ctx.backend.req.socket.end('');
  });

  targetApp.get('/res6', async ctx => {
    await ctx.render({text: 'x'.repeat(2048)});
  });

  targetApp.get('/cookie', async ctx => {
    const cookie = ctx.req.get('Cookie') ?? 'none';
    await ctx.res.setCookie('user', 'alice').send(cookie);
  });

  targetApp.get('/redirect', async ctx => {
    ctx.res.setCookie('user', 'alice');
    await ctx.redirectTo('/cookie');
  });

  const events = new EventEmitter();
  const endless = async ctx => {
    ctx.backend.res.on('close', () => events.emit('closed'));
    events.emit('requested');
    if (ctx.req.path === '/slow') await once(events, 'continue');
    await ctx.res.send(
      new Stream.Readable({
        read() {
          this.push('x'.repeat(65536));
        }
      })
    );
  };
  targetApp.get('/slow', endless);
  targetApp.get('/endless', endless);

  proxyApp.get('/proxy4/*target', async ctx => {
    return ctx.proxyGet(`${prefix}${ctx.stash.target}`, {headers: {Cookie: 'user=bob'}});
  });

  let proxyClosed;
  proxyApp.addContextHook('dispatch:before', async ctx => {
    proxyClosed = once(ctx.backend.res, 'close');
  });

  const ua = await proxyApp.newTestUserAgent({tap: t});

  await t.test('Various response variants', async () => {
    (await ua.getOk('/proxy1/res1')).statusIs(200).headerIs('X-Mojo-App', 'One').bodyIs('One!');
    (await ua.getOk('/proxy1/res2')).statusIs(200).headerIs('X-Mojo-App', 'Two').bodyIs('Two!');
    (await ua.getOk('/proxy1/res3'))
      .statusIs(200)
      .headerIs('X-Mojo-App', 'Three')
      .headerIs('X-Mojo-Method', 'GET')
      .headerIs('X-Mojo-More', '')
      .headerIs('X-Mojo-Body', '0')
      .bodyIs('Three!');
    (await ua.getOk('/proxy1/res4')).statusIs(204).headerIs('X-Mojo-App', 'Four').bodyIs('');
    (await ua.getOk('/proxy1/res5')).statusIs(200).bodyLike(/Error: .+/);
    (await ua.getOk('/proxy1/res6')).statusIs(200).bodyIs('x'.repeat(2048));
  });

  await t.test('Custom request', async () => {
    (await ua.patchOk('/proxy2/res3'))
      .statusIs(200)
      .headerIs('X-Mojo-App', 'Three')
      .headerIs('X-Mojo-Method', 'POST')
      .headerIs('X-Mojo-More', 'Less')
      .headerIs('X-Mojo-Body', '6')
      .bodyIs('Three!');
  });

  await t.test('Response modification', async () => {
    (await ua.getOk('/proxy3/GET/res1'))
      .statusIs(200)
      .headerExistsNot('X-Mojo-App')
      .headerIs('X-Mojo-Proxy1', 'just')
      .headerIs('X-Mojo-Proxy2', 'works!')
      .bodyIs('One!');
    (await ua.getOk('/proxy3/POST/res3'))
      .statusIs(200)
      .headerIs('X-Mojo-Method', 'POST')
      .headerExistsNot('X-Mojo-App')
      .headerIs('X-Mojo-Proxy1', 'just')
      .headerIs('X-Mojo-Proxy2', 'works!')
      .bodyIs('Three!');
  });

  await t.test('Cookies are not shared between clients', async t => {
    (await ua.getOk('/proxy1/cookie')).statusIs(200).headerIs('Set-Cookie', 'user=alice').bodyIs('none');
    ua.cookieJar = null;
    (await ua.getOk('/proxy1/cookie')).statusIs(200).bodyIs('none');
    (await ua.getOk('/proxy4/cookie')).statusIs(200).bodyIs('user=bob');

    // Same for redirects
    const maxRedirects = proxyApp.ua.maxRedirects;
    proxyApp.ua.maxRedirects = 3;
    (await ua.getOk('/proxy1/redirect')).statusIs(200).bodyIs('none');
    proxyApp.ua.maxRedirects = maxRedirects;
    t.same(await proxyApp.ua.cookieJar.loadCookies(new URL(prefix)), null);

    // Other requests still use the jar
    await proxyApp.ua.get(`${prefix}cookie`);
    t.equal(await proxyApp.ua.cookieJar.loadCookies(new URL(prefix)), 'user=alice');
  });

  await t.test('HEAD request', async t => {
    const closed = once(events, 'closed');
    (await ua.headOk('/proxy3/GET/endless')).statusIs(200).bodyIs('');
    await closed;
    t.pass('backend connection has been closed');
  });

  for (const [name, path] of [
    ['Client disconnects before the response', 'slow'],
    ['Client disconnects during the response', 'endless']
  ]) {
    await t.test(name, async t => {
      const requested = once(events, 'requested');
      const closed = once(events, 'closed');
      const socket = net.connect(ua.server.urls[0].port, '127.0.0.1');
      socket.write(`GET /proxy1/${path} HTTP/1.1\r\nHost: localhost\r\n\r\n`);
      await requested;
      if (path === 'endless') await once(socket, 'data');
      socket.destroy();
      await proxyClosed;
      events.emit('continue');
      await closed;
      t.pass('backend connection has been closed');
      (await ua.getOk('/proxy1/res1')).statusIs(200).bodyIs('One!');
    });
  }

  await server.stop();
  await ua.stop();
});
