import assert from 'node:assert/strict';
import test from 'node:test';
import mojo from '../src/core.ts';

test('WebSocket app', async t => {
  const app = mojo();

  if (app.mode === 'development') app.log.level = 'debug';

  app.websocket('/echo').to(ctx => {
    const greeting = ctx.req.get('X-Greeting');
    ctx.on('connection', ws => {
      ws.on('message', message => {
        if (typeof message !== 'string') {
          ws.send(message);
        } else {
          ws.send(`echo: ${message}`);
        }
      });
      if (greeting) {
        ws.send(`greeting: ${greeting}`);
      }
    });
  });

  app.get('/echo').to(ctx => ctx.render({text: 'plain echo!'}));

  app.websocket('/echo.json').to(ctx => {
    ctx.json(async ws => {
      for await (const message of ws) {
        message.hello = message.hello + '!';
        ws.send(message);
      }
    });
  });

  app.websocket('/push').to(ctx => {
    ctx.on('connection', ws => {
      let i = 1;
      const timer = setInterval(() => ws.send(`push ${i++}`), 100);
      ws.on('close', () => clearInterval(timer));
    });
  });

  app.websocket('/close').to(ctx => {
    ctx.on('connection', ws => ws.close(1001));
  });

  app.websocket('/one_sided').to(ctx => {
    ctx.on('connection', ws => {
      ws.send('I ♥ Mojolicious!');
      ws.close();
    });
  });

  app.websocket('/rejected').to(ctx => {
    ctx.log.trace('Rejecting WebSocket');
  });

  app.websocket('/protocols').to(ctx => {
    const protocol = ctx.withProtocols('foo', 'bar', 'baz');
    ctx.plain(ws => ws.send(`protocol: ${protocol}`));
  });

  app.websocket('/protocols/plain').to(ctx => {
    ctx.withProtocols('foo', 'bar', 'baz');
    ctx.plain(ws => ws.send(`protocol: ${ws.protocol}`));
  });

  app.websocket('/headers').to(ctx => {
    ctx.res.set('X-Test', 'works').setCookie('foo', 'one', {path: '/'}).setCookie('bar', 'two', {path: '/'});
    ctx.plain(ws => ws.send(`greeting: ${ctx.req.get('X-Greeting')}`));
  });

  app.websocket('/invalid_header').to(ctx => {
    ctx.res.set('X-Test: works\r\nX-Injected', 'works');
    ctx.plain(ws => ws.close());
  });

  app.get('/cookies', ctx => ctx.render({text: `${ctx.req.getCookie('foo')} ${ctx.req.getCookie('bar')}`}));

  app.get('/user', async ctx => ctx.render({text: `User: ${(await ctx.session()).user}`}));

  app.websocket('/rename').to(async ctx => {
    const session = await ctx.session();
    session.user = 'bender';
    ctx.plain(ws => ws.send(`Renamed to ${session.user}`));
  });

  app.post('/login', async ctx => {
    const session = await ctx.session();
    session.user = 'kraih';
    ctx.render({text: `Welcome ${session.user}`});
  });

  app.websocket('/restricted').to(async ctx => {
    const session = await ctx.session();
    ctx.on('connection', ws => {
      ws.send(`Welcome back ${session.user}`);
      ws.close();
    });
  });

  app.websocket('/accept/protocols').to(async ctx => {
    const ws = await ctx.accept({protocols: ['foo', 'bar', 'baz']});
    await ws.send(`protocol: ${ws.protocol}`);
  });

  app.websocket('/accept/rename').to(async ctx => {
    const session = await ctx.session();
    session.user = 'leela';
    ctx.res.set('X-Test', 'works').setCookie('foo', 'three', {path: '/'});
    const ws = await ctx.accept();
    await ws.send(`Renamed to ${session.user}`);
  });

  app.get('/accept/http').to(async ctx => {
    await assert.rejects(ctx.accept(), /No WebSocket handshake to accept/);
    await ctx.render({text: 'rejected'});
  });

  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('Simple roundtrip', async () => {
    await ua.websocketOk('/echo');
    await ua.sendOk('hello');
    assert.equal(await ua.messageOk(), 'echo: hello');
    await ua.closeOk(1000);
    await ua.closedOk(1000);
  });

  await t.test('JSON roundtrip', async () => {
    await ua.websocketOk('/echo.json', {json: true});
    await ua.sendOk({hello: 'world'});
    assert.deepEqual(await ua.messageOk(), {hello: 'world!'});
    await ua.sendOk({hello: 'mojo'});
    assert.deepEqual(await ua.messageOk(), {hello: 'mojo!'});
    await ua.closeOk(1000);
    await ua.closedOk(1000);
  });

  await t.test('Multiple roundtrips', async () => {
    await ua.websocketOk('/echo');
    await ua.sendOk('hello again');
    assert.equal(await ua.messageOk(), 'echo: hello again');
    await ua.sendOk('and one more time');
    assert.equal(await ua.messageOk(), 'echo: and one more time');
    await ua.closeOk(4000);
    await ua.closedOk(4000);
  });

  await t.test('Custom headers', async () => {
    await ua.websocketOk('/headers', {headers: {'X-Greeting': 'hello mojo'}});
    ua.headerIs('Upgrade', 'websocket').headerIs('Connection', 'Upgrade').headerIs('X-Test', 'works');
    assert.deepEqual(ua.res.headers.getAll('Set-Cookie'), ['foo=one; Path=/', 'bar=two; Path=/']);
    assert.equal(await ua.messageOk(), 'greeting: hello mojo');
    await ua.closeOk();
    (await ua.getOk('/cookies')).statusIs(200).bodyIs('one two');
  });

  await t.test('Custom headers (without cookie jar)', async () => {
    await ua.cookieJar.clear();
    await ua.websocketOk('/headers', {withJar: false});
    await ua.closeOk();
    (await ua.getOk('/cookies')).statusIs(200).bodyIs('null null');
  });

  await t.test('Invalid header', async t => {
    const {level} = app.log;
    t.after(() => (app.log.level = level));
    app.log.level = 'fatal';
    await assert.rejects(ua.websocket('/invalid_header'), {code: 'ECONNRESET'});
  });

  await t.test('Protocol negotiation', async t => {
    await t.test('Only one', async () => {
      await ua.websocketOk('/protocols', {protocols: ['bar']});
      ua.headerIs('Sec-WebSocket-Protocol', 'bar');
      assert.equal(await ua.messageOk(), 'protocol: bar');
      await ua.closeOk();
    });

    await t.test('Preferred by the server', async () => {
      await ua.websocketOk('/protocols', {protocols: ['yada', 'baz', 'bar']});
      ua.headerIs('Sec-WebSocket-Protocol', 'bar');
      assert.equal(await ua.messageOk(), 'protocol: bar');
      await ua.closeOk();
    });

    await t.test('Not requested', async () => {
      await ua.websocketOk('/protocols');
      assert.equal(ua.res.get('Sec-WebSocket-Protocol'), null);
      assert.equal(await ua.messageOk(), 'protocol: null');
      await ua.closeOk();
    });

    await t.test('No match', async () => {
      await assert.rejects(ua.websocket('/protocols', {protocols: ['yada']}), /Server sent no subprotocol/);
    });

    await t.test('Not negotiated', async () => {
      await assert.rejects(ua.websocket('/echo', {protocols: ['foo']}), /Server sent no subprotocol/);
    });
  });

  await t.test('Negotiated protocol', async () => {
    await ua.websocketOk('/protocols/plain', {protocols: ['bar']});
    assert.equal(ua.ws.protocol, 'bar');
    assert.equal(await ua.messageOk(), 'protocol: bar');
    await ua.closeOk();

    await ua.websocketOk('/protocols/plain');
    assert.equal(ua.ws.protocol, null);
    assert.equal(await ua.messageOk(), 'protocol: null');
    await ua.closeOk();
  });

  await t.test('Protocol negotiation (accepted by the action)', async t => {
    await t.test('Preferred by the server', async () => {
      await ua.websocketOk('/accept/protocols', {protocols: ['yada', 'baz', 'bar']});
      ua.headerIs('Sec-WebSocket-Protocol', 'bar');
      assert.equal(ua.ws.protocol, 'bar');
      assert.equal(await ua.messageOk(), 'protocol: bar');
      await ua.closeOk();
    });

    await t.test('Not requested', async () => {
      await ua.websocketOk('/accept/protocols');
      assert.equal(ua.ws.protocol, null);
      assert.equal(await ua.messageOk(), 'protocol: null');
      await ua.closeOk();
    });

    await t.test('No match', async () => {
      await assert.rejects(ua.websocket('/accept/protocols', {protocols: ['yada']}), /Server sent no subprotocol/);
    });
  });

  await t.test('Bytes', async () => {
    await ua.websocketOk('/echo');
    await ua.sendOk(Buffer.from('bytes!'));
    assert.deepEqual(await ua.messageOk(), Buffer.from('bytes!'));
    await ua.closeOk();
  });

  await t.test('Zero', async () => {
    await ua.websocketOk('/echo');
    await ua.sendOk(0);
    assert.equal(await ua.messageOk(), 'echo: 0');
    await ua.closeOk();
  });

  await t.test('Plain alternative', async () => {
    (await ua.getOk('/echo')).statusIs(200).bodyIs('plain echo!');
  });

  await t.test('Server push', async () => {
    await ua.websocketOk('/push');
    assert.equal(await ua.messageOk(), 'push 1');
    assert.equal(await ua.messageOk(), 'push 2');
    assert.equal(await ua.messageOk(), 'push 3');
    await ua.closeOk();

    await ua.websocketOk('/push');
    assert.equal(await ua.messageOk(), 'push 1');
    assert.equal(await ua.messageOk(), 'push 2');
    assert.equal(await ua.messageOk(), 'push 3');
    await ua.closeOk();
  });

  await t.test('WebSocket connection gets closed right away', async () => {
    await ua.websocketOk('/close');
    await ua.closedOk(1001);
  });

  await t.test('WebSocket connection gets closed after one message', async () => {
    await ua.websocketOk('/one_sided');
    assert.equal(await ua.messageOk(), 'I ♥ Mojolicious!');
    await ua.closedOk(1005);
  });

  await t.test('Rejected WebSocket connection', async () => {
    let fail;
    try {
      await ua.websocketOk('/rejected');
    } catch (error) {
      fail = error;
    }
    assert.equal(fail.code, 'ECONNRESET');
  });

  await t.test('Session', async () => {
    await (await ua.postOk('/login')).statusIs(200).bodyIs('Welcome kraih');
    await ua.websocketOk('/restricted');
    assert.equal(await ua.messageOk(), 'Welcome back kraih');
    await ua.closedOk(1005);

    await ua.websocketOk('/rename');
    assert.equal(await ua.messageOk(), 'Renamed to bender');
    await ua.closeOk();
    (await ua.getOk('/user')).statusIs(200).bodyIs('User: bender');
  });

  await t.test('Session and headers (accepted by the action)', async () => {
    await ua.websocketOk('/accept/rename');
    ua.headerIs('X-Test', 'works');
    assert.equal(await ua.messageOk(), 'Renamed to leela');
    await ua.closeOk();
    (await ua.getOk('/user')).statusIs(200).bodyIs('User: leela');
    (await ua.getOk('/cookies')).statusIs(200).bodyLike(/^three/);
  });

  await t.test('Not a WebSocket handshake', async () => {
    (await ua.getOk('/accept/http')).statusIs(200).bodyIs('rejected');
  });
});
