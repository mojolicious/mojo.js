import assert from 'node:assert/strict';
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
