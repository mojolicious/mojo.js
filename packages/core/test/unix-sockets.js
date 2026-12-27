import assert from 'node:assert/strict';
import test from 'node:test';
import mojo, {Server, UserAgent} from '../src/core.ts';
import Path from '@mojojs/path';

const os = process.platform;
const skip = os === 'linux' || os === 'darwin' ? {} : {skip: 'UNIX domain socket support required'};

test('UNIX domain sockets', skip, async t => {
  const app = mojo();

  if (app.mode === 'development') app.log.level = 'debug';

  app.get('/hello', ctx => ctx.render({text: 'Hello World!'}));

  app.get('/url', async ctx => {
    const params = await ctx.params();
    const absolute = params.get('absolute') === '1';
    await ctx.render({text: ctx.urlFor('/index.html', {absolute})});
  });

  app.get('/redirect', ctx => ctx.redirectTo('/hello'));

  app.get('/ip', ctx => ctx.render({text: ctx.req.ip ?? 'no ip'}));

  app.websocket('/echo').to(ctx => {
    ctx.plain(async ws => {
      for await (const message of ws) {
        ws.send(message);
      }
    });
  });

  const dir = await Path.tempDir();
  const sock = dir.child('test.sock').toString();

  const server = new Server(app, {listen: [`http+unix://${sock}`], quiet: true});
  await server.start();
  const ua = new UserAgent({baseURL: 'http://localhost:4000', name: 'mojo 1.0'});

  await t.test('Hello World', async () => {
    const res = await ua.get('/hello', {socketPath: sock});
    assert.equal(res.httpVersion, '1.1');
    assert.equal(res.statusCode, 200);
    assert.equal(res.statusMessage, 'OK');
    assert.equal(await res.text(), 'Hello World!');
  });

  await t.test('URLs', async () => {
    const res = await ua.get('/url', {socketPath: sock});
    assert.equal(res.httpVersion, '1.1');
    assert.equal(res.statusCode, 200);
    assert.equal(res.statusMessage, 'OK');
    assert.equal(await res.text(), '/index.html');

    const res2 = await ua.get('/url?absolute=1', {socketPath: sock});
    assert.equal(res2.httpVersion, '1.1');
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.statusMessage, 'OK');
    assert.equal(await res2.text(), 'http://localhost:4000/index.html');
  });

  await t.test('Redirect', async () => {
    ua.maxRedirects = 1;
    const res = await ua.get('/redirect', {socketPath: sock});
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'Hello World!');
    ua.maxRedirects = 0;
  });

  await t.test('IP', async () => {
    const res = await ua.get('/ip', {socketPath: sock});
    assert.equal(res.httpVersion, '1.1');
    assert.equal(res.statusCode, 200);
    assert.equal(res.statusMessage, 'OK');
    assert.equal(await res.text(), 'no ip');
  });

  await t.test('WebSocket', async () => {
    const ws = await ua.websocket('/echo', {socketPath: sock});
    ws.send('Hello Mojo!');
    let result;
    for await (const message of ws) {
      result = message;
      ws.close();
    }
    assert.equal(result, 'Hello Mojo!');
  });

  const path = new Path(sock);
  assert.deepEqual(await path.exists(), true);
  await server.stop();
  assert.deepEqual(await path.exists(), false);
});
