import assert from 'node:assert/strict';
import {once} from 'node:events';
import test from 'node:test';
import mojo from '../src/core.ts';
import {sleep} from '../src/util.ts';

test('WebSocket', async t => {
  const app = mojo();

  if (app.mode === 'development') app.log.level = 'debug';

  app.config.ping = null;

  app.get('/').to(ctx => ctx.render({text: 'Hello Mojo!'}));

  app.websocket('/ws').to(ctx => {
    ctx.on('connection', ws => {
      ws.on('message', message => {
        ws.send(message);
      });
    });
  });

  app.websocket('/ws/iterator').to(ctx => {
    ctx.plain(async ws => {
      for await (const message of ws) {
        ws.send(message);
      }
    });
  });

  app.websocket('/ws/json').to(ctx => {
    ctx.json(async ws => {
      for await (const message of ws) {
        ws.send(message);
      }
    });
  });

  app.websocket('/ping').to(ctx => {
    ctx.plain(ws => {
      ws.on('ping', data => {
        ctx.config.ping = data.toString();
      });
    });
  });

  app.websocket('/status').to(ctx => {
    const status = ctx.req.query.get('status') ?? '404';
    ctx.on('connection', ws => {
      ws.send(status);
    });
  });

  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('Hello World', async () => {
    (await ua.getOk('/')).statusIs(200).bodyIs('Hello Mojo!');
  });

  await t.test('WebSocket roundtrip', async () => {
    const ws = await ua.websocket('/ws');
    await ws.send('Hello Mojo!');
    const message = await new Promise(resolve => {
      ws.on('message', message => {
        ws.on('close', () => resolve(message));
        ws.close();
      });
    });
    assert.equal(message, 'Hello Mojo!');
    assert.deepEqual(ws.jsonMode, false);
  });

  await t.test('WebSocket roundtrip (client iterator)', async () => {
    const ws = await ua.websocket('/ws');
    ws.send('Hello Mojo!');
    let result;
    for await (const message of ws) {
      result = message;
      ws.close();
    }
    assert.equal(result, 'Hello Mojo!');
  });

  await t.test('WebSocket roundtrip (server iterator)', async () => {
    const ws = await ua.websocket('/ws/iterator');
    ws.send('Hello Mojo!');
    const message = await new Promise(resolve => {
      ws.on('message', message => {
        ws.on('close', () => resolve(message));
        ws.close();
      });
    });
    assert.equal(message, 'Hello Mojo!');
  });

  await t.test('WebSocket roundtrip (JSON)', async () => {
    // Options can be reused for more connections
    const options = {json: true};
    const ws = await ua.websocket('/ws/json', options);
    assert.deepEqual(options, {json: true});
    ws.send({hello: 'world'});
    let result;
    for await (const message of ws) {
      result = message;
      ws.close();
    }
    assert.deepEqual(result, {hello: 'world'});
    assert.deepEqual(ws.jsonMode, true);
  });

  await t.test('Ping/Pong', async () => {
    assert.deepEqual(app.config.ping, null);
    const ws = await ua.websocket('/ping');
    await ws.ping(Buffer.from('Hello Mojo!'));
    const data = await new Promise(resolve => {
      ws.on('pong', data => {
        ws.on('close', () => resolve(data));
        ws.close();
      });
    });
    assert.equal(data.toString(), 'Hello Mojo!');
    assert.deepEqual(app.config.ping, 'Hello Mojo!');
  });

  await t.test('Hooks', async () => {
    ua.addHook('websocket', async (ua, config) => {
      await sleep(10);
      config.url.searchParams.append('status', 201);
    });
    const ws = await ua.websocket('/status');
    let result;
    for await (const message of ws) {
      result = message;
      ws.close();
    }
    assert.equal(result, '201');
  });
});

test('Accepted WebSocket', async t => {
  const app = mojo({mode: 'production'});
  const isClosed = ws => new Promise(resolve => ws.on('close', resolve));

  // Runs in an action with an accepted connection
  let action;
  app.websocket('/ws', ctx => action(ctx));
  app.websocket('/json', async ctx => {
    const ws = await ctx.accept({json: true});
    for await (const message of ws) {
      await ws.send([message]);
    }
  });

  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('Loop', async () => {
    const results = [];
    const done = Promise.withResolvers();
    action = async ctx => {
      results.push(ctx.isAccepted, ctx.isEstablished);
      const ws = await ctx.accept();
      results.push(ctx.isAccepted, ctx.isEstablished, ctx.ws === ws, (await ctx.accept()) === ws, ws.jsonMode);
      for await (const message of ws) {
        await ws.send(message);
      }
      done.resolve();
    };
    await ua.websocketOk('/ws');
    await ua.sendOk('Hello Mojo!');
    assert.equal(await ua.messageOk(), 'Hello Mojo!');
    await ua.sendOk(Buffer.from('bytes!'));
    assert.deepEqual(await ua.messageOk(), Buffer.from('bytes!'));
    await ua.closeOk(1000);
    await ua.closedOk(1000);
    await done.promise;
    assert.deepEqual(results, [false, false, true, true, true, true, false]);
  });

  await t.test('JSON', async () => {
    await ua.websocketOk('/json', {json: true});
    await ua.sendOk({hello: 'world'});
    assert.deepEqual(await ua.messageOk(), [{hello: 'world'}]);
    await ua.sendOk(null);
    assert.deepEqual(await ua.messageOk(), [null]);
    await ua.sendOk(false);
    assert.deepEqual(await ua.messageOk(), [false]);
    await ua.closeOk();
  });

  await t.test('Connection is closed before the loop starts', async () => {
    const results = Promise.withResolvers();
    action = async ctx => {
      const ws = await ctx.accept();
      await isClosed(ws);
      const messages = [];
      for await (const message of ws) messages.push(message);
      results.resolve(messages);
    };
    const ws = await ua.websocket('/ws');
    ws.close();
    assert.deepEqual(await results.promise, []);
  });

  await t.test('Messages arrive before the loop starts', async () => {
    const sent = Promise.withResolvers();
    const results = Promise.withResolvers();
    action = async ctx => {
      const ws = await ctx.accept();
      await sent.promise;
      const messages = [];
      for await (const message of ws) messages.push(message);
      results.resolve(messages);
    };
    const ws = await ua.websocket('/ws');
    for (const message of ['one', 'two', 'three']) await ws.send(message);
    ws.close();
    await sleep(50);
    sent.resolve();
    assert.deepEqual(await results.promise, ['one', 'two', 'three']);
  });

  await t.test('More than one loop', async () => {
    const results = Promise.withResolvers();
    action = async ctx => {
      const ws = await ctx.accept();
      const first = [];
      for await (const message of ws) {
        first.push(message);
        break;
      }
      await sleep(50);
      const second = [];
      for await (const message of ws) second.push(message);
      results.resolve([first, second]);
    };
    const ws = await ua.websocket('/ws');
    for (const message of ['one', 'two', 'three']) await ws.send(message);
    ws.close();
    assert.deepEqual(await results.promise, [['one'], ['two', 'three']]);
  });

  await t.test('Event and loop', async () => {
    const results = Promise.withResolvers();
    action = async ctx => {
      const ws = await ctx.accept();
      const [first] = await once(ws, 'message');
      await sleep(50);
      const messages = [];
      for await (const message of ws) messages.push(message);
      results.resolve([first, messages]);
    };
    const ws = await ua.websocket('/ws');
    for (const message of ['one', 'two', 'three']) await ws.send(message);
    ws.close();
    assert.deepEqual(await results.promise, ['one', ['two', 'three']]);
  });

  await t.test('Events', async () => {
    action = async ctx => {
      const ws = await ctx.accept();
      await sleep(50);
      ws.on('message', message => ws.send(`echo: ${message}`));
    };
    await ua.websocketOk('/ws');
    await ua.sendOk('one');
    await ua.sendOk('two');
    assert.equal(await ua.messageOk(), 'echo: one');
    assert.equal(await ua.messageOk(), 'echo: two');
    await ua.sendOk('three');
    assert.equal(await ua.messageOk(), 'echo: three');
    await ua.closeOk();
  });

  await t.test('Events and loop', async () => {
    const results = Promise.withResolvers();
    action = async ctx => {
      const [events, messages] = [[], []];
      ctx.on('connection', ws => ws.on('message', message => events.push(message)));
      for await (const message of await ctx.accept()) messages.push(message);
      results.resolve([events, messages]);
    };
    const ws = await ua.websocket('/ws');
    await ws.send('one');
    await ws.send('two');
    ws.close();
    assert.deepEqual(await results.promise, [
      ['one', 'two'],
      ['one', 'two']
    ]);
  });

  await t.test('Close with unread messages', async () => {
    action = async ctx => {
      const ws = await ctx.accept();
      await sleep(50);
      ws.close(1001);
      await isClosed(ws);
    };
    const ws = await ua.websocket('/ws');
    const closed = isClosed(ws);

    // More than fits into a single chunk
    for (let i = 0; i < 20; i++) ws.send('a'.repeat(100000));
    assert.equal(await closed, 1001);
  });

  await t.test('Unread messages after the action is done', async () => {
    const closed = Promise.withResolvers();
    const sent = Promise.withResolvers();
    action = async ctx => {
      const ws = await ctx.accept();
      ws.on('close', closed.resolve);
      await sent.promise;
    };
    const ws = await ua.websocket('/ws');
    await ws.send('one');

    // The connection is only paused if the close frame arrives separately
    await sleep(50);
    ws.close(1000);
    sent.resolve();
    assert.equal(await closed.promise, 1000);
  });

  await t.test('Unread messages after the last listener is gone', async () => {
    const closed = Promise.withResolvers();
    const received = Promise.withResolvers();
    action = async ctx => {
      const ws = await ctx.accept();
      ws.on('close', closed.resolve);
      ws.once('message', received.resolve);
    };
    const ws = await ua.websocket('/ws');
    await ws.send('one');
    assert.equal(await received.promise, 'one');
    await ws.send('two');
    await sleep(50);
    ws.close(1000);
    assert.equal(await closed.promise, 1000);
  });
});
